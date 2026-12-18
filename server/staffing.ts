import { z } from 'zod'
import { checkTimeOff } from './timekeeping.ts'
import { groups, mayWork } from '../shared/model.ts'
import { isExternal } from '../shared/participation.ts'
import { hrAccess, utcToday, leaveDays, balance } from '../shared/staffing.ts'
import type {
  Position,
  Worker,
  Posting,
  Move,
  Allowance,
  Absence,
  WorkRef,
  Workforce,
} from '../shared/staffing.ts'
import { check } from './platform.ts'
import type { Platform } from './platform.ts'
import type { Query } from './tables.ts'

const text = z.string().trim().min(1).max(120)
const code = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_.-]{1,48}$/)
const version = z.int().positive()
const review = z.strictObject({ id: z.uuid(), version })
const command = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('position'),
    code,
    title: text,
    team: z.enum(groups),
    manager: text,
  }),
  z.strictObject({ action: z.literal('hire'), account: text, seat: code, since: z.iso.date() }),
  z.strictObject({
    action: z.literal('move'),
    worker: z.uuid(),
    version,
    destination: code,
    successor: text.optional(),
    effective: z.iso.date(),
    items: z.array(z.strictObject({ id: text, version })).max(100),
  }),
  review.extend({ action: z.enum(['approve', 'decline', 'cancel', 'apply']) }),
  z.strictObject({
    action: z.literal('grant'),
    worker: z.uuid(),
    year: z.int().min(2000).max(2200),
    days: z.int().min(1).max(366),
    holidays: z.array(z.iso.date()).max(366),
  }),
  z.strictObject({
    action: z.literal('request'),
    id: z.uuid(),
    start: z.iso.date(),
    end: z.iso.date(),
    expected: z.strictObject({ assignment: version, available: z.int() }).optional(),
  }),
  review.extend({ action: z.enum(['acceptLeave', 'declineLeave', 'withdraw']) }),
])
async function active(app: Platform, account: string) {
  const person = await app.member(account)
  check(person && !isExternal(person), 'Select an active internal account', 409)
  return person
}
async function seat(q: Query, key: string) {
  const [position] = await q<Position>('SELECT * FROM galactique_positions WHERE code=$1', [key])
  check(position, 'Position unavailable', 404)
  return position
}
export async function vacancy(q: Query, key: string, conversion = '') {
  check(
    !(
      await q(
        "SELECT id FROM galactique_workers WHERE seat=$1 UNION ALL SELECT id FROM galactique_transfers WHERE destination=$1 AND status='Pending' UNION ALL SELECT code FROM galactique_company_cases WHERE kind='conversion' AND doc->>'seat'=$1 AND code<>$2 AND doc->>'worker' IS NULL AND doc->>'canceled' IS NULL",
        [key, conversion],
      )
    ).length,
    'Position is filled or reserved',
    409,
  )
  return seat(q, key)
}
async function work(q: Query, account: string) {
  const rows = await q<WorkRef>(
    "SELECT id,entity AS \"table\",doc->>'title' AS title,version::int FROM galactique_records WHERE assignee=$1 AND entity IN ('opportunity','task') AND ended=0 ORDER BY id LIMIT 101",
    [account],
  )
  check(
    rows.length <= 100,
    'Reconcile this portfolio before transferring more than 100 open tasks and opportunities',
  )
  return rows
}
async function validateHandoff(
  app: Platform,
  worker: Worker,
  items: { id: string; version: number }[],
  successor: string,
) {
  const rows = await work(app.q, worker.account)
  check(
    rows.length === items.length &&
      rows.every((r, i) => r.id === items[i].id && r.version === items[i].version),
    'Open work changed. Review a new handoff.',
    409,
  )
  if (rows.length) {
    check(successor && successor !== worker.account, 'Select a different successor')
    const user = await active(app, successor)
    check(
      rows.every((r) => mayWork(app.schema(r.table), user)),
      'Successor cannot own all selected work',
      409,
    )
  }
  return rows
}
async function audit(app: Platform, doc: Move | Absence) {
  await app.q('INSERT INTO galactique_people_history VALUES($1,$2,$3,$4,$5)', [
    doc.id,
    doc.version,
    app.user.name,
    Date.now(),
    JSON.stringify(doc),
  ])
  return { id: doc.id, status: doc.status, version: doc.version }
}
async function list(app: Platform, params: URLSearchParams) {
  const { q, user } = app,
    name = user.name,
    hr = hrAccess(user)
  if (params.has('handoff')) {
    app.admin()
    const [worker] = await q<Worker>('SELECT * FROM galactique_workers WHERE id=$1', [
      params.get('handoff'),
    ])
    check(worker, 'Worker unavailable', 404)
    return work(q, worker.account)
  }
  const workers = await q<Worker>(
    'SELECT * FROM galactique_workers WHERE $1 OR account=$2 ORDER BY account',
    [hr, name],
  )
  const postings = await q<Posting>(
    'SELECT p.worker,p.version,p.seat,p.effective,p.recorded::float8 AS recorded,p.actor FROM galactique_postings p JOIN galactique_workers w ON w.id=p.worker WHERE $1 OR w.account=$2 ORDER BY p.version DESC',
    [hr, name],
  )
  const positions = await q<Position>(
    'SELECT * FROM galactique_positions WHERE $1 OR code IN (SELECT p.seat FROM galactique_postings p JOIN galactique_workers w ON w.id=p.worker WHERE w.account=$2)',
    [hr, name],
  )
  const moves = (
    await q<{ doc: Move }>(
      "SELECT doc FROM galactique_transfers WHERE $1 OR doc->>'account'=$2 OR (status='Pending' AND (doc->'origin'->>'manager'=$2 OR doc->'destination'->>'manager'=$2)) ORDER BY (doc->>'created')::bigint DESC",
      [hr, name],
    )
  ).map(({ doc }) => {
    if (user.role !== 'admin') {
      delete doc.items
      doc.successor = ''
    }
    return doc
  })
  const allowances = await q<Allowance>(
    'SELECT a.worker,a.year,a.days,a.holidays FROM galactique_allowances a JOIN galactique_workers w ON w.id=a.worker WHERE $1 OR w.account=$2 ORDER BY a.year DESC',
    [hr, name],
  )
  const requests = (
    await q<{ doc: Absence; manager: string }>(
      "SELECT a.doc,p.manager FROM galactique_absences a JOIN galactique_workers w ON a.worker=w.id JOIN galactique_positions p ON p.code=w.seat WHERE $1 OR w.account=$2 OR (p.manager=$2 AND a.doc->>'status'='Pending') ORDER BY (a.doc->>'created')::bigint DESC",
      [hr, name],
    )
  ).map((r) => ({ ...r.doc, reviewable: r.manager === name && r.doc.status === 'Pending' }))
  return {
    positions,
    workers,
    postings,
    moves,
    allowances,
    requests,
    today: utcToday(),
  } satisfies Workforce
}

