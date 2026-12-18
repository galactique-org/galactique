import type { Person } from './model.ts'
import { z } from 'zod'
export const controllerAccess = (p: Person) =>
  p.role === 'admin' || (p.role === 'approver' && p.group === 'Finance')
export const scale = { USD: 2, EUR: 2, GBP: 2, JPY: 0, KWD: 3 }
export type Currency = keyof typeof scale
export const chart = {
  '1000': 'Cash',
  '1100': 'Accounts receivable',
  '1150': 'Employee receivables',
  '1200': 'Inventory',
  '1500': 'Equipment',
  '1590': 'Accumulated depreciation',
  '2000': 'Accounts payable',
  '2100': 'Deferred revenue',
  '2200': 'Unapplied customer cash',
  '2300': 'Employee deductions payable',
  '3000': 'Equity',
  '4000': 'Revenue',
  '5000': 'Cost of sales',
  '6000': 'Operating expense',
  '6100': 'Payroll expense',
  '6200': 'Depreciation',
  '6300': 'Disposal loss or gain',
}
export const monthCode = z.string().regex(/^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/)
export function following(month: string) {
  const year = Number(month.slice(0, 4)),
    n = Number(month.slice(5))
  return new Date(Date.UTC(year, n, 1)).toISOString().slice(0, 7)
}
export const postingLine = z.strictObject({
  account: z.enum(Object.keys(chart) as (keyof typeof chart)[]),
  side: z.enum(['Debit', 'Credit']),
  amount: z.string().regex(/^\d{1,15}(\.\d{1,3})?$/),
})
export type Line = z.infer<typeof postingLine>
export function minor(amount: string, unit: Currency) {
  const digits = scale[unit],
    [whole, part = ''] = amount.split('.')
  if (part.length > digits) throw Error(unit + ' accepts up to ' + digits + ' decimal places')
  return BigInt(whole + part.padEnd(digits, '0'))
}
export function displayAmount(value: bigint | string, unit: Currency) {
  const n = BigInt(value),
    abs = n < 0n ? -n : n,
    digits = scale[unit],
    divisor = 10n ** BigInt(digits)
  return (
    (n < 0n ? '-' : '') +
    (abs / divisor).toLocaleString('en-US') +
    (digits ? '.' + String(abs % divisor).padStart(digits, '0') : '')
  )
}
export type Book = {
  code: string
  title: string
  currency: Currency
  first_month: string
  owner: string
  controller: string
}
export type Journal = {
  id: string
  book: string
  period: string
  reference: string
  memo: string
  author: string
  created: number
  original?: string
  billing?: import('./receivables.ts').Billing
  lines: Line[]
}
export type Decision = { approved: boolean; actor: string; reason: string; at: number }
export type Entry = Journal & { decision?: Decision; reversedBy?: string }
export type AccountTotal = {
  account: string
  opening: string
  debit: string
  credit: string
  balance: string
}
export type Totals = { accounts: AccountTotal[]; debit: string; credit: string }
export type Close = { period: string; actor: string; at: number; signature: string; totals: Totals }
export type Ledger = {
  book: Book
  period: string
  current: string
  entries: Entry[]
  totals: Totals
  closes: Close[]
  receivables: import('./receivables.ts').Statement
  signature: string
}

export function trialBalance(currency: Currency, period: string, entries: Entry[]): Totals {
  const accounts = new Map<string, { opening: bigint; debit: bigint; credit: bigint }>()
  let debit = 0n,
    credit = 0n
  for (const e of entries) {
    if (!e.decision?.approved || e.period > period) continue
    for (const line of e.lines) {
      const a = accounts.get(line.account) ?? { opening: 0n, debit: 0n, credit: 0n }
      const value = minor(line.amount, currency)
      if (e.period < period) a.opening += line.side === 'Debit' ? value : -value
      else if (line.side === 'Debit') {
        debit += value
        a.debit += value
      } else {
        credit += value
        a.credit += value
      }
      accounts.set(line.account, a)
    }
  }
  return {
    debit: String(debit),
    credit: String(credit),
    accounts: Array.from(accounts.keys())
      .sort()
      .map((account) => {
        const { opening, debit, credit } = accounts.get(account)!
        return {
          account,
          opening: String(opening),
          debit: String(debit),
          credit: String(credit),
          balance: String(opening + debit - credit),
        }
      }),
  }
}
