import { z } from 'zod'
import { monthCode, postingLine, scale, minor } from './ledger.ts'
import type { Currency, Entry, Line, Totals } from './ledger.ts'

const amount = postingLine.shape.amount
const customer = z.string().regex(/^ACC\d+$/)
const account = z.strictObject({ id: customer, version: z.int().positive() })
const seats = z.int().min(1).max(1000000)
const terms = z.strictObject({
  action: z.enum(['New', 'Expand', 'Renew']),
  previous: z.uuid().optional(),
  product: z.string().trim().min(1).max(120),
  agreement: z.string().trim().min(1).max(120),
  seats,
  rate: amount,
})
const reduction = z.strictObject({
  seats,
  effective: monthCode,
  agreement: z.string().trim().min(1).max(120),
})
export type Terms = z.infer<typeof terms>
export type Reduction = z.infer<typeof reduction>
export const billingInput = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('Invoice'),
    terms: terms.optional(),
    account,
    amount,
    due: z.iso.date(),
    start: monthCode,
    months: z.int().min(1).max(120),
  }),
  z.strictObject({ kind: z.literal('Receipt'), account, amount }),
  z.strictObject({
    kind: z.literal('Apply'),
    receipt: z.uuid(),
    allocations: z
      .array(z.strictObject({ invoice: z.uuid(), amount }))
      .min(1)
      .max(50),
  }),
  z.strictObject({
    kind: z.literal('Credit'),
    invoice: z.uuid(),
    amount,
    reduction: reduction.optional(),
  }),
  z.strictObject({ kind: z.literal('Earn'), invoice: z.uuid(), amount }),
])
export type BillingInput = z.infer<typeof billingInput>
export type Billing = BillingInput & { customer: string; name: string }
type Source = {
  id: string
  reference: string
  customer: string
  name: string
  period: string
  amount: string
}
export type OpenInvoice = Source & {
  plan?: { terms: Terms; until: string; reductions: Reduction[]; remaining: number; renewed?: string }
  due: string
  start: string
  months: number
  credit: string
  paid: string
  earned: string
  open: string
  deferred: string
  ready: string
  aging: number
}
export type Receipt = Source & { available: string }
export type Statement = {
  invoices: OpenInvoice[]
  receipts: Receipt[]
  open: string
  deferred: string
  available: string
  overdue: string
  ready: string
  reconciled: boolean
  asOf: string
}
export const controls = ['1100', '2100', '2200']
export function decimal(value: bigint | string, unit: Currency) {
  const digits = scale[unit],
    s = String(value).padStart(digits + 1, '0')
  return digits ? s.slice(0, -digits) + '.' + s.slice(-digits) : s
}
export function periodEnd(period: string) {
  const [y, m] = period.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}
export const monthIndex = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1
export function shiftMonth(period: string, n: number) {
  const index = monthIndex(period) + n
  return Math.floor(index / 12) + '-' + String((index % 12) + 1).padStart(2, '0')
}
export const seatPrice = (rate: string, unit: Currency, seats: number, months: number) =>
  minor(rate, unit) * BigInt(seats) * BigInt(months)
