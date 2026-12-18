import { z } from 'zod'
import { groups } from '../shared/model.ts'
import { hrAccess, utcToday } from '../shared/staffing.ts'
import { isExternal } from '../shared/participation.ts'
import type { Hiring, Requisition, Vacancy } from '../shared/hiring.ts'
import { staffing } from './staffing.ts'
import { check } from './platform.ts'
import type { Platform } from './platform.ts'

const text = z.string().trim().min(1).max(120)
const description = z.string().trim().min(1).max(2000)
const dollars = z.string().regex(/^[1-9]\d{0,9}$/)
const base = z.strictObject({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_.-]{1,48}$/),
})
const change = base.extend({ version: z.int().positive() })
const candidate = change.extend({ account: text })
const command = z.discriminatedUnion('action', [
  base.extend({
    action: z.literal('propose'),
    title: text,
    manager: text,
    team: z.enum(groups),
    description,
    budget: dollars,
    planned: z.iso.date(),
  }),
  change.extend({ action: z.enum(['approve', 'reject', 'cancel', 'start']) }),
  base.extend({ action: z.literal('apply'), statement: description }),
  base.extend({ action: z.enum(['accept', 'withdraw']), revision: z.int().positive() }),
  candidate.extend({ action: z.enum(['screen', 'decline']) }),
  candidate.extend({ action: z.literal('interview'), date: z.iso.date() }),
  candidate.extend({ action: z.literal('offer'), start: z.iso.date(), salary: dollars }),
])
async function active(app: Platform, name: string) {
  const p = await app.member(name)
  check(p && !isExternal(p), 'Select an active internal account', 409)
}
const registered = async (app: Platform, account: string) =>
  !!(await app.q('SELECT 1 FROM galactique_workers WHERE account=$1', [account])).length
async function audit(app: Platform, doc: Requisition) {
  const value = JSON.stringify(doc)
  await app.q('INSERT INTO galactique_hiring_history VALUES($1,$2,$3,$4,$5)', [
    doc.code,
    doc.version,
    app.user.name,
    Date.now(),
    value,
  ])
  return {
    code: doc.code,
    status: doc.status,
    ...(doc.journey && hrAccess(app.user) ? { journey: doc.journey, worker: doc.worker } : {}),
  }
}
async function list(app: Platform): Promise<Hiring> {
  const { q, user } = app,
    name = user.name,
    hr = hrAccess(user)
  const isWorker = await registered(app, name)
  const rows = await q<{ doc: Requisition }>(
    "SELECT doc FROM galactique_requisitions WHERE $1 OR manager=$2 OR status='Open' OR doc->'applications' @> jsonb_build_array(jsonb_build_object('account',$2::text)) ORDER BY (doc->>'created')::bigint DESC",
    [hr, name],
  )
  const roles = rows.map(({ doc: r }): Vacancy => {
    const { code, title, team, manager, description, status, planned, created } = r
    const manage = hr || manager === name
    const mine = r.applications.filter((a) => a.account === name)
    return {
      code,
      title,
      team,
      manager,
      description,
      status,
      planned,
      created,
      manage,
      applications: manage ? r.applications : mine,
      canApply: status === 'Open' && !manage && !mine.length && !isWorker,
      ...(manage
        ? { budget: r.budget, version: r.version, author: r.author, decisionAt: r.decisionAt }
        : {}),
      ...(hr ? { journey: r.journey } : {}),
    }
  })
  return { today: utcToday(), roles, registered: isWorker }
}

