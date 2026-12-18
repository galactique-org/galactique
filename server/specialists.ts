import { z } from 'zod'
import { tools, writes } from '../shared/specialists.ts'
import type { Specialist, StudioStats } from '../shared/specialists.ts'
import { groups } from '../shared/model.ts'
import type { Person } from '../shared/model.ts'
import type { Query } from './tables.ts'
import { check, Platform } from './platform.ts'
const schema = z
  .object({
    id: z.uuid().optional(),
    version: z.number().int().min(0),
    name: z.string().trim().min(2).max(80),
    group: z.string().refine((g) => groups.includes(g)),
    instructions: z.string().trim().min(1).max(2000),
    starter: z.string().trim().min(1).max(200),
    tools: z.array(z.enum(tools)).min(1).max(tools.length),
    actions: z.array(z.enum(writes)).max(writes.length),
    enabled: z.boolean(),
  })
  .strict()
const permitted = (s: Specialist, u: Person) => s.enabled && u.role !== 'external' && s.group === u.group
export async function specialist(
  q: Query,
  user: Person,
  ref?: { id: string; version: number },
  lock = false,
) {
  if (!ref) return
  const [row] = await q<{ doc: Specialist }>(
    'SELECT doc FROM galactique_config WHERE id=$1' + (lock ? ' FOR SHARE' : ''),
    ['specialist:' + ref.id],
  )
  check(
    row && row.doc.version === ref.version && permitted(row.doc, user),
    'Specialist changed or unavailable. Start a new conversation.',
    409,
  )
  return row.doc
}
async function catalog(q: Query) {
  return (
    await q<{ doc: Specialist }>(
      "SELECT doc FROM galactique_config WHERE id LIKE 'specialist:%' ORDER BY doc->>'name'",
    )
  ).map((r) => r.doc)
}
export async function options(q: Query, user: Person) {
  if (user.role === 'external') return []
  return (await catalog(q))
    .filter((s) => permitted(s, user))
    .map(({ id, version, name, starter, actions, tools }) => ({
      id,
      version,
      name,
      starter,
      actions,
      tools,
    }))
}
export async function publish(app: Platform, input: unknown) {
  app.admin()
  const data = schema.parse(input)
  check(data.id ? data.version > 0 : data.version === 0, 'Choose the current revision')
  check(
    new Set(data.actions).size === data.actions.length && new Set(data.tools).size === data.tools.length,
    'Duplicate tools',
  )
  check(
    !data.actions.some((a) => a === 'edit' || a === 'draftDemand') || data.tools.includes('record'),
    'Editing and draft demands require record lookup',
  )
  const profile = { ...data, id: data.id || crypto.randomUUID(), version: data.version + 1 }
  const key = 'specialist:' + profile.id
  const result = data.id
    ? await app.q(
        "UPDATE galactique_config SET doc=$2 WHERE id=$1 AND (doc->>'version')::int=$3 RETURNING id",
        [key, JSON.stringify(profile), data.version],
      )
    : await app.q('INSERT INTO galactique_config VALUES ($1,$2) RETURNING id', [
        key,
        JSON.stringify(profile),
      ])
  check(result.length, 'A different administrator changed this specialist. Refresh first.', 409)
  await app.set('publisher:' + profile.id, { name: app.user.name, at: Date.now() })
  await app.set('specialist-version:' + profile.id + ':' + profile.version, profile)
  await app.log(
    '',
    'Agent studio',
    (profile.enabled ? 'Published ' : 'Disabled ') +
      profile.name +
      ' v' +
      profile.version +
      ' · ' +
      profile.group,
    true,
  )
  return profile
}
export async function statistics(app: Platform): Promise<StudioStats> {
  app.admin()
  const since = Date.now() - 30 * 86400000
  const retained =
    " FROM galactique_threads t CROSS JOIN LATERAL jsonb_array_elements(t.doc->'messages') m WHERE t.updated >= $1 AND (m->>'at')::bigint >= $1"
  const bySkill = await app.q<StudioStats['bySkill'][number]>(
    `SELECT COALESCE((t.doc->'specialist'->>'id')||'@'||(t.doc->'specialist'->>'version'),'general') AS id, COALESCE(t.doc->'specialist'->>'name'||' v'||(t.doc->'specialist'->>'version'),'General agent') AS name,count(*)::int turns,
 count(*) FILTER(WHERE m->>'status'='applied')::int applied,count(*) FILTER(WHERE m->>'status'='dismissed')::int dismissed,count(*) FILTER(WHERE m->>'status'='proposed')::int pending` +
      retained +
      ' GROUP BY 1,2 ORDER BY turns DESC',
    [since],
  )
  const usage = await app.q<StudioStats['usage'][number]>(
    `SELECT COALESCE(m->'usage'->>'model','Unknown') AS model,
 sum(COALESCE((m->'usage'->>'requests')::int,0))::float8 requests,
 sum(COALESCE((m->'usage'->>'input')::bigint,0))::float8 input,
 sum(COALESCE((m->'usage'->>'cached')::bigint,0))::float8 cached,
 sum(COALESCE((m->'usage'->>'output')::bigint,0))::float8 output,
 sum(COALESCE((m->'usage'->>'missing')::int,1))::float8 missing` +
      retained +
      " AND m->>'provider'='OpenAI' GROUP BY 1 ORDER BY requests DESC",
    [since],
  )
  const publishers = await app.q<{ id: string; doc: StudioStats['publishers'][string] }>(
    "SELECT id,doc FROM galactique_config WHERE id LIKE 'publisher:%'",
  )
  return {
    catalog: await catalog(app.q),
    bySkill,
    monthly: await app.q<StudioStats['monthly'][number]>(
      `SELECT month,model,requests::float8 requests,missing::float8 missing,
       input_tokens::float8 AS input, cached::float8 cached, output_tokens::float8 AS output
       FROM galactique_model_usage ORDER BY month DESC,model`,
    ),
    usage,
    publishers: Object.fromEntries(publishers.map((p) => [p.id.slice('publisher:'.length), p.doc])),
  }
}
