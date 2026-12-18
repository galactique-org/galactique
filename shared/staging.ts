import { z } from 'zod'
import { instant } from './incident-clock.ts'
import { extract } from './incident-review.ts'
import { incidentExample } from './incident-example.ts'

const key = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/)
export const sha = z.string().regex(/^[0-9a-f]{64}$/)
const evidence = z.strictObject({
  id: key,
  author: key,
  at: instant,
  audience: z.enum(['public', 'internal']),
})
export const pageSchema = extract.shape.pages.element.extend({
  history: z
    .array(
      z.strictObject({
        incident: key,
        notes: z.array(evidence.extend({ text: z.string().min(1).max(24000) })).max(500),
        files: z
          .array(
            evidence.extend({
              name: z.string().min(1).max(160),
              sha256: sha,
              base64: z.base64().max(500000),
            }),
          )
          .max(100),
      }),
    )
    .max(100),
})
export const packageSchema = z.strictObject({
  format: z.literal('galactique-history-1'),
  manifest: extract.shape.manifest,
  pages: z.array(pageSchema).min(1).max(20),
})
export const headerSchema = packageSchema
  .omit({ pages: true })
  .extend({ hashes: z.array(sha).min(1).max(20) })
export type Bundle = z.infer<typeof packageSchema>
export type Header = z.infer<typeof headerSchema>
export type HistoryPage = Bundle['pages'][number]
export type StageRow = {
  id: string
  source: string
  actor: string
  created: number
  status: 'Collecting' | 'Blocked' | 'Verified'
  received: number[]
  expected: number
  issues: string[] | null
  current: string | null
  version: number
  previous: string | null
  asOf: string
  rows: number
}
export type StageDetail = {
  bundle: Bundle
  keys: Record<string, string>
  switches: { version: number; target: string | null; actor: string; at: number }[]
}

export async function digest(data: Uint8Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}
export function fingerprint(value: unknown) {
  // JSONB does not preserve object property order.
  const text = JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  )
  return digest(new TextEncoder().encode(text))
}
export async function headerFor(bundle: Bundle): Promise<Header> {
  const pages = bundle.pages.slice().sort((a, b) => a.page - b.page)
  if (pages.length !== bundle.manifest.expectedPages || pages.some((p, i) => p.page !== i + 1))
    throw Error('Supply all pages once, numbered consecutively from 1.')
  return {
    format: bundle.format,
    manifest: bundle.manifest,
    hashes: await Promise.all(pages.map(fingerprint)),
  }
}
export async function historyExample(): Promise<Bundle> {
  const { manifest, pages } = incidentExample()
  manifest.choices.category = { printer: 'Hardware', network: 'Network' }
  pages[0].result[1].clock!.remainingMinutes = 120
  const last = pages[1].result[0]
  Object.assign(last.record, { parent_incident: 'case-101', caller_id: 'staff-1' })
  last.journal = { total: 2, public: 1, internal: 1 }
  last.attachments = { total: 1, verified: 1 }
  const body = 'Synthetic printer test\n'
  const sha256 = await digest(new TextEncoder().encode(body))
  return {
    format: 'galactique-history-1',
    manifest,
    pages: pages.map((page) => ({
      ...page,
      history: page.result.map(({ record: r }) => ({
        incident: r.sys_id,
        notes: [
          {
            id: r.sys_id + '-a',
            at: r.opened_at,
            author: 'staff-1',
            audience: 'public',
            text: 'The shared printer is offline.',
          },
          {
            id: r.sys_id + '-b',
            at: '2026-03-10T09:30:00-07:00',
            author: 'staff-2',
            audience: 'internal',
            text: 'Check the print queue after maintenance.',
          },
        ],
        files: [
          {
            id: r.sys_id + '-test',
            at: r.opened_at,
            author: 'staff-1',
            audience: 'public',
            name: 'print-test.txt',
            base64: btoa(body),
            sha256,
          },
        ],
      })),
    })),
  }
}
