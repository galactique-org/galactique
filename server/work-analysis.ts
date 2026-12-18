import { day, mayWork } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'
import { analyses } from '../shared/work-analysis.ts'
import type { AnalysisKey, Analysis, RecordAnalysis, LinkRow } from '../shared/work-analysis.ts'
import { check } from './platform.ts'
import type { ReadModel } from './read.ts'
import { edges } from './relations.ts'

const terms = (r: Item) =>
  new Set(
    (r.title + ' ' + r.description.slice(0, 1200))
      .toLowerCase()
      .match(/[\p{L}\p{N}]{3,}/gu)
      ?.filter(
        (t) =>
          ![
            'the',
            'and',
            'for',
            'with',
            'from',
            'this',
            'that',
            'can',
            'need',
            'please',
            'not',
            'have',
            'was',
            'are',
            'our',
            'has',
            'help',
          ].includes(t),
      ) || [],
  )
export function predict(r: Item, history: Item[]) {
  const target = terms(r)
  const peers = history
    .filter(
      (x) =>
        x.table === r.table && x.id !== r.id && x.ended && !['Canceled', 'Rejected'].includes(x.state),
    )
    .map((x) => {
      const other = terms(x)
      const common = [...target].filter((t) => other.has(t)).length
      return { x, common, score: common / (target.size + other.size - common || 1) }
    })
    .filter((p) => p.common >= 2 && p.score >= 0.22)
    .sort((a, b) => b.score - a.score || b.x.ended - a.x.ended)
    .slice(0, 5)
  const votes = new Map<string, number>()
  for (const { x } of peers) votes.set(x.group, (votes.get(x.group) || 0) + 1)
  const best = [...votes].sort((a, b) => b[1] - a[1])[0]
  const routing =
    best && best[1] >= 2 && best[1] / peers.length >= 0.6
      ? { group: best[0], votes: best[1], neighbors: peers.length }
      : undefined
  return {
    routing,
    examples: peers.map(({ x, score }) => ({
      id: x.id,
      title: x.title,
      state: x.state,
      detail: [
        Math.round(score * 100) + '% term overlap',
        x.group,
        (x.resolution || x.fields.Resolution || '').slice(0, 260),
      ]
        .filter(Boolean)
        .join(' · '),
    })),
  }
}
function summary(item: Item) {
  const f = item.fields
  switch (item.table) {
    case 'account':
      return [f.Industry, f.Region].filter(Boolean).join(' · ')
    case 'telecom':
      return [f.Site, f.Circuit, f['Bandwidth (Mbps)'] && f['Bandwidth (Mbps)'] + ' Mbps']
        .filter(Boolean)
        .join(' · ')
    case 'order':
    case 'quote':
    case 'opportunity':
      return [f.Product, f.Amount && '$' + f.Amount, f['Delivery date'] || f.Expires || f['Close date']]
        .filter(Boolean)
        .join(' · ')
    case 'case':
    case 'incident':
      return [f.Product || f.Category, item.owner || item.group, item.resolution || f.Resolution]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 350)
    case 'contract':
      return [
        f.Counterparty,
        f.Value && '$' + f.Value,
        f.Start && 'From ' + f.Start,
        f.End && 'Ends ' + f.End,
        f.Terms?.slice(0, 450),
      ]
        .filter(Boolean)
        .join(' · ')
    default:
      return item.owner || item.group
  }
}
export async function recordAnalysis(read: ReadModel, id: string): Promise<RecordAnalysis> {
  const { app } = read
  const allowed = app.schemas.filter((s) => mayWork(s, app.user)).map((s) => s.key)
  const root = await app.require(id)
  check(allowed.includes(root.table), 'Staff access required', 403)
  const [current] = await read.sanitize([root])
  const seen = new Set([id])
  const links: LinkRow[] = []
  let truncated = false
  let frontier = [current]
  for (let depth = 0; depth < 2 && frontier.length; depth++) {
    const c = read.scope()
    const targets = c.bind(frontier.map((r) => r.id))
    c.add('r.entity=ANY(' + c.bind(allowed) + '::text[])')
    c.add('NOT r.id=ANY(' + c.bind([...seen]) + '::text[])')
    c.add(
      `r.id IN (SELECT target FROM galactique_edges WHERE source=ANY(${targets}::text[]) UNION SELECT source FROM galactique_edges WHERE target=ANY(${targets}::text[]))`,
    )
    const found = await app.q<{ doc: Item }>(
      `SELECT r.doc FROM galactique_records r WHERE ${c.sql} ORDER BY r.updated DESC,r.id LIMIT 51`,
      c.args,
    )
    truncated ||= found.length > 50
    const next: Item[] = []
    for (const r of await read.sanitize(found.slice(0, 50).map((a) => a.doc))) {
      for (const via of frontier) {
        const out = edges(app.schema(via.table), via).find((e) => e.target === r.id)
        const incoming = edges(app.schema(r.table), r).find((e) => e.target === via.id)
        if (!out && !incoming) continue
        const relation = (out || incoming)!.relation.replace(/^field:/, '')
        links.push({
          id: r.id,
          table: r.table,
          title: r.title,
          state: r.state,
          via: via.id,
          relation: (out ? '→ ' : '← ') + relation,
          detail: summary(r),
        })
        seen.add(r.id)
        next.push(r)
        break
      }
    }
    frontier = next
  }
  const related = links.filter((t) => t.via === id)
  const counts = new Map<string, number>()
  for (const t of related) counts.set(t.table, (counts.get(t.table) || 0) + 1)
  const brief = [summary(current), ...Array.from(counts, ([k, n]) => app.schema(k).label + ' · ' + n)]
    .filter(Boolean)
    .join('\n')
  if (['incident', 'case'].includes(root.table)) {
    const recent = await read.page(
      new URLSearchParams({ status: 'closed', table: root.table, limit: '250' }),
      false,
    )
    return { links, truncated, brief, ...predict(current, recent.rows) }
  }
  return { links, truncated, brief, examples: [] }
}

