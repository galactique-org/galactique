import type { Item, Person, Schema } from './model.ts'
import { mayWork } from './model.ts'
export const views = {
  services: ['Service health', 'service', 'outage'],
  shifts: ['On call', 'rotation', 'incident'],
  problems: ['Customer impact', 'case', 'problem'],
  drills: ['Recovery exercises', 'continuity', 'risk'],
} as const
export type View = keyof typeof views
export function tabsFor(user: Person, schemas: Schema[]) {
  return (Object.keys(views) as View[]).filter((view) =>
    views[view].slice(1).every((k) => schemas.some((s) => s.key === k && mayWork(s, user))),
  )
}
export const utc = (s: string) => (s ? Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(s) ? s : s + 'Z') : NaN)

// Count the union of outage intervals clipped to the selected observation period.
export function availability(service: Item, outages: Item[], from: number, to: number) {
  let invalid = 0
  const ranges = outages
    .flatMap((o) => {
      if (o.fields.Service !== service.id || o.state === 'Canceled') return []
      const start = utc(o.fields.Start)
      const end = o.fields.End ? utc(o.fields.End) : !o.ended && o.state !== 'Restored' ? to : NaN
      if (start >= to || end <= from) return []
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
        invalid++
        return []
      }
      return [[Math.max(start, from), Math.min(end, to)]]
    })
    .sort(([a], [b]) => a - b)
  let last = from,
    loss = 0
  for (const [start, end] of ranges) {
    loss += Math.max(0, end - Math.max(start, last))
    last = Math.max(last, end)
  }
  const objective = Number(service.fields['Availability target (%)'])
  const target = objective > 0 && objective <= 100 ? objective : null
  const budget = target === null ? null : Math.round(((to - from) * (100 - target)) / 100)
  return {
    id: service.id,
    title: service.title,
    target,
    budget,
    loss,
    invalid,
    incidents: ranges.length,
    percent: 100 * (1 - loss / (to - from)),
    remaining: budget === null ? null : budget - loss,
  }
}
export function coverage(rows: Item[], from: number, until: number) {
  const shifts = rows
    .filter(
      (s) => s.table === 'rotation' && !s.ended && s.owner && ['Active', 'Scheduled'].includes(s.state),
    )
    .map((r) => ({
      id: r.id,
      name: r.owner,
      start: utc(r.fields.Start),
      end: utc(r.fields.End),
      backup: r.fields['Escalation contact'] || '',
      version: r.version,
    }))
    .filter((s) => s.end > s.start && s.end > from && s.start < until)
  const edges = [
    ...new Set([
      from,
      until,
      ...shifts.flatMap((s) => [s.start, s.end]).filter((n) => n > from && n < until),
    ]),
  ].sort((a, b) => a - b)
  return edges.slice(0, -1).map((start, i) => ({
    start,
    end: edges[i + 1],
    people: shifts.filter((s) => s.start <= start && s.end > start),
  }))
}
