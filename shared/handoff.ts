import { z } from 'zod'
import { sha } from './staging.ts'
const key = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/)
const rev = z.string().regex(/^\d{1,18}$/)
const title = z.string().trim().min(1).max(180)
const writer = z.enum(['Source', 'Target'])
const positive = z.int().positive().max(2147483646)
const change = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('Create'), number: key, title, caller: key, parent: key.optional() }),
  z.strictObject({ kind: z.literal('Edit'), revision: rev, title }),
  z.strictObject({ kind: z.literal('Reparent'), revision: rev, parent: key.nullable() }),
  z.strictObject({ kind: z.literal('Merge'), revision: rev, into: key }),
  z.strictObject({ kind: z.literal('Delete'), revision: rev }),
])
export const delta = z.strictObject({
  writer,
  epoch: positive,
  sequence: positive,
  token: key,
  external: key,
  change,
})
export const batch = z.strictObject({
  format: z.literal('galactique-deltas-1'),
  run: sha,
  events: z.array(delta).min(1).max(100),
})
export const handoffCommand = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('open'), run: sha }),
  batch.extend({ action: z.literal('send') }),
  z.strictObject({ action: z.literal('sync'), run: sha, epoch: positive, through: positive }),
  z.strictObject({ action: z.literal('switch'), run: sha, epoch: positive, checkpoint: sha }),
])
export type Side = z.infer<typeof writer>
export type Delta = z.infer<typeof delta>
export type Mirror = {
  external: string
  local: string
  revision: string
  number: string
  title: string
  caller: string
  parent?: string
  merged?: string
  deleted?: boolean
  origin: string
}
export type Log = {
  event: Delta
  actor: string
  at: number
  before: string | null
  after: string
  created?: string
}
export type Authority = {
  writer: Side
  actor: string
  epoch: number
  at: number
  head: number
  digest: string
}
export type Control = { run: string; writer: Side; epoch: number; head: number; delivered: number }
export type Handoff = Control & {
  rows: Mirror[]
  digests: Record<Side, string>
  checkpoint: string
  matched: boolean
  authority: Authority[]
  recent: (Log & { deliveredAt: number | null })[]
  callers: string[]
}
export const alternate = (side: Side): Side => (side === 'Source' ? 'Target' : 'Source')