export function statement(unit: Currency, period: string, all: Entry[], totals: Totals): Statement {
  const approved = all.filter((j) => j.decision?.approved && j.period <= period)
  // Use only reversals posted on or before the requested close. A future reversal
  // must leave historical invoice aging and recognition exactly as reported.
  const reversed = new Set(approved.map((j) => j.original).filter(Boolean))
  const invoices = new Map<string, OpenInvoice>(),
    receipts = new Map<string, Receipt>()
  const asOf = periodEnd(period)
  const active = approved.filter((j) => j.billing && !reversed.has(j.id))
  for (const j of active) {
    const b = j.billing!
    const source = {
      id: j.id,
      reference: j.reference,
      period: j.period,
      customer: b.customer,
      name: b.name,
    }
    if (b.kind === 'Invoice') {
      const amount = String(minor(b.amount, unit))
      invoices.set(j.id, {
        ...source,
        amount,
        start: b.start,
        ...(b.terms
          ? {
              plan: {
                terms: b.terms,
                until: shiftMonth(b.start, b.months),
                reductions: [],
                remaining: b.terms.seats,
              },
            }
          : {}),
        due: b.due,
        months: b.months,
        open: amount,
        earned: '0',
        deferred: amount,
        ready: '0',
        paid: '0',
        credit: '0',
        aging: Math.max(0, (Date.parse(asOf) - Date.parse(b.due)) / 86400000),
      })
    }
    if (b.kind === 'Receipt') {
      const amount = String(minor(b.amount, unit))
      receipts.set(j.id, { ...source, amount, available: amount })
    }
  }
  for (const j of active) {
    const b = j.billing!
    if (b.kind === 'Invoice' && b.terms?.action === 'Renew') {
      const parent = invoices.get(b.terms.previous!)?.plan
      if (parent) parent.renewed = j.reference
    }
    if (b.kind === 'Apply') {
      const r = receipts.get(b.receipt)!
      for (const split of b.allocations) {
        const i = invoices.get(split.invoice)!,
          n = minor(split.amount, unit)
        i.paid = String(BigInt(i.paid) + n)
        r.available = String(BigInt(r.available) - n)
      }
    } else if (b.kind === 'Credit' || b.kind === 'Earn') {
      const i = invoices.get(b.invoice)!,
        amount = minor(b.amount, unit)
      if (b.kind === 'Credit') {
        i.credit = String(BigInt(i.credit) + amount)
        if (b.reduction && i.plan) {
          i.plan.reductions.push(b.reduction)
          i.plan.remaining -= b.reduction.seats
        }
      } else i.earned = String(BigInt(i.earned) + amount)
    }
  }
  let open = 0n,
    deferred = 0n,
    available = 0n,
    ready = 0n,
    overdue = 0n
  for (const i of invoices.values()) {
    const net = BigInt(i.amount) - BigInt(i.credit),
      due = net - BigInt(i.paid)
    const remaining = net - BigInt(i.earned)
    const months = Math.max(0, Math.min(i.months, monthIndex(period) - monthIndex(i.start) + 1))
    // Cumulative rounding carries fractions through to the last service period.
    let through = (net * BigInt(months)) / BigInt(i.months)
    if (i.plan) {
      const { terms, reductions } = i.plan
      through = seatPrice(terms.rate, unit, terms.seats, months)
      for (const cut of reductions) {
        const reducedMonths = Math.max(0, months - (monthIndex(cut.effective) - monthIndex(i.start)))
        through -= seatPrice(terms.rate, unit, cut.seats, reducedMonths)
      }
    }
    const eligible = through > BigInt(i.earned) ? through - BigInt(i.earned) : 0n
    i.ready = String(eligible)
    i.open = String(due)
    i.deferred = String(remaining)
    open += due
    deferred += remaining
    ready += eligible
    if (i.aging) overdue += due
  }
  for (const r of receipts.values()) available += BigInt(r.available)
  const posted = (account: string) =>
    BigInt(totals.accounts.find((a) => a.account === account)?.balance ?? 0)
  const reconciled =
    posted('1100') === open && posted('2100') === -deferred && posted('2200') === -available
  return {
    invoices: [...invoices.values()],
    receipts: [...receipts.values()],
    open: String(open),
    deferred: String(deferred),
    available: String(available),
    overdue: String(overdue),
    ready: String(ready),
    asOf,
    reconciled,
  }
}
export function billingLines(b: BillingInput, unit: Currency): Line[] {
  const sum =
    b.kind === 'Apply'
      ? b.allocations.reduce((n, a) => n + minor(a.amount, unit), 0n)
      : minor(b.amount, unit)
  const pair: Record<BillingInput['kind'], [Line['account'], Line['account']]> = {
    Invoice: ['1100', '2100'],
    Receipt: ['1000', '2200'],
    Apply: ['2200', '1100'],
    Credit: ['2100', '1100'],
    Earn: ['2100', '4000'],
  }
  const [debit, credit] = pair[b.kind],
    amount = decimal(sum, unit)
  return [
    { account: debit, side: 'Debit', amount },
    { account: credit, side: 'Credit', amount },
  ]
}
export function dependsOn(b: BillingInput) {
  if (b.kind === 'Invoice' && b.terms?.previous) return [b.terms.previous]
  if (b.kind === 'Apply') return [b.receipt, ...b.allocations.map((a) => a.invoice)]
  if (b.kind === 'Credit' || b.kind === 'Earn') return [b.invoice]
  return []
}
