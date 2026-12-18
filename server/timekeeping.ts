import { z } from 'zod'
import { check } from './platform.ts'
import type { Platform } from './platform.ts'
import type { Query } from './tables.ts'
import { hrAccess, utcToday } from '../shared/staffing.ts'
import type { Absence, Worker } from '../shared/staffing.ts'
import { isExternal } from '../shared/participation.ts'
import { fingerprint } from '../shared/staging.ts'
import { monthCode } from '../shared/ledger.ts'
import { interval, block, minutes, overlaps } from '../shared/timekeeping.ts'
import type {
  Card,
  Times,
  Shift,
  TimeBatch,
  Change,
  Colleague,
  Interval,
  Block,
} from '../shared/timekeeping.ts'

const key = z.uuid(),
  skill = z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9 -]{0,47}$/)
const review = z.strictObject({ id: key, version: z.int().positive() })
const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('skill'), worker: key, skill }),
  interval.extend({ action: z.literal('publish'), id: key, worker: key, skill }),
  review.extend({ action: z.literal('offer'), replacement: key }),
  review.extend({ action: z.enum(['take', 'pass', 'cancelShift', 'recall']) }),
  z.strictObject({
    action: z.literal('submit'),
    id: key,
    shift: key.optional(),
    expected: z.int().positive().optional(),
    block,
  }),
  review.extend({ action: z.literal('correct'), block }),
  review.extend({
    action: z.literal('decide'),
    approve: z.boolean(),
    reason: z.string().trim().min(1).max(240),
  }),
  z.strictObject({ action: z.literal('batch'), period: monthCode, signature: z.string().length(64) }),
])
function range(start: string, end: string): Interval {
  return {
    start: start + 'T00:00',
    end: new Date(Date.parse(end) + 86400000).toISOString().slice(0, 16),
  }
}
const cards = async (q: Query, id: string) =>
  (await q<{ doc: Card }>('SELECT doc FROM galactique_timecards WHERE worker=$1', [id])).map(
    (r) => r.doc,
  )
