import { z } from 'zod'
import { statement, billingInput, controls } from '../shared/receivables.ts'
import type { Billing } from '../shared/receivables.ts'
import { expenseDecision } from './expense-state.ts'
import { prepareBilling, allowReversal } from './receivables.ts'
import { check, Fault } from './platform.ts'
import type { Platform } from './platform.ts'
import { fingerprint } from '../shared/staging.ts'
import {
  monthCode,
  controllerAccess,
  scale,
  minor,
  postingLine,
  following,
  trialBalance,
} from '../shared/ledger.ts'
import type { Book, Close, Entry, Journal, Ledger, Line, Currency } from '../shared/ledger.ts'

const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9_-]{0,31}$/)
const memo = z.string().trim().min(1).max(240)
const base = z.strictObject({ book: code, period: monthCode })
const draft = base.extend({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9./_-]{0,79}$/),
  memo,
})
const actions = z.discriminatedUnion('action', [
  base.extend({
    action: z.literal('create'),
    title: memo,
    controller: memo,
    currency: z.enum(Object.keys(scale) as Currency[]),
  }),
  draft.extend({ action: z.literal('submit'), lines: z.array(postingLine).min(2).max(100) }),
  draft.extend({ action: z.literal('bill'), document: billingInput }),
  draft.extend({ action: z.literal('reverse'), original: z.uuid() }),
  base.extend({ action: z.literal('decide'), id: z.uuid(), approved: z.boolean(), reason: memo }),
  base.extend({ action: z.literal('close'), signature: z.string().length(64) }),
])
function validate(lines: Line[], unit: Currency) {
  let sum = 0n
  for (const l of lines) {
    let value: bigint
    try {
      value = minor(l.amount, unit)
    } catch (e) {
      throw new Fault((e as Error).message)
    }
    check(value > 0n, 'Every posting line must have a positive amount')
    sum += l.side === 'Debit' ? value : -value
  }
  check(sum === 0n, 'Debits and credits must balance')
  check(new Set(lines.map((l) => l.account)).size > 1, 'Choose at least two distinct accounts')
}
async function view(app: Platform, book: Book, period?: string): Promise<Ledger> {
  const { q } = app
  const closes = await q<Close>(
    'SELECT period,actor,at_ms::float8 AS at,signature,totals FROM galactique_closes WHERE book=$1 ORDER BY period DESC',
    [book.code],
  )
  const current = closes.length ? following(closes[0].period) : book.first_month
  period = period || current
  check(period === current || closes.some((c) => c.period === period), 'Period unavailable', 409)
  const rows = await q<{
    doc: Journal
    actor: string | null
    reason: string
    approved: boolean
    at: number
    reversed: string | null
  }>(
    'SELECT j.doc,d.actor,d.reason,d.approved,d.at_ms::float8 AS at,r.journal AS reversed FROM galactique_journals j LEFT JOIN galactique_decisions d ON d.journal=j.id LEFT JOIN galactique_reversals r ON r.original=j.id WHERE j.book=$1 AND j.period<=$2 ORDER BY j.created DESC,j.id LIMIT 5001',
    [book.code, period],
  )
  check(rows.length <= 5000, 'Ledger review limit reached')
  const all: Entry[] = rows.map(({ doc, actor, at, reason, approved, reversed }) => ({
    ...doc,
    ...(actor ? { decision: { actor, at, reason, approved } } : {}),
    ...(reversed ? { reversedBy: reversed } : {}),
  }))
  const totals = trialBalance(book.currency, period, all)
  const entries = all.filter((e) => e.period === period)
  const signature = await fingerprint({
    book: book.code,
    period,
    totals,
    entries: entries.map(({ reversedBy: _later, ...entry }) => entry),
  })
  const close = closes.find((c) => c.period === period)
  check(!close || close.signature === signature, 'Closed period reconciliation failed', 409)
  const receivables = statement(book.currency, period, all, totals)
  return { book, period, current, closes, totals, entries, signature, receivables }
}
export async function ledger(app: Platform, write: boolean, body: unknown, params: URLSearchParams) {
  const { user, q } = app,
    name = user.name
  check(controllerAccess(user), 'Finance access required', 403)
  const c = write ? actions.parse(body) : undefined
  if (c?.action === 'create') {
    app.admin()
    const controller = await app.member(c.controller)
    check(
      controller && controllerAccess(controller) && controller.name !== name,
      'Choose an independent finance approver or administrator',
    )
    const created = await q(
      'INSERT INTO galactique_books VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING code',
      [c.book, c.title, c.currency, c.period, name, c.controller, Date.now()],
    )
    check(created.length, 'Book code already registered', 409)
    return { book: c.book }
  }
  const books = await q<Book>(
    'SELECT code,title,currency,first_month,owner,controller FROM galactique_books WHERE owner=$1 OR controller=$1 ORDER BY code',
    [name],
  )
  if (!c && !params.has('book')) return books
  const book = books.find((b) => b.code === (c?.book || params.get('book')))
  check(book, 'Book unavailable', 404)
  if (!c) return view(app, book, params.get('period') || undefined)
  const review = c.action === 'decide' || c.action === 'close'
  check(
    review ? book.controller === name : book.owner === name && user.role === 'admin',
    'Only the designated person can perform this step',
    403,
  )
  const state = await view(app, book)
  const { current, entries, totals, signature } = state
  const hasCustomers =
    state.receivables.invoices.length + state.receivables.receipts.length > 0 ||
    entries.some((e) => e.billing && !e.decision)
  if (c.action === 'submit' || c.action === 'reverse' || c.action === 'bill') {
    const [prior] = await q<{ doc: Journal }>(
      'SELECT doc FROM galactique_journals WHERE book=$1 AND reference=$2',
      [c.book, c.reference],
    )
    if (prior) {
      const old = prior.doc
      check(
        old.period === c.period &&
          old.memo === c.memo &&
          (c.action === 'reverse'
            ? old.original === c.original
            : c.action === 'bill'
              ? old.billing &&
                (await fingerprint(old.billing)) ===
                  (await fingerprint({
                    ...c.document,
                    customer: old.billing.customer,
                    name: old.billing.name,
                  }))
              : !old.original &&
                !old.billing &&
                (await fingerprint(old.lines)) === (await fingerprint(c.lines))),
        'Reference already used with different journal details',
        409,
      )
      return { id: old.id }
    }
  }
  check(current === c.period, 'Only the current open period accepts changes', 409)
  if (c.action === 'close') {
    check(signature === c.signature, 'Ledger changed. Review the trial balance again.', 409)
    check(
      !hasCustomers || state.receivables.reconciled,
      'Customer balances do not reconcile with the ledger',
      409,
    )
    check(
      entries.every((e) => e.decision),
      'Resolve pending entries before closing',
      409,
    )
    check(
      totals.debit === totals.credit &&
        totals.accounts.reduce((sum, a) => sum + BigInt(a.balance), 0n) === 0n,
      'Trial balance differs',
      409,
    )
    await q('INSERT INTO galactique_closes VALUES($1,$2,$3,$4,$5,$6)', [
      book.code,
      current,
      name,
      Date.now(),
      signature,
      JSON.stringify(totals),
    ])
    return { period: current, signature }
  }
  if (c.action === 'decide') {
    const entry = entries.find((e) => e.id === c.id)
    check(
      entry && !entry.decision && entry.author !== name,
      'Select an undecided journal by a different preparer',
      409,
    )
    if (c.approved) {
      validate(entry.lines, book.currency)
      if (entry.original) {
        const linked = await q(
          'INSERT INTO galactique_reversals VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING journal',
          [entry.original, entry.id],
        )
        check(linked.length, 'Journal already reversed', 409)
      }
    }
    const decided = await q(
      'INSERT INTO galactique_decisions VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING journal',
      [entry.id, name, c.approved, c.reason, Date.now()],
    )
    check(decided.length, 'Decision already recorded', 409)
    await expenseDecision(app, entry, c.approved, c.reason)
    return { id: entry.id }
  }
  const controller = await app.member(book.controller)
  check(controller && controllerAccess(controller), 'Independent reviewer unavailable', 409)
  let lines: Line[]
  let billing: Billing | undefined
  if (c.action === 'bill') {
    check(
      !entries.some(
        (e) => !e.decision && !e.billing && e.lines.some((l) => controls.includes(l.account)),
      ),
      'Review pending control account journals first',
      409,
    )
    const prepared = await prepareBilling(app, state, c.document)
    lines = prepared.lines
    billing = prepared.billing
  } else if (c.action === 'reverse') {
    const committed = await q(
      "SELECT 1 FROM galactique_company_links WHERE scope='matched settlement' AND source=$1",
      [c.original],
    )
    check(!committed.length, 'Supplier invoice already assigned to a payment batch', 409)
    const [original] = await q<{ doc: Journal }>(
      'SELECT j.doc FROM galactique_journals j JOIN galactique_decisions d ON d.journal=j.id AND d.approved LEFT JOIN galactique_reversals r ON r.original=j.id WHERE j.book=$1 AND j.id=$2 AND j.original IS NULL AND r.journal IS NULL',
      [book.code, c.original],
    )
    check(
      original && !entries.some((e) => e.original === c.original && !e.decision),
      'Choose a posted journal without a pending or completed reversal',
      409,
    )
    check(
      !hasCustomers ||
        original.doc.billing ||
        !original.doc.lines.some((l) => controls.includes(l.account)),
      'A manual reversal cannot change active customer control accounts',
      409,
    )
    await allowReversal(app, state, original.doc)
    lines = original.doc.lines.map((l) => ({ ...l, side: l.side === 'Debit' ? 'Credit' : 'Debit' }))
  } else {
    check(
      !hasCustomers || !c.lines.some((l) => controls.includes(l.account)),
      'Use customer billing for these control accounts',
    )
    lines = c.lines
  }
  validate(lines, book.currency)
  const [{ n }] = await q<{ n: number }>(
    'SELECT count(*)::int AS n FROM galactique_journals WHERE book=$1',
    [book.code],
  )
  check(n < 5000, 'This rehearsal supports up to 5,000 journals per book')
  const entry: Journal = {
    id: crypto.randomUUID(),
    author: name,
    created: Date.now(),
    book: book.code,
    period: current,
    reference: c.reference,
    memo: c.memo,
    lines,
    ...(billing ? { billing } : {}),
    ...(c.action === 'reverse' ? { original: c.original } : {}),
  }
  const inserted = await q(
    'INSERT INTO galactique_journals VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id',
    [
      entry.id,
      entry.book,
      current,
      entry.reference,
      entry.original || null,
      entry.created,
      JSON.stringify(entry),
    ],
  )
  check(inserted.length, 'Journal was already submitted. Refresh the book.', 409)
  return { id: entry.id }
}
