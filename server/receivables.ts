import { check, Fault } from './platform.ts'
import type { Platform } from './platform.ts'
import { minor } from '../shared/ledger.ts'
import type { Entry, Journal, Ledger } from '../shared/ledger.ts'
import { monthCode } from '../shared/ledger.ts'
import { monthIndex, shiftMonth, dependsOn, billingLines } from '../shared/receivables.ts'
import type { BillingInput, Billing } from '../shared/receivables.ts'

// Every allocation, credit and release references a posted parent in the same book.
// Serializing pending changes for the same parent prevents competing approvals.
export async function reserve(app: Platform, view: Ledger, keys: string[]) {
  if (!keys.length) return
  const held = new Set<string>()
  for (const j of view.entries) {
    if (j.decision) continue
    if (j.billing) for (const id of dependsOn(j.billing)) held.add(id)
    if (j.original) {
      held.add(j.original)
      const [row] = await app.q<{ doc: Journal }>('SELECT doc FROM galactique_journals WHERE id=$1', [
        j.original,
      ])
      if (row.doc.billing) for (const id of dependsOn(row.doc.billing)) held.add(id)
    }
  }
  check(
    keys.every((id) => !held.has(id)),
    'A related journal awaits review',
    409,
  )
}
export async function allowReversal(app: Platform, view: Ledger, original: Journal) {
  const b = original.billing
  if (!b) return
  await reserve(app, view, [original.id, ...dependsOn(b)])
  if (b.kind === 'Credit' && b.reduction) {
    check(
      !view.receivables.invoices.find((i) => i.id === b.invoice)?.plan?.renewed,
      'Reverse the renewal before changing the prior term',
      409,
    )
  }
  if (b.kind === 'Invoice' || b.kind === 'Receipt') {
    const items = await app.q<{ doc: Entry }>(
      "SELECT j.doc FROM galactique_journals j JOIN galactique_decisions d ON d.journal=j.id AND d.approved LEFT JOIN galactique_reversals r ON r.original=j.id WHERE j.book=$1 AND j.doc ? 'billing' AND r.original IS NULL",
      [view.book.code],
    )
    check(
      !items.some(({ doc }) => dependsOn(doc.billing!).includes(original.id)),
      'Reverse the linked credits, applications or earnings first',
      409,
    )
  }
}
export async function prepareBilling(app: Platform, view: Ledger, b: BillingInput) {
  const { book, receivables: s, current } = view
  check(
    s.reconciled,
    'Reconcile the receivable, deferred revenue and unapplied cash accounts before billing',
    409,
  )
  const currency = book.currency
  function value(amount: string) {
    try {
      const n = minor(amount, currency)
      check(n > 0n, 'Amounts must be positive')
      return n
    } catch (e) {
      throw new Fault((e as Error).message)
    }
  }
  const invoice = (id: string) => {
    const result = s.invoices.find((i) => i.id === id)
    check(result, 'Select a posted invoice in this book', 409)
    return result
  }
  let customer: string, name: string
  await reserve(app, view, dependsOn(b))
  if (b.kind === 'Invoice' || b.kind === 'Receipt') {
    const account = await app.require(b.account.id)
    check(
      account.table === 'account' && account.state === 'Active' && account.version === b.account.version,
      'Refresh the active customer account',
      409,
    )
    customer = account.id
    name = account.title
    value(b.amount)
    if (b.kind === 'Invoice') {
      check(
        b.due.slice(0, 7) >= current && b.start >= current,
        'Due date and service start must be in the open month or later',
      )
      check(
        monthCode.safeParse(shiftMonth(b.start, b.months - 1)).success,
        'Choose a service term ending by 2199',
      )
      const t = b.terms
      if (t) {
        const rate = value(t.rate)
        check(
          value(b.amount) === rate * BigInt(t.seats) * BigInt(b.months),
          'Amount must match the seat price and full service months',
        )
        if (t.action === 'New') check(!t.previous, 'A new line cannot replace an existing one')
        else {
          check(t.previous, 'Choose the original invoice')
          const prior = invoice(t.previous),
            p = prior.plan
          check(p && p.remaining > 0 && !p.renewed, 'Line is closed or already renewed', 409)
          check(
            prior.customer === customer && p.terms.product === t.product,
            'Customer and product must match the original line',
          )
          if (t.action === 'Expand') {
            check(
              b.start >= prior.start && shiftMonth(b.start, b.months) === p.until,
              'Use the remaining full months in the original term',
            )
            check(rate === value(p.terms.rate), 'Expansion rate differs from the agreement')
          } else
            check(
              b.start === p.until && t.seats === p.remaining,
              'Renew the remaining seats once from the next service month',
            )
        }
      }
    }
  } else if (b.kind === 'Apply') {
    const receipt = s.receipts.find((r) => r.id === b.receipt)
    check(receipt, 'Select a posted receipt in this book', 409)
    customer = receipt.customer
    name = receipt.name
    const seen = new Set<string>()
    let sum = 0n
    for (const a of b.allocations) {
      const i = invoice(a.invoice),
        amount = value(a.amount)
      check(!seen.has(i.id), 'Allocate each invoice once')
      seen.add(i.id)
      check(i.customer === customer, 'Receipt and invoice customers differ')
      check(amount <= BigInt(i.open), 'Application exceeds the open invoice', 409)
      sum += amount
    }
    check(sum <= BigInt(receipt.available), 'Application exceeds available cash', 409)
  } else {
    const i = invoice(b.invoice),
      amount = value(b.amount)
    customer = i.customer
    name = i.name
    if (b.kind === 'Credit') {
      if (i.plan) {
        const cut = b.reduction
        check(cut && !i.plan.renewed, 'Use a seat reduction before renewing this line', 409)
        check(
          cut.effective >= current && cut.effective >= i.start && cut.effective < i.plan.until,
          'Choose a remaining open service month',
        )
        const count = monthIndex(i.plan.until) - monthIndex(cut.effective)
        const rate = value(i.plan.terms.rate)
        check(
          cut.seats <= i.plan.remaining && amount === rate * BigInt(cut.seats) * BigInt(count),
          'Check reduced seats and unused months',
        )
        const earnedMonths = Math.max(0, monthIndex(current) - monthIndex(cut.effective) + 1)
        check(
          !earnedMonths || BigInt(i.ready) >= BigInt(cut.seats) * rate,
          'Reverse current earnings before reducing these seats',
          409,
        )
      } else check(!b.reduction, 'Choose a subscription line')
      check(
        amount <= BigInt(i.open) && amount <= BigInt(i.deferred),
        'Credit exceeds the open or unearned amount. Reverse affected postings first.',
        409,
      )
    } else
      check(amount === BigInt(i.ready), 'Service schedule changed. Use the exact eligible amount.', 409)
  }
  const billing: Billing = { ...b, customer, name }
  return { billing, lines: billingLines(b, currency) }
}
