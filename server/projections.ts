import { z } from 'zod'
import { mayWork } from '../shared/model.ts'
import type { ReadModel } from './read.ts'
import { check } from './platform.ts'

// Fixed projections for live dashboard refreshes. No arbitrary SQL, custom
// fields, people, titles or descriptions leave the reporting endpoint.
const dimensions = {
  state: 'r.lifecycle',
  team: 'r.team',
  priority: 'r.priority::text',
  month: "to_char(to_timestamp(r.created/1000.0) AT TIME ZONE 'UTC','YYYY-MM')",
}
const options = z
  .object({
    by: z.enum(['state', 'team', 'priority', 'month']).default('state'),
    days: z.coerce.number().int().min(1).max(366).default(30),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict()
export async function projections(read: ReadModel, table: string | undefined, params: URLSearchParams) {
  const { app } = read
  const allowed = app.schemas.filter((s) => s.kind === 'task' && mayWork(s, app.user))
  check(allowed.length, 'Staff access required', 403)
  if (!table)
    return {
      tables: allowed.map((s) => ({ name: s.key, label: s.label })),
      dimensions: Object.keys(dimensions),
    }
  check(
    allowed.some((s) => s.key === table),
    'Reporting table unavailable',
    403,
  )
  const { by, days, limit } = options.parse(Object.fromEntries(params))
  const c = read.scope()
  const asOf = Date.now()
  c.add(
    'r.entity=' +
      c.bind(table) +
      ' AND r.created>=' +
      c.bind(asOf - days * 86400000) +
      ' AND r.created<=' +
      c.bind(asOf),
  )
  const rows = await app.q<{
    bucket: string
    total: number
    open: number
    closed: number
    overdue: number
  }>(
    `SELECT ${dimensions[by]} AS bucket, count(*)::int AS total,
 count(*) FILTER (WHERE r.ended=0)::int AS open,
 count(*) FILTER (WHERE r.ended>0)::int AS closed,
 count(*) FILTER (WHERE r.ended=0 AND r.paused=0 AND r.due>0 AND r.due<${c.bind(asOf)})::int AS overdue
 FROM galactique_records r WHERE ${c.sql}
 GROUP BY 1 ORDER BY total DESC,bucket ASC LIMIT ${c.bind(limit + 1)}`,
    c.args,
  )
  return { table, by, days, asOf, partial: rows.length > limit, rows: rows.slice(0, limit) }
}
