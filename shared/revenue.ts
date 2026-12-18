import { z } from 'zod'
import type { Item, Person } from './model.ts'
import { isExternal, hasDuty } from './participation.ts'

export const salesAccess = (u: Person) =>
  !isExternal(u) &&
  (u.role === 'admin' ||
    hasDuty(u, 'sales') ||
    (u.group === 'Sales' && !u.managed && !u.duties && u.role === 'agent'))
export const amountString = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)
export function cents(input: string) {
  const [whole, fraction = ''] = input.split('.')
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
}
export function units(value: string | bigint) {
  const n = BigInt(value),
    abs = n < 0n ? -n : n
  return (
    (n < 0n ? '-' : '') +
    (abs / 100n).toLocaleString('en-US') +
    '.' +
    String(abs % 100n).padStart(2, '0')
  )
}
export const leadInput = z.strictObject({
  action: z.literal('convert'),
  id: z.string().min(1).max(80),
  version: z.int().positive(),
  account: z.strictObject({ id: z.string().min(1).max(80), version: z.int().positive() }).optional(),
  contact: z.uuid().optional(),
  deal: z
    .strictObject({
      title: z.string().trim().min(1).max(180),
      amount: amountString,
      probability: z.int().min(0).max(100),
      close: z.iso.date(),
    })
    .optional(),
})
export type Conversion = z.infer<typeof leadInput>
export type Receipt = {
  lead: string
  account: string
  contact: string
  deal?: string
  actor: string
  at: number
}
export type Contact = { id: string; name: string; email: string; accounts: string[] }
export type Head = Pick<Item, 'id' | 'title' | 'version'>
export type Market = {
  leads: (Head & { state: string; fields: Record<string, string> })[]
  accounts: Head[]
  contacts: Contact[]
  receipts: Receipt[]
}
export type Deal = Head & {
  owner: string
  state: string
  close: string
  amount: string
  probability: string
  weighted: string
}
export type Quota = { seller: string; amount: string; revision: number; actor: string; at: number }
export type Forecast = {
  quotas: Quota[]
  month: string
  deals: Deal[]
  open: string
  weighted: string
  won: string
  lost: string
  omissions: { id: string; title: string; reason: string }[]
}
export type Capture = { id: string; actor: string; at: number; label: string; forecast: Forecast }
export type Outlook = { forecast: Forecast; saved: Omit<Capture, 'forecast'>[] }
export function changes(before: Forecast, after: Forecast) {
  const previous = new Map(before.deals.map((row) => [row.id, row]))
  const rows: { id: string; title: string; reason: string; delta: string }[] = []
  for (const deal of after.deals) {
    const old = previous.get(deal.id)
    previous.delete(deal.id)
    const reasons = old
      ? (
          [
            ['state', 'Stage'],
            ['amount', 'Amount'],
            ['owner', 'Owner'],
            ['close', 'Close date'],
            ['probability', 'Probability'],
          ] as const
        )
          .filter(([key]) => old[key] !== deal[key])
          .map(
            ([key, name]) =>
              name + ' · ' + (old[key] || 'Unassigned') + ' → ' + (deal[key] || 'Unassigned'),
          )
      : ['Entered']
    if (reasons.length)
      rows.push({
        id: deal.id,
        title: deal.title,
        reason: reasons.join(', '),
        delta: String(BigInt(deal.weighted) - BigInt(old?.weighted ?? 0)),
      })
  }
  for (const old of previous.values())
    rows.push({
      id: old.id,
      title: old.title,
      reason: 'Left forecast',
      delta: String(-BigInt(old.weighted)),
    })
  return rows
}

// Each opportunity contributes to exactly one seller, including an explicit unassigned row.
export function bySeller(f: Forecast) {
  const totals = new Map<string, { won: bigint; weighted: bigint; open: bigint }>()
  const quotas = new Map(f.quotas.map((q) => [q.seller, q]))
  for (const q of f.quotas) totals.set(q.seller, { won: 0n, open: 0n, weighted: 0n })
  for (const d of f.deals) {
    const row = totals.get(d.owner) ?? { won: 0n, open: 0n, weighted: 0n }
    if (d.state === 'Won') row.won += cents(d.amount)
    else if (d.state !== 'Lost') {
      row.weighted += BigInt(d.weighted)
      row.open += cents(d.amount)
    }
    totals.set(d.owner, row)
  }
  return Array.from(totals, ([seller, row]) => {
    const quota = quotas.get(seller)
    const target = quota ? cents(quota.amount) : 0n
    return {
      seller,
      ...row,
      quota,
      target,
      attainment: target ? String((row.won * 100n + target / 2n) / target) + '%' : '—',
    }
  }).sort((a, b) => a.seller.localeCompare(b.seller))
}