export async function analyse(read: ReadModel, key: AnalysisKey, now = Date.now()): Promise<Analysis> {
  check(Object.hasOwn(analyses, key), 'Unknown analysis', 404)
  const { app } = read
  const models = app.schemas
    .filter(
      (s) =>
        s.kind === 'task' &&
        mayWork(s, app.user) &&
        (key === 'repeats'
          ? ['incident', 'case', 'request_item', 'catalog_task', 'task', 'workplace'].includes(s.key)
          : key === 'bursts' || key === 'patterns'
            ? s.key === 'event'
            : ['exposure', 'image_finding', 'intelligence'].includes(s.key)),
    )
    .map((s) => s.key)
  check(models.length, 'No eligible queues', 403)
  const title = analyses[key]
  if (key === 'patterns') return patterns(read, now)
  if (key === 'risk') {
    const { rows, total } = await read.page(
      new URLSearchParams({ models: models.join(','), status: 'open', limit: '250' }),
    )
    const today = new Date(now).toISOString().slice(0, 10)
    const ranked = rows
      .map((r) => {
        const f = r.fields
        const due = f['Due date'] || f['Remediation due']
        const overdue = due && due < today
        const severe = Number(f.Score) >= 9 || f.Severity === 'Critical' || f.Relevance === 'Affected'
        const count = (overdue ? 4 : 0) + (severe ? 2 : 0) + (r.priority <= 2 ? 1 : 0)
        return {
          id: r.id,
          title: r.title,
          state: r.state,
          model: r.table,
          count,
          detail: [
            overdue ? 'Past target' : due,
            severe ? 'Critical or affected' : f.Severity,
            r.owner || 'Unassigned',
          ]
            .filter(Boolean)
            .join(' · '),
        }
      })
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    return {
      title,
      scope:
        'Recent open items ranked by missed target, critical severity or confirmed impact, then priority. Up to 250 records. Dates use UTC.',
      rows: ranked,
      total,
    }
  }
  const c = read.scope()
  c.add('r.entity=ANY(' + c.bind(models) + '::text[])')
  const event = key === 'bursts'
  if (event) c.add('r.created>=' + c.bind(now - 8 * day))
  else c.add('r.ended>=' + c.bind(now - 30 * day) + " AND r.lifecycle NOT IN ('Canceled','Rejected')")
  const today = c.bind(now - day)
  const label = event
    ? "coalesce(nullif(doc->'fields'->>'Source',''),'Unspecified')"
    : "lower(trim(regexp_replace(doc->>'title','[0-9]+','#','g')))"
  const groups = await app.q<{
    id: string
    model: string
    name: string
    recent: number
    prior: number
    hours: number
    total: number
  }>(
    `WITH samples AS (
 SELECT r.*, ${label} AS label FROM galactique_records r WHERE ${c.sql}
 ), groups AS (
 SELECT entity AS model,label AS name,(array_agg(id ORDER BY updated DESC,id))[1] AS id,
 count(*) FILTER(WHERE created>=${today})::int recent,count(*) FILTER(WHERE created<${today})::int prior,
 round(avg((ended-created)/3600000.0),1)::float8 AS hours FROM samples GROUP BY entity,label
 ) SELECT *,count(*) OVER()::int total FROM groups
 WHERE ${event ? 'recent>=3 AND recent>2.0*prior/7' : 'recent+prior>=2'}
 ORDER BY ${event ? 'recent' : 'recent+prior'} DESC,name,id LIMIT 50`,
    c.args,
  )
  const docs = await app.q<{ doc: Item }>(
    'SELECT doc FROM galactique_records WHERE id=ANY($1::text[])',
    [groups.map((g) => g.id)],
  )
  const rows = groups.map((g) => {
    const r = docs.find((t) => t.doc.id === g.id)!.doc
    return {
      id: g.id,
      title: event ? g.name : r.title,
      model: g.model,
      state: r.state,
      count: event ? g.recent : g.recent + g.prior,
      detail: event
        ? g.recent + ' new alerts in 24 hours · prior daily average ' + (g.prior / 7).toFixed(1)
        : g.recent + g.prior + ' completions · ' + g.hours + ' h average elapsed time',
    }
  })
  return {
    title,
    rows,
    total: groups[0]?.total || 0,
    scope: event
      ? 'New alert records per source in 24 hours. Flags at least three and over twice the prior seven-day daily average. Repeated occurrences on an existing alert are excluded.'
      : 'Repeated completions over 30 days, grouped by type and title with digits normalized. Elapsed time includes waiting. Validate actual labor before estimating savings.',
  }
}

