import { z } from 'zod'

const hour = 3600000,
  day = 24 * hour
export const instant = z.iso
  .datetime({ offset: true })
  .refine((value) => Number.isFinite(Date.parse(value)))
export const businessWeek = z
  .strictObject({
    zone: z.string().min(1).max(80),
    startHour: z.int().min(0).max(23),
    endHour: z.int().min(1).max(24),
    holidays: z.array(z.iso.date()).max(366),
  })
  .refine((c) => c.startHour < c.endHour)
export const serviceClock = z.strictObject({
  budgetMinutes: z.int().positive().max(525600),
  remainingMinutes: z.number().min(-525600).max(525600),
  holds: z.array(z.strictObject({ start: instant, end: instant.nullable() })).max(100),
})

// Build once per snapshot. Elapsed time is measured on the UTC timeline between local
// shift boundaries. Never guess which instant a nonexistent or repeated local hour means.
type Week = z.infer<typeof businessWeek>
const boundaryCache = new Map<string, Map<number, { start: number; end: number }>>()
function* schedule(week: Week, from: number, until: number) {
  const key = JSON.stringify([week.zone, week.startHour, week.endHour])
  if (!boundaryCache.has(key)) {
    if (boundaryCache.size >= 24) boundaryCache.delete(boundaryCache.keys().next().value!)
    boundaryCache.set(key, new Map())
  }
  const cache = boundaryCache.get(key)!
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: week.zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  function offset(at: number) {
    const p = Object.fromEntries(format.formatToParts(at).map((part) => [part.type, part.value]))
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - at
  }
  const holidays = new Set(week.holidays)
  for (let date = Math.floor(from / day) * day - day; date <= until + day; date += day) {
    const d = new Date(date)
    if ([0, 6].includes(d.getUTCDay()) || holidays.has(d.toISOString().slice(0, 10))) continue
    const hit = cache.get(date)
    if (hit) {
      yield hit
      continue
    }
    const offsets = new Set([offset(date - day), offset(date), offset(date + day)])
    function boundary(h: number) {
      const candidates = [...offsets].filter((o) => offset(date + h * hour - o) === o)
      if (candidates.length !== 1) throw Error('Ambiguous shift boundary')
      return date + h * hour - candidates[0]
    }
    const start = boundary(week.startHour),
      end = boundary(week.endHour)
    if (end <= start) throw Error('Invalid shift')
    if (cache.size >= 3000) cache.clear()
    cache.set(date, { start, end })
    yield { start, end }
  }
}
export function businessClock(week: Week, asOf: number) {
  const shifts: { start: number; end: number; before: number }[] = []
  let total = 0
  for (const { start, end } of schedule(week, asOf - 366 * day, asOf)) {
    shifts.push({ start, end, before: total })
    total += end - start
  }
  function elapsed(at: number) {
    let lo = 0,
      hi = shifts.length
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      if (shifts[mid].end <= at) lo = mid + 1
      else hi = mid
    }
    const shift = shifts[lo]
    return shift ? shift.before + Math.max(0, at - shift.start) : total
  }
  return (opened: number, until: number, clock: z.infer<typeof serviceClock>, paused: boolean) => {
    if (opened > until || until > asOf || asOf - opened > 366 * day) return
    let prior = opened,
      active = elapsed(until) - elapsed(opened)
    if (paused !== (clock.holds.at(-1)?.end === null)) return
    for (const hold of clock.holds) {
      const start = Date.parse(hold.start),
        end = hold.end === null ? until : Date.parse(hold.end)
      if (start < prior || end < start || end > until) return
      active -= elapsed(end) - elapsed(start)
      prior = end
    }
    return clock.budgetMinutes - active / 60000
  }
}

export type ServicePolicy = { version: number; calendar: Week | null; actor: string; at: number }
export type IncidentTimer = {
  version: number
  calendar: Week
  budgetMinutes?: number
  holds: { start: number; end?: number; reason: 'On hold' | 'Resolved' }[]
}
export function workingMinutes(week: Week, from: number, to: number): number {
  if (from > to) return -workingMinutes(week, to, from)
  let ms = 0
  for (const { start, end } of schedule(week, from, to))
    ms += Math.max(0, Math.min(to, end) - Math.max(from, start))
  return ms / 60000
}
export function deadline(timer: IncidentTimer, opened: number, priority: number) {
  let remaining =
    timer.budgetMinutes !== undefined
      ? timer.budgetMinutes * 60000
      : [0, 4, 24, 72, 168][priority] * hour
  let cursor = opened
  // Consume work in each active segment. A hold after an existing breach cannot erase it.
  for (const hold of [...timer.holds, null]) {
    const until = hold?.start ?? Infinity
    // Include holidays, weekends and short workdays for imported commitments.
    const workdays = Math.ceil(remaining / ((timer.calendar.endHour - timer.calendar.startHour) * hour))
    for (const s of schedule(
      timer.calendar,
      cursor,
      Math.min(cursor + (550 + 2 * workdays) * day, until),
    )) {
      const start = Math.max(cursor, s.start),
        end = Math.min(until, s.end)
      if (end <= start) continue
      if (remaining <= end - start) return start + remaining
      remaining -= end - start
    }
    if (!hold) throw Error('No reachable service deadline')
    cursor = hold.end ?? hold.start
  }
  throw Error('Invalid service schedule')
}
