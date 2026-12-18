import { z } from 'zod'
import { receipt, expenseRef, splitReceipt } from '../shared/expenses.ts'
import type { ExpenseView, Claim, Charge } from '../shared/expenses.ts'
import { postingLine, controllerAccess } from '../shared/ledger.ts'
import type { Book, Line } from '../shared/ledger.ts'
import { utcToday } from '../shared/staffing.ts'
import { decimal } from '../shared/receivables.ts'
import { digest } from '../shared/staging.ts'
import { check, Fault } from './platform.ts'
import type { Platform } from './platform.ts'
import { ledger } from './ledger.ts'
import { recordClaim } from './expense-state.ts'

const text = z.string().trim().min(1).max(240)
const base = z.strictObject({ book: expenseRef, worker: z.uuid() })
const review = z.strictObject({ id: z.uuid(), version: z.int().positive() })
const actions = z.discriminatedUnion('action', [
  base.extend({ action: z.literal('enroll') }),
  base.extend({ action: z.literal('charge'), reference: expenseRef, receipt }),
  z.strictObject({
    action: z.literal('submit'),
    id: z.uuid(),
    version: z.int().nonnegative(),
    book: expenseRef,
    charge: expenseRef.optional(),
    receipt,
    personal: postingLine.shape.amount,
    purpose: text,
    bytes: z.base64().min(4).max(500000).optional(),
  }),
  review.extend({ action: z.literal('review'), approve: z.boolean(), reason: text }),
  review.extend({ action: z.literal('post'), proof: expenseRef.optional() }),
])
async function list(app: Platform, id: string | null) {
  const { q, user } = app,
    name = user.name
  const [me] = await q<{ id: string }>('SELECT id FROM galactique_workers WHERE account=$1', [name])
  const finance = controllerAccess(user)
  const claims = await q<{ doc: Claim; manager: string; owner: string; controller: string }>(
    'SELECT e.doc,p.manager,b.owner,b.controller FROM galactique_expenses e JOIN galactique_workers w ON w.id=e.worker JOIN galactique_positions p ON p.code=w.seat JOIN galactique_books b ON b.code=e.book WHERE (w.account=$1 OR p.manager=$1 OR ($2 AND (b.owner=$1 OR b.controller=$1))) AND ($3::text IS NULL OR e.id=$3) ORDER BY e.id',
    [name, finance, id],
  )
  if (id) {
    check(claims.length, 'Receipt unavailable', 404)
    const [row] = await q<{ bytes: string }>(
      "SELECT encode(bytes,'base64') AS bytes FROM galactique_expense_proofs WHERE claim=$1 AND digest=$2",
      [id, claims[0].doc.digest],
    )
    return { bytes: row.bytes, digest: claims[0].doc.digest }
  }
  const owned =
    user.role === 'admin'
      ? await q<ExpenseView['owned'][number]>(
          'SELECT code,currency FROM galactique_books WHERE owner=$1',
          [name],
        )
      : []
  const workers = owned.length
    ? await q<ExpenseView['workers'][number]>(
        'SELECT id,account FROM galactique_workers ORDER BY account',
      )
    : []
  const books = me
    ? await q<ExpenseView['books'][number]>(
        'SELECT b.code,b.currency FROM galactique_books b JOIN galactique_expense_access a ON a.book=b.code WHERE a.worker=$1',
        [me.id],
      )
    : []
  const charges = await q<{ doc: Charge }>(
    'SELECT c.doc FROM galactique_charges c LEFT JOIN galactique_expenses e ON e.charge=c.reference AND e.book=c.book WHERE c.account=$1 AND e.id IS NULL',
    [name],
  )
  return {
    today: utcToday(),
    worker: me?.id,
    owned,
    workers,
    books,
    charges: charges.map((c) => c.doc),
    claims: claims.map(({ doc, owner, manager }) => ({
      ...doc,
      canReview: manager === name && name !== doc.account,
      canPost: owner === name && user.role === 'admin',
    })),
  } satisfies ExpenseView
}
function split(r: Charge | Claim | z.infer<typeof receipt>, personal: string, unit: Book['currency']) {
  try {
    return splitReceipt(r, personal, unit)
  } catch (e) {
    throw new Fault((e as Error).message)
  }
}
export async function expenses(app: Platform, write: boolean, body: unknown, params: URLSearchParams) {
  if (!write) return list(app, params.get('receipt'))
  const { q, user } = app,
    name = user.name
  const c = actions.parse(body)
  if (c.action === 'charge' || c.action === 'enroll') {
    app.admin()
    const [book] = await q<Book>('SELECT * FROM galactique_books WHERE code=$1 AND owner=$2', [
      c.book,
      name,
    ])
    const [worker] = await q<{ account: string }>('SELECT account FROM galactique_workers WHERE id=$1', [
      c.worker,
    ])
    check(
      book && worker && worker.account !== name && worker.account !== book.controller,
      'Choose an independent worker and a book you prepare',
      403,
    )
    await q('INSERT INTO galactique_expense_access VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', [
      c.book,
      c.worker,
      name,
      Date.now(),
    ])
    if (c.action === 'enroll') return { worker: c.worker }
    split(c.receipt, '0', book.currency)
    check(c.receipt.date <= utcToday(), 'Use a completed transaction')
    const charge: Charge = {
      book: c.book,
      account: worker.account,
      currency: book.currency,
      reference: c.reference,
      ...c.receipt,
    }
    const result = await q(
      'INSERT INTO galactique_charges VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING reference',
      [book.code, c.reference, worker.account, JSON.stringify(charge)],
    )
    check(result.length, 'Card transaction already entered', 409)
    return { reference: c.reference }
  }
  const [row] = await q<{ doc: Claim; manager: string; owner: string }>(
    'SELECT e.doc,p.manager,b.owner FROM galactique_expenses e JOIN galactique_workers w ON w.id=e.worker JOIN galactique_positions p ON p.code=w.seat JOIN galactique_books b ON b.code=e.book WHERE e.id=$1 FOR UPDATE OF e',
    [c.id],
  )
  const old = row?.doc
  if (c.action === 'submit') {
    const [book] = await q<Book & { worker: string }>(
      'SELECT b.*,a.worker FROM galactique_books b JOIN galactique_expense_access a ON a.book=b.code JOIN galactique_workers w ON a.worker=w.id WHERE b.code=$1 AND w.account=$2',
      [c.book, name],
    )
    check(book, 'Finance must enable this book for your assignment', 403)
    check(
      old
        ? old.status === 'Returned' &&
            old.version === c.version &&
            old.account === name &&
            old.book === book.code &&
            old.charge === c.charge
        : c.version === 0,
      'Claim changed. Only your own returned claim can be corrected.',
      409,
    )
    check(c.receipt.date <= utcToday(), 'Use a completed transaction')
    if (c.charge) {
      const [card] = await q<{ doc: Charge }>(
        'SELECT doc FROM galactique_charges WHERE book=$1 AND reference=$2 AND account=$3',
        [c.book, c.charge, name],
      )
      check(
        card && Object.entries(c.receipt).every(([k, v]) => card.doc[k as keyof Charge] === v),
        'Receipt differs from the assigned card transaction',
        409,
      )
    }
    const share = split(c.receipt, c.personal, book.currency)
    const bytes = c.bytes ? Uint8Array.from(atob(c.bytes), (s) => s.charCodeAt(0)) : undefined
    const hash = bytes ? await digest(bytes) : old?.digest
    check(hash, 'Attach the receipt')
    const claim: Claim = {
      id: c.id,
      version: c.version + 1,
      book: c.book,
      currency: book.currency,
      worker: book.worker,
      account: name,
      charge: c.charge,
      status: 'Submitted',
      ...c.receipt,
      purpose: c.purpose,
      personalInput: c.personal,
      personal: share.personal,
      business: share.business,
      net: share.net,
      digest: hash,
    }
    if (!old) {
      const inserted = await q(
        'INSERT INTO galactique_expenses VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id',
        [c.id, c.book, c.charge ?? null, book.worker, JSON.stringify(claim)],
      )
      check(inserted.length, 'Card transaction or claim already submitted', 409)
    }
    if (bytes) {
      await q('INSERT INTO galactique_expense_proofs VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [
        hash,
        c.id,
        bytes,
      ])
      check(
        (await q('SELECT 1 FROM galactique_expense_proofs WHERE digest=$1 AND claim=$2', [hash, c.id]))
          .length,
        'Receipt already attached to another claim',
        409,
      )
    }
    return recordClaim(app, claim)
  }
  check(old && old.version === c.version, 'Claim changed', 409)
  if (c.action === 'review') {
    check(row.manager === name && old.account !== name, 'Only the current manager can decide', 403)
    check(old.status === 'Submitted', 'Claim already reviewed', 409)
    old.reviewed = { manager: name, reason: c.reason, at: Date.now() }
    old.status = c.approve ? 'Approved' : 'Returned'
  } else {
    app.admin()
    check(row.owner === name && old.account !== name, 'Assigned preparer required', 403)
    check(old.status === 'Approved', 'Manager approval required', 409)
    check(
      old.charge ? !c.proof : !!c.proof,
      'Include a payment reference only for a personal reimbursement',
    )
    if (c.proof) {
      await q('INSERT INTO galactique_expense_refs VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [
        old.book,
        c.proof,
        c.id,
      ])
      check(
        (
          await q('SELECT 1 FROM galactique_expense_refs WHERE book=$1 AND proof=$2 AND claim=$3', [
            old.book,
            c.proof,
            c.id,
          ])
        ).length,
        'Payment reference already used',
        409,
      )
    }
    const amount = decimal(old.net, old.currency)
    const lines: Line[] = [{ account: '6000', side: 'Debit', amount }]
    if (old.charge && BigInt(old.personal))
      lines.push({ account: '1150', side: 'Debit', amount: decimal(old.personal, old.currency) })
    lines.push({
      account: old.charge ? '2000' : '1000',
      side: 'Credit',
      amount: old.charge ? old.converted : amount,
    })
    const reference = ('EXP-' + old.id + '-' + c.version).toUpperCase()
    check(
      !(
        await q('SELECT 1 FROM galactique_journals WHERE reference=$1 AND book=$2', [
          reference,
          old.book,
        ])
      ).length,
      'Journal reference already in use',
      409,
    )
    const state = await ledger(app, false, undefined, new URLSearchParams({ book: old.book }))
    check('period' in state && typeof state.period === 'string', 'Book is unavailable')
    check(old.date.slice(0, 7) <= state.period, 'Expense is later than the open period')
    const out = await ledger(
      app,
      true,
      {
        action: 'submit',
        book: old.book,
        period: state.period,
        reference,
        memo: (old.charge ? 'Card ' + old.charge : 'Reimbursement ' + c.proof) + ' · ' + old.merchant,
        lines,
      },
      new URLSearchParams(),
    )
    check('id' in out && typeof out.id === 'string', 'Unable to prepare expense journal')
    await q('INSERT INTO galactique_expense_postings VALUES($1,$2,$3,$4)', [
      out.id,
      c.id,
      old.book,
      c.proof || null,
    ])
    old.status = 'Pending posting'
    old.posting = { journal: out.id, reference, period: state.period, proof: c.proof }
  }
  old.version++
  return recordClaim(app, old)
}
