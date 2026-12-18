import { worker } from './directory.ts'
import type { Query } from './tables.ts'
import { Platform } from './platform.ts'
import { company } from './company.ts'
import type { Space } from './company/collaboration.ts'
import { attest } from './company/team.ts'
import { monthlyTasks } from '../shared/team.ts'
import type { TeamView } from '../shared/team.ts'
import { fingerprint } from '../shared/staging.ts'

// Only the owner can schedule this. Build each month using that account's
// current grants, never the worker's grants. No email or provider traffic.
export async function scheduledReports(q: Query, now: number) {
  const d = new Date(now)
  const through = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7)
  const rows = await q<{ kind: string; code: string; version: number; doc: Space }>(
    `SELECT kind,code,version,doc FROM galactique_company_cases
      WHERE kind IN ('channels','mail') AND doc->>'schedule'='true'
      AND doc->>'lastReviewMonth'<$1
      AND EXISTS (SELECT 1 FROM galactique_principals WHERE account=doc->>'owner' AND active)
      ORDER BY updated,kind,code LIMIT 50 FOR UPDATE SKIP LOCKED`,
    [through],
  )
  const directory = new Platform(q, worker)
  for (const { kind, code, version, doc } of rows) {
    const owner = await directory.member(doc.owner)
    if (!owner || owner.external) continue
    const app = await new Platform(q, owner).load()
    const view = (await company(
      app,
      false,
      null,
      new URLSearchParams({ kind, code, team: '1' }),
    )) as TeamView
    if (!view.canPlan || view.role !== 'Owner' || !view.metric) continue
    // Catch up one month per run in order. Advancing directly to the most
    // recent month would permanently skip earlier months during an outage.
    const last = new Date(doc.lastReviewMonth! + '-01T00:00:00Z')
    if (!Number.isFinite(+last)) continue
    last.setUTCMonth(last.getUTCMonth() + 1)
    const month = last.toISOString().slice(0, 7)
    if (month > through) continue
    const report = await attest(month, view.metric, worker.name, monthlyTasks(view.items, month), now)
    ;(doc.reports ??= []).push(report)
    doc.lastReviewMonth = month
    const json = JSON.stringify(doc)
    if (new TextEncoder().encode(json).length > 2000000) continue
    await q(
      'UPDATE galactique_company_cases SET version=version+1,updated=$3,doc=$4 WHERE kind=$1 AND code=$2',
      [kind, code, now, json],
    )
    await q('INSERT INTO galactique_company_actions VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
      crypto.randomUUID(),
      kind,
      code,
      version + 1,
      worker.name,
      'monthly report',
      now,
      report.hash,
      await fingerprint(doc),
    ])
  }
}
