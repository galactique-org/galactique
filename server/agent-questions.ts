import { base } from '../shared/catalog.ts'
import { priorities } from '../shared/model.ts'
import type { Person } from '../shared/model.ts'
import type { Analysis, RecordAnalysis } from '../shared/work-analysis.ts'

type Lookup = (op: string, p: Record<string, string>) => Promise<any>
const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const aliases: Record<string, string> = {
  tickets: 'incident',
  ticket: 'incident',
  alerts: 'event',
  cases: 'case',
  devices: 'asset',
  hardware: 'asset',
  deals: 'opportunity',
  'change requests': 'change',
  'service requests': 'request',
  'service tests': 'circuit_test',
  'knowledge articles': 'knowledge',
  incidents: 'incident',
  'sla breaches': 'incident',
}
const names = base
  .flatMap((s) => {
    const label = clean(s.label)
    return [label, label.replace(/ies$/, 'y').replace(/s$/, ''), clean(s.key)].map((n) => [n, s.key])
  })
  .concat(Object.entries(aliases))
  .sort((a, b) => b[0].length - a[0].length)

export async function askWork(prompt: string, user: Person, read: Lookup) {
  const p = clean(prompt)
  if (
    /\b(create|delete|remove|cancel|resolve|approve|reject|edit|update|reassign|assign|close|send|request a|submit)\b/.test(
      p,
    )
  )
    return
  const analysis =
    /automation (opportunities|candidates)|what (can|should|could) (we|i) automate|repeat(ing|ed) work/.test(
      p,
    )
      ? 'repeats'
      : /alert patterns|log patterns/.test(p)
        ? 'patterns'
        : /event spikes|alert spikes|unusual (events|alerts)|event anomalies/.test(p)
          ? 'bursts'
          : /exposure priorities|prioriti[sz]e (reported )?(risks|exposures)|urgent exposures/.test(p)
            ? 'risk'
            : ''
  if (analysis) {
    const a: Analysis = await read('report', { analysis })
    return [
      a.title + ' · ' + a.total + ' findings',
      a.scope,
      ...a.rows.map((r) => r.title + ' · ' + r.detail + ' · ' + r.id),
    ].join('\n')
  }
  const topic = names.find(([name]) => (' ' + p + ' ').includes(' ' + name + ' '))?.[1]
  if (
    !topic ||
    !/^((can|could|would) you |please )?(how many|what|which|show|give|list|report|count|find|are there|do (i|we) have|group|summari[sz]e|break down|any|tell me)\b/.test(
      p,
    )
  )
    return
  const grouping = p.match(/\bby (owner|assignee|group|team|status|state|priority)\b/)?.[1]
  const label = base.find((s) => s.key === topic)!.label
  if (grouping) {
    if (/\b(my|overdue|today|last week|yesterday|assigned to me|unassigned|closed)\b/.test(p))
      return (
        'I can group recently created ' +
        label.toLowerCase() +
        ' by ' +
        grouping +
        '. For exact queue filters, open Reports.'
      )
    const days = p.match(/\b(\d+) days?\b/)?.[1] || '30'
    if (!['7', '30', '60'].includes(days)) return 'Choose 7, 30 or 60 days for a grouped report.'
    const by =
      grouping === 'status'
        ? 'state'
        : grouping === 'assignee'
          ? 'owner'
          : grouping === 'team'
            ? 'group'
            : grouping
    const data = await read('report', { table: topic, by, days })
    const rows: { key: string; total: number; open: number }[] = data.metrics
    return [
      label + ' created in the last ' + days + ' days · grouped by ' + grouping,
      ...rows
        .slice(0, 12)
        .map(
          (x) =>
            (by === 'priority' ? priorities[Number(x.key) - 1] : x.key) +
            ' · ' +
            x.open +
            ' open of ' +
            x.total,
        ),
      !rows.length ? 'No matching records.' : rows.length > 12 ? 'Showing the first 12 groups.' : '',
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (/\b(today|tomorrow|yesterday|week|month|days|since)\b/.test(p)) return
  const filters: Record<string, string> = { table: topic }
  if (!/\b(all|total)\b/.test(p) || /\b(open|active)\b/.test(p)) filters.status = 'open'
  if (/\b(closed|completed|resolved)\b/.test(p)) filters.status = 'closed'
  if (/\b(overdue|past due)\b/.test(p)) filters.status = 'overdue'
  if (/\b(my team|my group|our team)\b/.test(p)) filters.group = user.group
  else if (/\b(assigned to me|mine|my)\b/.test(p)) {
    if (user.role === 'employee' || /\b(my requests|i reported|i opened|submitted)\b/.test(p))
      filters.queue = 'personal'
    else filters.owner = user.name
  }
  if (/\bunassigned\b/.test(p)) filters.owner = '-'
  if (/\b(urgent|critical|p1)\b/.test(p)) filters.priority = '1'
  else if (/\b(high priority|p2)\b/.test(p)) filters.priority = '2'
  const term = prompt.match(/\b(?:about|containing|mentioning|matching)\s+(.+?)\s*[?.!]*$/i)?.[1]
  if (term) filters.q = term.slice(0, 180)
  const data = await read('find', filters)
  const scope = [
    filters.status || 'all statuses',
    filters.group,
    filters.queue
      ? 'requested by you'
      : filters.owner === '-'
        ? 'unassigned'
        : filters.owner
          ? 'assigned to you'
          : '',
    filters.priority && priorities[Number(filters.priority) - 1],
    filters.q,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    label +
    ' · ' +
    scope +
    '\n' +
    data.total +
    ' matching records.' +
    (data.total > data.rows.length ? ' Showing the most recently updated ' + data.rows.length + '.' : '')
  )
}

export function explainRecord(a: RecordAnalysis) {
  const hint = a.routing
  return (
    [
      a.brief,
      hint
        ? 'Suggested group · ' +
          hint.group +
          ' handled ' +
          hint.votes +
          ' of ' +
          hint.neighbors +
          ' comparable records. No assignment changed.'
        : a.examples.length
          ? 'Similar records do not point to one team.'
          : '',
      ...a.examples.map((x) => x.id + ' · ' + x.title + ' · ' + x.detail),
      ...a.links.map((x) => x.via + ' ' + x.relation + ' ' + x.id + ' · ' + x.title + ' · ' + x.state),
      a.truncated ? 'Partial result. Open Connections for more detail.' : '',
    ]
      .filter(Boolean)
      .join('\n') || 'No related work or comparable records found.'
  )
}
