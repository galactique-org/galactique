import { z } from 'zod'
export const stampUtc = z.iso
  .datetime({ local: true, precision: -1 })
  .refine((s) => s.length === 16 && Number.isFinite(Date.parse(s + 'Z')))
export const interval = z.strictObject({ start: stampUtc, end: stampUtc })
export const block = interval.extend({
  pause: z.int().nonnegative().max(1439),
  note: z.string().trim().min(1).max(240),
})
export type Interval = z.infer<typeof interval>
export type Block = z.infer<typeof block>
export const minutes = (b: Block) =>
  Math.round((Date.parse(b.end + 'Z') - Date.parse(b.start + 'Z')) / 60000) - b.pause
export const overlaps = (a: Interval, b: Interval) => a.start < b.end && a.end > b.start
export type Shift = Interval & {
  id: string
  worker: string
  account: string
  skill: string
  version: number
  creator: string
  offered?: string
  replacement?: string
  canceled?: boolean
}
export type Card = {
  id: string
  worker: string
  account: string
  shift?: string
  version: number
  pending?: Block
  approved?: Block
  returned?: Block
  decision?: { actor: string; at: number; approved: boolean; reason: string }
  submitted: number
}
export type Change = {
  id: string
  revision: number
  period: string
  account: string
  manager: string
  at: number
  before: number
  after: number
  delta: number
  block: Block
  previous?: Block
}
export type TimeBatch = { id: string; period: string; actor: string; at: number; changes: Change[] }
export type Colleague = { id: string; account: string; manager: string; skills: string[] }
export type Times = {
  today: string
  period: string
  members: Colleague[]
  shifts: Shift[]
  cards: Card[]
  changes: Change[]
  signature: string
  batches: TimeBatch[]
  mine?: string
  options: { id: string; people: { account: string; id: string }[] }[]
}