// Retain only common operational terms. Values, hosts, paths and any other
// text act as variable slots. Never return a representative raw message.
const vocabulary = new Set(
  'error warning failed failure critical high low memory cpu usage threshold exceeded disk space full timeout timed out connection disconnected refused unavailable retry request response service slow latency invalid read write database network host down lost queue backlog storage capacity limit reached stopped restarted health check unhealthy degraded'.split(
    ' ',
  ),
)
async function patterns(read: ReadModel, now: number): Promise<Analysis> {
  const c = read.scope()
  c.add("r.entity='event' AND r.created>=" + c.bind(now - 8 * day) + ' AND r.created<=' + c.bind(now))
  const sample = await read.app.q<{ id: string; state: string; created: number; title: string }>(
    "SELECT id,lifecycle state,created::float8 created,doc->>'title' title FROM galactique_records r WHERE " +
      c.sql +
      ' ORDER BY created DESC,id LIMIT 5001',
    c.args,
  )
  const groups = new Map<string, { id: string; state: string; recent: number; prior: number }>()
  for (const { id, state, created, title } of sample.slice(0, 5000)) {
    const parts = title
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/^[([,:;]+|[)\].,:;]+$/g, ''))
      .map((t) => (vocabulary.has(t) ? t : '…'))
    if (parts.filter((t) => t !== '…').length < 2) continue
    const pattern = parts.filter((t, i) => t !== '…' || parts[i - 1] !== t).join(' ')
    const group = groups.get(pattern) ?? { id, state, recent: 0, prior: 0 }
    if (created >= now - day) group.recent++
    else group.prior++
    groups.set(pattern, group)
  }
  const rows = [...groups]
    .filter(([, g]) => g.recent >= 3 && g.recent > (2 * g.prior) / 7)
    .map(([title, g]) => ({
      id: g.id,
      title,
      count: g.recent,
      state: g.state,
      model: 'event',
      detail:
        g.recent + ' matching alerts in 24 hours · prior daily average ' + (g.prior / 7).toFixed(1),
    }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
  return {
    title: analyses.patterns,
    total: rows.length,
    rows: rows.slice(0, 50),
    scope:
      'Groups new alert titles by common operational words. Other values are masked. At least three in 24 hours and over twice the previous seven-day average. Open a record to verify the pattern.' +
      (sample.length > 5000 ? ' Partial sample of the newest 5,000 alerts.' : ''),
  }
}