export async function hiring(app: Platform, write: boolean, body: unknown, _params: URLSearchParams) {
  const { q, user } = app,
    name = user.name,
    hr = hrAccess(user),
    today = utcToday()
  check(!isExternal(user), 'Internal accounts only', 403)
  if (!write) return list(app)
  const c = command.parse(body)
  if (c.action === 'propose') {
    check(hr, 'People operations access required', 403)
    check(c.manager !== name, 'Choose an independent hiring manager', 403)
    await active(app, c.manager)
    check(
      !(await q('SELECT 1 FROM galactique_positions WHERE upper(code)=$1', [c.code])).length,
      'Position already exists',
      409,
    )
    const { action: _action, ...fields } = c
    const doc: Requisition = {
      ...fields,
      author: name,
      created: Date.now(),
      version: 1,
      status: 'Proposed',
      applications: [],
    }
    const saved = await q(
      "INSERT INTO galactique_requisitions VALUES($1,$2,'Proposed',$3) ON CONFLICT DO NOTHING RETURNING code",
      [c.code, c.manager, JSON.stringify(doc)],
    )
    check(saved.length, 'Requisition code already used', 409)
    return audit(app, doc)
  }
  const [row] = await q<{ doc: Requisition }>(
    'SELECT doc FROM galactique_requisitions WHERE code=$1 FOR UPDATE',
    [c.code],
  )
  const r = row?.doc
  check(r, 'Requisition unavailable', 404)
  const manager = r.manager === name
  const own = r.applications.find((a) => a.account === name)
  if (c.action === 'apply') {
    check(!manager && !hr && r.status === 'Open', 'This posting is unavailable', 403)
    check(!own, 'Already applied for this position', 409)
    check(!(await registered(app, name)), 'Use a transfer for an existing worker')
    check(r.applications.length < 500, 'Requisition has reached its application limit')
    r.applications.push({
      account: name,
      statement: c.statement,
      submitted: Date.now(),
      revision: 1,
      status: 'Applied',
      offers: [],
    })
  } else if (c.action === 'accept' || c.action === 'withdraw') {
    check(own, 'Application unavailable', 403)
    check(
      own.revision === c.revision && r.status === 'Open',
      'Application or offer changed. Refresh before deciding.',
      409,
    )
    if (c.action === 'accept') {
      check(own.status === 'Offered' && own.offers.at(-1)!.start >= today, 'Choose a current offer', 409)
      check(!(await registered(app, name)), 'Already employed', 409)
      check(
        !(
          await q(
            "SELECT 1 FROM galactique_company_cases WHERE kind='conversion' AND doc->>'account'=$1 AND doc->>'worker' IS NULL AND doc->>'canceled' IS NULL",
            [name],
          )
        ).length,
        'An active contractor conversion must be completed separately',
        409,
      )
      const other = await q(
        "SELECT 1 FROM galactique_requisitions WHERE status='Accepted' AND doc->'applications' @> jsonb_build_array(jsonb_build_object('account',$1::text,'status','Accepted'))",
        [name],
      )
      check(!other.length, 'Another offer was already accepted', 409)
      own.status = 'Accepted'
      own.acceptedAt = Date.now()
      r.status = 'Accepted'
    } else {
      check(
        ['Applied', 'Screened', 'Interview', 'Offered'].includes(own.status),
        'Application already closed',
        409,
      )
      own.status = 'Withdrawn'
    }
    own.revision++
  } else {
    check(hr || manager, 'Hiring access required', 403)
    if (c.action === 'start' && hr && r.status === 'Filled')
      return { code: r.code, status: r.status, worker: r.worker, journey: r.journey }
    check(
      'version' in c && c.version === r.version,
      'Requisition changed. Refresh before deciding.',
      409,
    )
    if (c.action === 'approve' || c.action === 'reject') {
      check(manager && r.author !== name, 'Only the independent hiring manager can decide', 403)
      check(r.status === 'Proposed', 'Requisition already decided', 409)
      r.status = c.action === 'approve' ? 'Open' : 'Rejected'
      r.decisionAt = Date.now()
    } else if (c.action === 'cancel') {
      check(hr, 'People operations access required', 403)
      check(['Proposed', 'Open'].includes(r.status), 'Cannot cancel an accepted or filled position', 409)
      r.status = 'Canceled'
      for (const a of r.applications)
        if (!['Withdrawn', 'Declined'].includes(a.status)) {
          a.status = 'Closed'
          a.revision++
        }
    } else if (c.action === 'start') {
      check(hr, 'People operations access required', 403)
      const hire = r.applications.find((a) => a.status === 'Accepted'),
        offer = hire?.offers.at(-1)
      check(r.status === 'Accepted' && hire && offer, 'A current accepted offer is required', 409)
      check(offer.start <= today, 'The start date has not arrived', 409)
      check(hire.account !== name, 'Another person must complete this hire', 403)
      await active(app, hire.account)
      await active(app, r.manager)
      const seat = await q(
        'INSERT INTO galactique_positions VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING code',
        [r.code, r.title, r.team, r.manager],
      )
      check(seat.length, 'Position already assigned', 409)
      const worker = await staffing(
        app,
        true,
        { action: 'hire', account: hire.account, since: offer.start, seat: r.code },
        new URLSearchParams(),
      )
      check('id' in worker && typeof worker.id === 'string', 'Unable to create assignment')
      const journey = await app.create('journey', {
        title: 'Onboard ' + hire.account,
        fields: { Employee: hire.account, Event: 'Onboarding', Start: offer.start, Manager: r.manager },
      })
      r.worker = worker.id
      r.journey = journey.id
      r.status = 'Filled'
      for (const a of r.applications) {
        if (['Withdrawn', 'Declined'].includes(a.status)) continue
        a.status = a === hire ? 'Hired' : 'Closed'
        a.revision++
      }
    } else {
      check('account' in c && r.status === 'Open', 'Select an open position', 409)
      const a = r.applications.find((a) => a.account === c.account)
      check(a && a.account !== name, 'Select another applicant', 403)
      if (c.action === 'screen') {
        check(a.status === 'Applied', 'Choose a new application')
        a.status = 'Screened'
      } else if (c.action === 'interview') {
        check(
          ['Screened', 'Interview'].includes(a.status) && c.date >= today,
          'Schedule a screened applicant for today or later',
        )
        a.status = 'Interview'
        a.interview = c.date
      } else if (c.action === 'offer') {
        check(hr, 'People operations must issue offers', 403)
        check(
          ['Interview', 'Offered'].includes(a.status) && a.interview! <= today && c.start >= today,
          'Complete the interview before offering a current start date',
        )
        check(BigInt(c.salary) <= BigInt(r.budget), 'Offer exceeds the approved annual ceiling')
        check(
          !r.applications.some((o) => o !== a && o.status === 'Offered'),
          'Another offer remains outstanding',
          409,
        )
        await active(app, a.account)
        check(!(await registered(app, a.account)), 'Candidate already has an assignment', 409)
        a.offers.push({
          revision: a.offers.length + 1,
          salary: c.salary,
          start: c.start,
          author: name,
          at: Date.now(),
        })
        a.status = 'Offered'
      } else {
        check(
          c.action === 'decline' && ['Applied', 'Screened', 'Interview', 'Offered'].includes(a.status),
          'Application already closed',
          409,
        )
        a.status = 'Declined'
      }
      a.revision++
    }
  }
  r.version++
  await q('UPDATE galactique_requisitions SET status=$2,doc=$3 WHERE code=$1', [
    r.code,
    r.status,
    JSON.stringify(r),
  ])
  return audit(app, r)
}
