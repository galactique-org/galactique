import { z } from 'zod'
import { day, priorities } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'
import { isExternal } from '../shared/participation.ts'
import { check } from './platform.ts'
import type { ReadModel } from './read.ts'
import { outstanding } from './service.ts'

export function priorityIntent(text: string) {
  const p = text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  if (
    /\b(create|open a|close|change|cancel|report|add|assign|approve|reject|draft|send|order|start|update|delete|set|raise|lower|tomorrow|yesterday|week|month)\b/.test(
      p,
    ) ||
    /\b[a-z]{2,8}\d{5,}\b/.test(p)
  )
    return
  const team = /\b(our|teams?|groups?)\b/.test(p)
  const scope = team ? 'team' : 'personal'
  const limit = String(
    Math.min(10, Math.max(1, Number(p.match(/\b(?:top|first|show) (\d+)\b/)?.[1] || 5))),
  )
  if (/\b(approvals?|requests?|issues? i reported)\b/.test(p)) return
  if (/\b(due today|due by today|due before tonight|due by end of day|due this afternoon)\b/.test(p))
    return { scope, limit, window: 'today' }
  if (
    /\b(overdue|past due|late)\b/.test(p) &&
    /\b(my|mine|for me|assigned to me|i|teams?|groups?|our|whats|what is)\b/.test(p)
  )
    return { scope, limit, window: 'overdue' }
  if (
    /\b(top|main|highest|current|urgent|most important|biggest|my|our|today s|todays) (\d+ )?(priority|priorities)\b|\b(prioriti[sz]e|priorities|prioritise|my work|my to do|my todo|daily brief|morning brief|assigned to me|on my plate|my tasks|my assignments|work on first|do first|needs my attention|focus on|tackle first|next for me|on my list|workload)\b|\b(do|doing|work|handle|tackle|tasks|work on|to do|tickets|queue|important|urgent|prioritizing) (for )?(today|first|next|right now)\b/.test(
      p,
    )
  )
    return { scope, limit, window: 'top' }
}

// Find local calendar boundaries with Intl, including 23- and 25-hour days.
export function dayAt(now: number, zone: string) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const today = formatter.format(now)
  function boundary(direction: number) {
    let inside = now,
      outside = now + direction * 2 * day
    while (Math.abs(inside - outside) > 1) {
      const t = Math.floor((inside + outside) / 2)
      if (formatter.format(t) === today) inside = t
      else outside = t
    }
    return direction < 0 ? inside : outside
  }
  return { start: boundary(-1), end: boundary(1) }
}
export async function prioritiesFor(read: ReadModel, p: URLSearchParams, now = Date.now()) {
  const { user } = read.app
  const zone = z
    .string()
    .max(80)
    .parse(p.get('zone') || 'UTC')
  const window = z.enum(['top', 'today', 'overdue']).parse(p.get('window') || 'top')
  const scope = z.enum(['personal', 'team']).parse(p.get('scope') || 'personal')
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(10)
    .parse(p.get('limit') || 5)
  const team = scope === 'team'
  check(!isExternal(user) && (!team || user.role !== 'employee'), 'Internal work queue required', 403)
  let bounds
  try {
    bounds = dayAt(now, zone)
  } catch {
    check(false, 'Choose a valid time zone')
  }
  const { start, end } = bounds
  const c = read.scope()
  const actor = c.bind(user.name)
  const approvals = read.reviewable(c)
  const task =
    'r.entity=ANY(' +
    c.bind(read.app.schemas.filter((s) => s.kind === 'task').map((s) => s.key)) +
    '::text[])'
  const mine = team
    ? '(r.team=' +
      c.bind(user.group) +
      ' AND ' +
      read.staff(c) +
      ' AND (' +
      task +
      ' OR (' +
      approvals +
      ')))'
    : '(r.assignee=' + actor + ' AND ' + task + ')'
  const reply =
    '(r.reporter=' + actor + " AND r.lifecycle IN ('Awaiting customer','Awaiting information'))"
  c.add('r.ended=0')
  c.add(team ? mine : '(' + mine + ' OR (' + approvals + ') OR ' + reply + ')')
  const cutoff = c.bind(now),
    until = c.bind(end)
  if (window !== 'top')
    c.add(
      'r.paused=0 AND r.due>0 AND ' +
        (window === 'today' ? 'r.due>=' + c.bind(start) + ' AND r.due<' + until : 'r.due<' + cutoff),
    )
  const matches = await read.app.q<{ doc: Item; review: boolean; response: boolean; total: number }>(
    `SELECT r.doc,(${approvals}) AS review,${reply} AS response,count(*) OVER()::int AS total
 FROM galactique_records r WHERE ${c.sql}
 ORDER BY CASE WHEN ${reply} THEN 0 WHEN r.paused>0 OR (r.gate='Pending' AND NOT (${approvals})) THEN 2 ELSE 0 END,
 CASE WHEN r.priority=1 THEN 0 WHEN r.due>0 AND r.due<${cutoff} THEN 1 WHEN r.due>0 AND r.due<${until} THEN 2 WHEN (${approvals}) THEN 3 ELSE 4 END,
 r.priority, NULLIF(r.due,0) NULLS LAST, r.created, r.id LIMIT ${c.bind(limit)}`,
    c.args,
  )
  const rows = await read.sanitize(matches.map((x) => x.doc))
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  const results = rows.map((r, i) => {
    const { response, review } = matches[i]
    const next = review
      ? 'Review for approval'
      : response
        ? 'Reply requested'
        : r.approval === 'Pending'
          ? 'Waiting for approval'
          : r.paused
            ? 'On hold'
            : team && !r.owner
              ? 'Needs an owner'
              : r.state
    const deadline =
      !r.due || r.paused
        ? ''
        : (r.due < now ? 'overdue since ' : r.due < end ? 'due today, ' : 'due ') + time.format(r.due)
    return {
      record: r,
      reason: [next, priorities[r.priority - 1], deadline].filter(Boolean).join(' · '),
    }
  })
  const total = matches[0]?.total || 0
  const label = team ? user.group : 'You'
  const message = total
    ? (team ? user.group + ' priorities' : 'Your priorities') +
      ' · ' +
      (total > limit ? 'Top ' + limit + ' of ' : '') +
      total +
      ' · ' +
      zone
    : window === 'today'
      ? label + (team ? ' has' : ' have') + ' no open work due today in ' + zone + '.'
      : window === 'overdue'
        ? label + (team ? ' has' : ' have') + ' no overdue work.'
        : team
          ? user.group + ' has no open work in your scope.'
          : 'You have no open assignments, approvals to review or requests waiting for your reply.'
  const pending = !team && window === 'top' ? await outstanding(read.app) : undefined
  const lines = [
    message,
    ...results.map(({ record: r, reason }, i) => i + 1 + '. ' + r.id + ' · ' + r.title + '\n' + reason),
  ]
  if (pending?.equipment) lines.push('My equipment · ' + pending.equipment + ' pending confirmations')
  if (pending?.feedback) lines.push('Service feedback · ' + pending.feedback + ' optional surveys')
  return { total, answer: lines.join('\n\n'), rows: results.map((x) => x.record) }
}