function conflict(all: Card[], time: Interval, skip?: string) {
  return all.some(
    (c) =>
      c.id !== skip &&
      ((c.approved && overlaps(c.approved, time)) || (c.pending && overlaps(c.pending, time))),
  )
}
export async function checkTimeOff(q: Query, worker: string, start: string, end: string) {
  const time = range(start, end)
  const assigned = await q<{ doc: Shift }>('SELECT doc FROM galactique_shifts WHERE worker=$1', [worker])
  check(
    !assigned.some((s) => !s.doc.canceled && overlaps(s.doc, time)),
    'A published shift overlaps. Arrange coverage first.',
    409,
  )
  check(!conflict(await cards(q, worker), time), 'Time worked overlaps these dates', 409)
}
async function workerFor(app: Platform, id: string) {
  const [w] = await app.q<Worker & { manager: string }>(
    'SELECT w.*,p.manager FROM galactique_workers w JOIN galactique_positions p ON w.seat=p.code WHERE w.id=$1 FOR UPDATE OF w',
    [id],
  )
  const person = w && (await app.member(w.account))
  check(w && person && !isExternal(person), 'Active worker required', 409)
  return w
}
async function leave(q: Query, id: string, time: Interval) {
  const rows = await q<{ doc: Absence }>(
    "SELECT doc FROM galactique_absences WHERE worker=$1 AND doc->>'status' IN ('Pending','Approved')",
    [id],
  )
  check(
    !rows.some(({ doc: r }) => overlaps(range(r.start, r.end), time)),
    'Overlaps reserved or approved leave',
    409,
  )
}
async function eligible(app: Platform, id: string, s: Shift) {
  const w = await workerFor(app, id)
  check(w.since <= s.start.slice(0, 10), 'Shift begins before assignment')
  check(
    (await app.q('SELECT 1 FROM galactique_worker_skills WHERE worker=$1 AND skill=$2', [w.id, s.skill]))
      .length,
    'Required skill is missing',
    409,
  )
  const rows = await app.q<{ doc: Shift }>(
    'SELECT doc FROM galactique_shifts WHERE worker=$1 AND id<>$2',
    [w.id, s.id],
  )
  check(!rows.some(({ doc: r }) => !r.canceled && overlaps(s, r)), 'Another shift overlaps', 409)
  await leave(app.q, w.id, s)
  return w
}
async function history(app: Platform, doc: Card | Shift) {
  await app.q('INSERT INTO galactique_time_history VALUES($1,$2,$3,$4,$5)', [
    doc.id,
    doc.version,
    app.user.name,
    Date.now(),
    JSON.stringify(doc),
  ])
  return { id: doc.id, version: doc.version }
}
async function outstanding(q: Query, period: string) {
  const changes = (
    await q<{ doc: Change }>(
      'SELECT c.doc FROM galactique_time_changes c LEFT JOIN galactique_time_exports x USING(id,revision) WHERE c.period=$1 AND x.batch IS NULL ORDER BY c.id,c.revision',
      [period],
    )
  ).map((r) => r.doc)
  const signature = await fingerprint({ period, changes })
  return { changes, signature }
}
async function list(app: Platform, period: string): Promise<Times> {
  const { q, user } = app,
    hr = hrAccess(user),
    name = user.name
  const members = await q<Colleague>(
    'SELECT w.id,w.account,p.manager,ARRAY(SELECT skill FROM galactique_worker_skills k WHERE k.worker=w.id ORDER BY skill) AS skills FROM galactique_workers w JOIN galactique_positions p ON p.code=w.seat WHERE $1 OR w.account=$2 OR p.manager=$2 ORDER BY w.account',
    [hr, name],
  )
  const mine = members.find((m) => m.account === name)?.id
  const ids = members.map((m) => m.id)
  const shifts = (
    await q<{ doc: Shift }>(
      "SELECT doc FROM galactique_shifts WHERE worker=ANY($1::text[]) OR (offered=$2 AND doc->>'start'>$3) ORDER BY doc->>'start'",
      [ids, mine ?? null, new Date(Date.now()).toISOString().slice(0, 16)],
    )
  ).map((r) => r.doc)
  const rows = (
    await q<{ doc: Card }>(
      "SELECT doc FROM galactique_timecards WHERE worker=ANY($1::text[]) ORDER BY (doc->>'submitted')::bigint DESC",
      [ids],
    )
  ).map((r) => r.doc)
  const options: Times['options'] = []
  const upcoming = shifts.filter(
    (s) => s.worker === mine && !s.canceled && !s.offered && Date.parse(s.start + 'Z') > Date.now(),
  )
  if (upcoming.length) {
    const skills = [...new Set(upcoming.map((s) => s.skill))]
    const peers = await q<{ id: string; account: string; skill: string }>(
      'SELECT id,account,skill FROM (SELECT w.id,w.account,k.skill,row_number() OVER (PARTITION BY k.skill ORDER BY w.account) AS rank FROM galactique_workers w JOIN galactique_worker_skills k ON k.worker=w.id WHERE k.skill=ANY($1::text[]) AND w.id<>$2) people WHERE rank<=500 ORDER BY account',
      [skills, mine],
    )
    const buckets = new Map<string, { id: string; account: string }[]>()
    for (const { id, account, skill } of peers) {
      const people = buckets.get(skill) ?? []
      people.push({ id, account })
      buckets.set(skill, people)
    }
    for (const shift of upcoming) options.push({ id: shift.id, people: buckets.get(shift.skill) ?? [] })
  }
  const batches = hr
    ? (
        await q<{ doc: TimeBatch }>(
          'SELECT doc FROM galactique_time_batches WHERE period=$1 ORDER BY at_ms DESC',
          [period],
        )
      ).map((r) => r.doc)
    : []
  const pending = hr ? await outstanding(q, period) : { changes: [], signature: '' }
  return { today: utcToday(), period, members, shifts, cards: rows, mine, options, batches, ...pending }
}
async function validBlock(app: Platform, w: Worker, time: Block, skip?: string) {
  const day = time.start.slice(0, 10)
  const [hire] = await app.q<{ effective: string }>(
    'SELECT effective FROM galactique_postings WHERE worker=$1 AND version=1',
    [w.id],
  )
  check(hire && day >= hire.effective, 'Work must follow the original start date')
  check(
    minutes(time) > 0 && minutes(time) + time.pause <= 1440,
    'Use a positive shift of at most 24 hours with a shorter break',
  )
  check(Date.parse(time.end + 'Z') <= Date.now(), 'Only submit completed work')
  await leave(app.q, w.id, time)
  check(!conflict(await cards(app.q, w.id), time, skip), 'Another time entry overlaps', 409)
}
export async function timekeeping(
  app: Platform,
  write: boolean,
  body: unknown,
  params: URLSearchParams,
) {
  const { q, user } = app,
    name = user.name,
    hr = hrAccess(user)
  check(!isExternal(user), 'Internal accounts only', 403)
  if (!write) return list(app, monthCode.parse(params.get('period') || utcToday().slice(0, 7)))
  const c = command.parse(body)
  if (c.action === 'batch') {
    check(hr, 'People operations access required', 403)
    const [old] = await q<{ doc: TimeBatch }>(
      'SELECT doc FROM galactique_time_batches WHERE signature=$1 AND period=$2',
      [c.signature, c.period],
    )
    if (old) return old.doc
    const { changes, signature } = await outstanding(q, c.period)
    check(
      changes.length && signature === c.signature,
      'Approved hours changed. Review the updated batch.',
      409,
    )
    const doc: TimeBatch = {
      id: crypto.randomUUID(),
      period: c.period,
      actor: name,
      at: Date.now(),
      changes,
    }
    await q('INSERT INTO galactique_time_batches VALUES($1,$2,$3,$4,$5,$6)', [
      doc.id,
      c.period,
      name,
      doc.at,
      signature,
      JSON.stringify(doc),
    ])
    await q(
      'INSERT INTO galactique_time_exports SELECT id,revision,$1 FROM jsonb_to_recordset($2::jsonb) AS x(id text,revision int)',
      [doc.id, JSON.stringify(changes)],
    )
    return doc
  }
  if (c.action === 'skill') {
    check(hr, 'People operations access required', 403)
    const w = await workerFor(app, c.worker)
    check(w.account !== name, 'Another person must attest your skill', 403)
    await q('INSERT INTO galactique_worker_skills VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', [
      w.id,
      c.skill,
      name,
      Date.now(),
    ])
    return { skill: c.skill }
  }
  if (c.action === 'publish') {
    const w = await workerFor(app, c.worker)
    check(hr || w.manager === name, 'Only the assigned manager or People Ops can publish', 403)
    const duration = Date.parse(c.end + 'Z') - Date.parse(c.start + 'Z')
    check(
      duration > 0 && duration <= 86400000 && Date.parse(c.start + 'Z') > Date.now(),
      'Publish a future shift of up to 24 hours',
    )
    const s: Shift = {
      id: c.id,
      worker: w.id,
      account: w.account,
      version: 1,
      creator: name,
      start: c.start,
      end: c.end,
      skill: c.skill,
    }
    await eligible(app, w.id, s)
    const saved = await q(
      'INSERT INTO galactique_shifts VALUES($1,$2,NULL,$3) ON CONFLICT DO NOTHING RETURNING id',
      [s.id, w.id, JSON.stringify(s)],
    )
    check(saved.length, 'Shift ID already used', 409)
    return history(app, s)
  }
  if (
    c.action === 'offer' ||
    c.action === 'recall' ||
    c.action === 'cancelShift' ||
    c.action === 'take' ||
    c.action === 'pass'
  ) {
    const [row] = await q<{ doc: Shift }>('SELECT doc FROM galactique_shifts WHERE id=$1 FOR UPDATE', [
      c.id,
    ])
    const s = row?.doc
    check(s, 'Shift unavailable', 404)
    const w = await workerFor(app, s.worker)
    const respond = c.action === 'take' || c.action === 'pass'
    check(
      respond
        ? s.replacement === name
        : c.action === 'cancelShift'
          ? hr || w.manager === name
          : s.account === name,
      'Shift action unavailable',
      403,
    )
    check(
      s.version === c.version && !s.canceled && Date.parse(s.start + 'Z') > Date.now(),
      'Shift changed or already started',
      409,
    )
    if (c.action === 'offer') {
      check(!s.offered && c.replacement !== s.worker, 'Select another available worker')
      const other = await eligible(app, c.replacement, s)
      s.offered = other.id
      s.replacement = other.account
    } else {
      if (c.action === 'cancelShift') s.canceled = true
      else {
        check(s.offered, 'No open swap', 409)
        if (c.action === 'take') {
          const other = await eligible(app, s.offered, s)
          s.worker = other.id
          s.account = other.account
        }
      }
      delete s.offered
      delete s.replacement
    }
    s.version++
    await q('UPDATE galactique_shifts SET worker=$2,offered=$3,doc=$4 WHERE id=$1', [
      s.id,
      s.worker,
      s.offered || null,
      JSON.stringify(s),
    ])
    return history(app, s)
  }
  if (c.action === 'submit') {
    const [worker] = await q<Worker>('SELECT * FROM galactique_workers WHERE account=$1 FOR UPDATE', [
      name,
    ])
    check(worker, 'An active assignment is required')
    check(
      !c.expected || c.expected === worker.version,
      'Assignment changed. Review your manager again.',
      409,
    )
    const [prior] = await q<{ doc: Card }>('SELECT doc FROM galactique_timecards WHERE id=$1', [c.id])
    if (prior) {
      check(
        prior.doc.worker === worker.id &&
          prior.doc.shift === c.shift &&
          prior.doc.version === 1 &&
          (await fingerprint(prior.doc.pending)) === (await fingerprint(c.block)),
        'Time entry already used',
        409,
      )
      return { id: prior.doc.id, version: prior.doc.version }
    }
    await validBlock(app, worker, c.block)
    if (c.shift) {
      const [record] = await q<{ doc: Shift }>('SELECT doc FROM galactique_shifts WHERE id=$1', [
        c.shift,
      ])
      check(
        record &&
          record.doc.worker === worker.id &&
          !record.doc.canceled &&
          overlaps(record.doc, c.block),
        'Work must match your assigned shift',
        409,
      )
    }
    const card: Card = {
      id: c.id,
      worker: worker.id,
      account: name,
      submitted: Date.now(),
      pending: c.block,
      version: 1,
      ...(c.shift ? { shift: c.shift } : {}),
    }
    const created = await q(
      'INSERT INTO galactique_timecards VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id',
      [card.id, card.worker, c.shift || null, JSON.stringify(card)],
    )
    check(created.length, 'Shift already reported', 409)
    return history(app, card)
  }
  const [row] = await q<{ doc: Card }>('SELECT doc FROM galactique_timecards WHERE id=$1 FOR UPDATE', [
    c.id,
  ])
  const card = row?.doc
  check(card, 'Time entry unavailable', 404)
  const w = await workerFor(app, card.worker)
  check(
    c.action === 'correct' ? card.account === name : w.manager === name && card.account !== name,
    'Time entry action unavailable',
    403,
  )
  check(c.version === card.version, 'Time entry changed', 409)
  if (c.action === 'correct') {
    check(!card.pending, 'Wait for the pending decision', 409)
    await validBlock(app, w, c.block, c.id)
    if (card.approved)
      check(
        card.approved.start.slice(0, 7) === c.block.start.slice(0, 7),
        'Keep corrections in the original work month',
      )
    if (card.shift) {
      const [s] = await q<{ doc: Shift }>('SELECT doc FROM galactique_shifts WHERE id=$1', [card.shift])
      check(overlaps(s.doc, c.block), 'Correction must overlap the assigned shift')
    }
    card.pending = c.block
    card.submitted = Date.now()
    delete card.returned
  } else {
    check(c.action === 'decide' && card.pending, 'No pending hours', 409)
    if (c.approve) {
      await validBlock(app, w, card.pending, card.id)
      const before = card.approved ? minutes(card.approved) : 0,
        after = minutes(card.pending)
      const change: Change = {
        id: card.id,
        revision: card.version + 1,
        account: card.account,
        manager: name,
        at: Date.now(),
        period: card.pending.start.slice(0, 7),
        before,
        after,
        delta: after - before,
        block: card.pending,
        previous: card.approved,
      }
      await q('INSERT INTO galactique_time_changes VALUES($1,$2,$3,$4)', [
        card.id,
        change.revision,
        change.period,
        JSON.stringify(change),
      ])
      card.approved = card.pending
      delete card.returned
    } else card.returned = card.pending
    card.decision = { approved: c.approve, actor: name, at: Date.now(), reason: c.reason }
    delete card.pending
  }
  card.version++
  await q('UPDATE galactique_timecards SET doc=$2 WHERE id=$1', [card.id, JSON.stringify(card)])
  return history(app, card)
}
