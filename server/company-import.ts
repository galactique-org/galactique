import { z } from 'zod'
import type { Platform } from './platform.ts'
import { check, Fault } from './platform.ts'
import { company } from './company.ts'
import { codeSchema } from './company/core.ts'
import { sha, fingerprint } from '../shared/staging.ts'
import type { ImportReview } from '../shared/company-import.ts'
import type { Module } from '../shared/company.ts'
const input = z.strictObject({
  source: codeSchema,
  kind: z.string().max(48),
  rows: z
    .array(
      z.strictObject({
        code: z.string().max(180),
        values: z.record(z.string().max(60), z.string().max(8000)),
      }),
    )
    .min(1)
    .max(100),
  signature: sha.optional(),
})
// Stable request IDs let the normal command receipts reject a changed row or importer.
async function requestId(source: string, kind: string, code: string) {
  const h = await fingerprint(['company-import-v1', source, kind, code])
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    '5' + h.slice(13, 16),
    '8' + h.slice(17, 20),
    h.slice(20, 32),
  ].join('-')
}
export async function companyImport(app: Platform, body: unknown): Promise<ImportReview> {
  app.admin()
  const { q } = app
  const sheet = input.parse(body)
  const modules = (await company(app, false, undefined, new URLSearchParams())) as Module[]
  check(
    modules.some((m) => m.key === sheet.kind && m.start),
    'Creation unavailable',
    403,
  )
  const rows: ImportReview['rows'] = [],
    proof: string[] = [],
    seen = new Set<string>()
  await q('SAVEPOINT initial_sheet')
  for (const r of sheet.rows) {
    await q('SAVEPOINT source_row')
    try {
      const parsed = codeSchema.safeParse(r.code)
      check(parsed.success, 'Check record code')
      const code = parsed.data
      check(!seen.has(code), 'Duplicate code in file')
      seen.add(code)
      const token = await requestId(sheet.source, sheet.kind, code)
      const [prior] = await q('SELECT token FROM galactique_company_actions WHERE token=$1', [token])
      await company(
        app,
        true,
        { kind: sheet.kind, version: 0, code, token, action: 'start', values: r.values },
        new URLSearchParams(),
      )
      const [evidence] = await q<{ signature: string; hash: string }>(
        'SELECT signature,hash FROM galactique_company_actions WHERE token=$1',
        [token],
      )
      proof.push(evidence.signature, evidence.hash)
      rows.push({
        code,
        status: prior ? 'Matched' : 'New',
        reason: prior ? 'Original import matches. Current values will be kept.' : 'Ready to create',
      })
    } catch (e) {
      if (!(e instanceof Fault || e instanceof z.ZodError)) throw e
      await q('ROLLBACK TO source_row')
      rows.push({
        code: r.code,
        status: 'Blocked',
        reason: e instanceof Fault ? e.message : 'Check field values',
      })
    }
    await q('RELEASE source_row')
  }
  const blocked = rows.some((r) => r.status === 'Blocked')
  const signature = await fingerprint({
    actor: app.user.name,
    kind: sheet.kind,
    source: sheet.source,
    proof,
  })
  if (!sheet.signature || blocked || signature !== sheet.signature) await q('ROLLBACK TO initial_sheet')
  await q('RELEASE initial_sheet')
  if (sheet.signature)
    check(
      !blocked && sheet.signature === signature,
      'Import changed. Preview the complete file again.',
      409,
    )
  return { rows, ...(!blocked ? { signature } : {}) }
}
