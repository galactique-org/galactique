import { z } from 'zod'
import { minor, postingLine, scale } from './ledger.ts'
import type { Currency } from './ledger.ts'
const text = z.string().trim().min(1).max(160)
export const expenseRef = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9./_-]{0,63}$/)
export const receipt = z.strictObject({
  merchant: text,
  date: z.iso.date(),
  unit: z.enum(Object.keys(scale) as Currency[]),
  total: postingLine.shape.amount,
  converted: postingLine.shape.amount,
})
export type Receipt = z.infer<typeof receipt>
export type Charge = Receipt & { account: string; reference: string; book: string; currency: Currency }
export type Claim = Receipt & {
  id: string
  book: string
  currency: Currency
  worker: string
  account: string
  charge?: string
  version: number
  personalInput: string
  business: string
  purpose: string
  digest: string
  net: string
  personal: string
  status: 'Submitted' | 'Returned' | 'Approved' | 'Pending posting' | 'Posted'
  reviewed?: { manager: string; reason: string; at: number }
  posting?: { journal: string; reference: string; proof?: string; period: string }
  decision?: { actor: string; reason: string; at: number }
}
export type ExpenseView = {
  claims: (Claim & { canReview: boolean; canPost: boolean })[]
  charges: Charge[]
  books: { code: string; currency: Currency }[]
  owned: { code: string; currency: Currency }[]
  workers: { id: string; account: string }[]
  worker?: string
  today: string
}
export function splitReceipt(r: Receipt, personal: string, currency: Currency) {
  const total = minor(r.total, r.unit),
    portion = minor(personal, r.unit),
    converted = minor(r.converted, currency)
  if (total <= 0n || portion < 0n || portion >= total || converted <= 0n)
    throw Error('Enter a positive business amount and a smaller personal portion')
  if (r.unit === currency && total !== converted) throw Error('Same-currency totals must agree')
  const net = ((total - portion) * converted + total / 2n) / total
  if (net < 1n) throw Error('Business share is below one minor unit')
  return { net: String(net), business: String(total - portion), personal: String(converted - net) }
}