export async function staffing(
  app: Platform,
  write: boolean,
  body: unknown,
  params: URLSearchParams,
  conversion?: string,
) {
  const { q, user } = app,
    name = user.name,
    today = utcToday()
  check(!isExternal(user), 'Internal accounts only', 403)
  if (!write) return list(app, params)
  const c = command.parse(body)
  if (c.action === 'position' || c.action === 'hire' || c.action === 'grant') {
    check(hrAccess(user), 'People operations access required', 403)
    if (c.action === 'position') {
      await active(app, c.manager)
      check(
        !(
          await q(
            "SELECT 1 FROM galactique_requisitions WHERE code=upper($1) AND status IN ('Proposed','Open','Accepted')",
            [c.code],
          )
        ).length,
        'Position reserved by a requisition',
        409,
      )
      const rows = await q(
        'INSERT INTO galactique_positions VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING code',
        [c.code, c.title, c.team, c.manager],
      )
      check(rows.length, 'Position code already exists', 409)
      return { code: c.code }
    }
    if (c.action === 'hire') {
      await active(app, c.account)
      const conversionPending = await q(
        "SELECT 1 FROM galactique_company_cases WHERE kind='conversion' AND doc->>'account'=$1 AND code<>$2 AND doc->>'worker' IS NULL AND doc->>'canceled' IS NULL",
        [c.account, conversion ?? ''],
      )
      check(!conversionPending.length, 'Complete the registered contractor conversion first', 409)
      const accepted = await q(
        "SELECT 1 FROM galactique_requisitions WHERE status='Accepted' AND code<>$2 AND doc->'applications' @> jsonb_build_array(jsonb_build_object('account',$1::text,'status','Accepted'))",
        [c.account, c.seat],
      )
      check(!accepted.length, 'Complete the accepted offer through Hiring', 409)
      const position = await vacancy(q, c.seat, conversion)
      await active(app, position.manager)
      check(
        position.manager !== c.account && name !== c.account,
        'Another person must register the worker and manage the position',
        403,
      )
      check(c.since <= today, 'Register a start date on or before today')
      const id = crypto.randomUUID()
      const created = await q(
        'INSERT INTO galactique_workers VALUES($1,$2,$3,$4,1) ON CONFLICT DO NOTHING RETURNING id',
        [id, c.account, c.seat, c.since],
      )
      check(created.length, 'Account or position already assigned', 409)
      await q('INSERT INTO galactique_postings VALUES($1,1,$2,$3,$4,$5)', [
        id,
        c.seat,
        c.since,
        name,
        Date.now(),
      ])
      return { id }
    }
    const [worker] = await q<Worker>('SELECT * FROM galactique_workers WHERE id=$1', [c.worker])
    check(worker && worker.account !== name, 'Another person must assign the allowance', 403)
    check(
      c.year >= Number(worker.since.slice(0, 4)) &&
        c.holidays.every((h) => Number(h.slice(0, 4)) === c.year),
      'Check allowance year and holidays',
    )
    const rows = await q(
      'INSERT INTO galactique_allowances VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING year',
      [c.worker, c.year, c.days, JSON.stringify([...new Set(c.holidays)].sort()), name, Date.now()],
    )
    check(rows.length, 'Allowance already granted for that year', 409)
    return { year: c.year }
  }
  if (c.action === 'request') {
    const [worker] = await q<Worker>('SELECT * FROM galactique_workers WHERE account=$1 FOR UPDATE', [
      name,
    ])
    check(worker, 'Ask People Ops to register your position')
    const year = Number(c.start.slice(0, 4))
    const [allowance] = await q<Allowance>(
      'SELECT * FROM galactique_allowances WHERE worker=$1 AND year=$2',
      [worker.id, year],
    )
    check(allowance, 'No allowance for the requested year')
    const prior = (
      await q<{ doc: Absence }>('SELECT doc FROM galactique_absences WHERE worker=$1 AND year=$2', [
        worker.id,
        year,
      ])
    ).map((r) => r.doc)
    const replay = prior.find((r) => r.id === c.id)
    if (replay) {
      check(
        replay.start === c.start && replay.end === c.end,
        'Request already used with different dates',
        409,
      )
      return { id: replay.id, status: replay.status, version: replay.version }
    }
    if (c.expected)
      check(
        worker.version === c.expected.assignment &&
          balance(allowance, prior).available === c.expected.available,
        'Balance or manager changed. Request a fresh preview.',
        409,
      )
    const days = leaveDays(c.start, c.end, allowance.holidays)
    check(c.start >= today && days > 0, 'Select upcoming weekdays in a single year')
    check(
      !prior.some(
        (r) => ['Approved', 'Pending'].includes(r.status) && r.start <= c.end && c.start <= r.end,
      ),
      'Another absence overlaps these dates',
      409,
    )
    await checkTimeOff(q, worker.id, c.start, c.end)
    check(balance(allowance, prior).available >= days, 'Not enough days available', 409)
    await active(app, (await seat(q, worker.seat)).manager)
    const request: Absence = {
      id: c.id,
      version: 1,
      worker: worker.id,
      account: name,
      start: c.start,
      end: c.end,
      days,
      status: 'Pending',
      created: Date.now(),
    }
    const inserted = await q(
      'INSERT INTO galactique_absences VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id',
      [c.id, worker.id, year, JSON.stringify(request)],
    )
    check(inserted.length, 'Request ID already used', 409)
    return audit(app, request)
  }
  if (c.action === 'acceptLeave' || c.action === 'declineLeave' || c.action === 'withdraw') {
    const [entry] = await q<{ doc: Absence; manager: string }>(
      'SELECT a.doc,p.manager FROM galactique_absences a JOIN galactique_workers w ON w.id=a.worker JOIN galactique_positions p ON p.code=w.seat WHERE a.id=$1 FOR UPDATE OF a',
      [c.id],
    )
    check(
      entry &&
        (c.action === 'withdraw'
          ? entry.doc.account === name
          : entry.manager === name && entry.doc.account !== name),
      'Leave review unavailable',
      403,
    )
    const r = entry.doc
    check(r.version === c.version, 'Request changed', 409)
    if (c.action === 'withdraw') {
      check(
        r.status === 'Pending' || (r.status === 'Approved' && today < r.start),
        'Only pending or future approved requests can be withdrawn',
        409,
      )
      r.status = 'Canceled'
      r.canceledAt = Date.now()
    } else {
      check(r.status === 'Pending', 'Request already decided', 409)
      r.status = c.action === 'acceptLeave' ? 'Approved' : 'Declined'
      r.decidedBy = name
      r.decidedAt = Date.now()
    }
    r.version++
    await q('UPDATE galactique_absences SET doc=$2 WHERE id=$1', [r.id, JSON.stringify(r)])
    return audit(app, r)
  }
  if (c.action === 'move') {
    app.admin()
    const [w] = await q<Worker>('SELECT * FROM galactique_workers WHERE id=$1 FOR UPDATE', [c.worker])
    check(w && w.version === c.version, 'Assignment changed', 409)
    check(
      c.effective >= today && c.effective > w.since,
      'Select an effective date after the current assignment and on or after today',
    )
    const origin = await seat(q, w.seat),
      destination = await vacancy(q, c.destination)
    check(
      new Set([w.account, name, origin.manager, destination.manager]).size === 4,
      'Use distinct worker, author and two managers',
      403,
    )
    for (const actor of [w.account, origin.manager, destination.manager]) await active(app, actor)
    const items = await validateHandoff(app, w, c.items, c.successor || '')
    const doc: Move = {
      id: crypto.randomUUID(),
      worker: w.id,
      account: w.account,
      author: name,
      created: Date.now(),
      origin,
      destination,
      effective: c.effective,
      items,
      count: items.length,
      successor: items.length ? c.successor! : '',
      version: 1,
      status: 'Pending',
      approvals: [],
    }
    const created = await q(
      'INSERT INTO galactique_transfers VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id',
      [doc.id, w.id, destination.code, doc.status, JSON.stringify(doc)],
    )
    check(created.length, 'A move is already pending for that worker or position', 409)
    return audit(app, doc)
  }
  const [row] = await q<{ doc: Move }>('SELECT doc FROM galactique_transfers WHERE id=$1 FOR UPDATE', [
    c.id,
  ])
  const m = row?.doc
  const managers = m && [m.origin.manager, m.destination.manager]
  check(
    m &&
      (c.action === 'approve' || c.action === 'decline'
        ? managers.includes(name)
        : user.role === 'admin'),
    'Transfer review unavailable',
    403,
  )
  check(
    m.version === c.version && m.status === 'Pending',
    'Transfer changed. Reload before deciding.',
    409,
  )
  if (c.action === 'approve' || c.action === 'decline') {
    check(!m.approvals.some((a) => a.actor === name), 'Manager has already decided', 409)
    if (c.action === 'approve') m.approvals.push({ actor: name, at: Date.now() })
    else m.status = 'Declined'
  } else if (c.action === 'cancel') m.status = 'Canceled'
  else {
    check(
      c.action === 'apply' && managers.every((manager) => m.approvals.some((a) => a.actor === manager)),
      'Both manager approvals are required',
      409,
    )
    check(name !== m.account, 'Another administrator must apply this transfer', 403)
    check(m.effective <= today, 'Effective date has not arrived', 409)
    const [worker] = await q<Worker>('SELECT * FROM galactique_workers WHERE id=$1 FOR UPDATE', [
      m.worker,
    ])
    check(worker.seat === m.origin.code, 'Assignment changed', 409)
    for (const actor of [worker.account, ...managers]) await active(app, actor)
    check((await active(app, m.author)).role === 'admin', 'Transfer author no longer authorized', 403)
    const items = await validateHandoff(app, worker, m.items!, m.successor)
    for (const item of items) {
      const changed = await app.mutate(item.id, { version: item.version, patch: { owner: m.successor } })
      check(
        changed.owner === m.successor,
        'An automation overrode the approved owner. Review the assignment rules.',
        409,
      )
    }
    check(!(await work(q, worker.account)).length, 'Open work changed during handoff', 409)
    await q('UPDATE galactique_workers SET seat=$2,since=$3,version=version+1 WHERE id=$1', [
      worker.id,
      m.destination.code,
      m.effective,
    ])
    await q('INSERT INTO galactique_postings VALUES($1,$2,$3,$4,$5,$6)', [
      worker.id,
      worker.version + 1,
      m.destination.code,
      m.effective,
      name,
      Date.now(),
    ])
    m.status = 'Applied'
  }
  if (m.status !== 'Pending') {
    m.decidedAt = Date.now()
    m.decidedBy = name
  }
  m.version++
  await q('UPDATE galactique_transfers SET doc=$2,status=$3 WHERE id=$1', [
    m.id,
    JSON.stringify(m),
    m.status,
  ])
  return audit(app, m)
}
