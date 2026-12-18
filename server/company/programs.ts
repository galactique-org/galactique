import {
  act,
  admin,
  check,
  define,
  f,
  independent,
  integer,
  panel,
  person,
  qty,
  ref,
  requireRecord,
  row,
  select,
  usd,
} from './core.ts'
import { salesAccess, cents } from '../../shared/revenue.ts'
import { grants } from './grants.ts'
const section = 'Programs'
type Lead = { id: string; held: boolean; touches: { name: string; response: string }[] }
type Program = { owner: string; title: string; interval: number; leads: Lead[] }
const marketing = define<Program>({
  key: 'campaigns',
  title: 'Campaign influence',
  section: 'Sales',
  description:
    'Run a holdout and branch on responses. Converted leads stop automatically. Split each live opportunity equally across distinct touches. No messages are sent.',
  canStart: (app) => salesAccess(app.user),
  fields: () => [f('title', 'Program'), integer('interval', 'Hold out every Nth lead', '5')],
  create({ actor }, v) {
    const interval = qty(v.interval)
    check(interval >= 2, 'Use an interval of at least two')
    return { owner: actor, title: v.title, interval, leads: [] }
  },
  members: (s) => [s.owner],
  async render({ actor, app, reserve }, s) {
    if (actor !== s.owner || !salesAccess(app.user)) return
    const totals = new Map<string, bigint>(),
      rows = [],
      active: string[] = []
    let influenced = 0n,
      control = 0n
    for (const l of s.leads) {
      const current = await requireRecord(app, l.id, 'lead')
      const [conversion] = await app.q<{ deal?: string }>(
        "SELECT result->>'deal' AS deal FROM galactique_conversions WHERE lead=$1",
        [l.id],
      )
      const stopped = !!conversion || current.state === 'Closed'
      const last = l.touches.at(-1)?.response
      const status = stopped
        ? 'Stopped'
        : l.held
          ? 'Holdout'
          : last === 'Opt out'
            ? 'Opted out'
            : last === 'Interested'
              ? 'Sales follow-up'
              : last
                ? 'Nurture'
                : 'Ready'
      if (!stopped && !l.held && last !== 'Opt out') active.push(l.id)
      const trail = l.touches.map((t) => t.name + ' · ' + t.response)
      if (conversion?.deal) {
        const deal = await requireRecord(app, conversion.deal, 'opportunity')
        const n = deal.state === 'Lost' ? 0n : cents(deal.fields.Amount)
        trail.push(deal.id + ' · ' + usd(n) + ' · ' + deal.state)
        if (l.touches.length) {
          const names = Array.from(new Set(l.touches.map((t) => t.name))),
            count = BigInt(names.length)
          names.forEach((name, i) =>
            totals.set(name, (totals.get(name) ?? 0n) + n / count + (BigInt(i) < n % count ? 1n : 0n)),
          )
          influenced += n
        } else if (l.held) control += n
      }
      rows.push(row(l.id, trail.join('\n') || current.title, status))
    }
    return panel(
      s.title,
      'Tracking',
      {
        Leads: s.leads.length,
        Holdouts: s.leads.filter((l) => l.held).length,
        Influenced: usd(influenced),
        'Holdout pipeline': usd(control),
      },
      [...Array.from(totals, ([name, n]) => row(name, 'Attributed pipeline', usd(n))), ...rows],
      [
        act('enroll', 'Enroll lead', [ref('lead', 'Lead ID')], async (v) => {
          const lead = await requireRecord(app, v.lead, 'lead')
          check(lead.state !== 'Closed', 'Lead is closed')
          await reserve('campaign program', lead.id)
          s.leads.push({ id: lead.id, held: (s.leads.length + 1) % s.interval === 0, touches: [] })
        }),
        active.length > 0 &&
          act(
            'touch',
            'Log response',
            [
              select('lead', 'Active lead', active),
              ref('name', 'Campaign code'),
              select('response', 'Response', ['No response', 'Interested', 'Opt out']),
            ],
            (v) => {
              s.leads.find((l) => l.id === v.lead)!.touches.push({ name: v.name, response: v.response })
            },
          ),
      ],
    )
  },
})
type Material = { part: string; per: number }
type Lot = { part: string; id: string; initial: number; left: number; blocked?: string }
type Output = { lot: string; good: number; scrap: number; inputs: { id: string; units: number }[] }
type Order = {
  owner: string
  operator: string
  title: string
  target: number
  parts: Material[]
  stock: Lot[]
  runs: Output[]
}
const production = define<Order>({
  key: 'production',
  section,
  title: 'Manufacturing orders',
  description:
    'Plan components per unit. Receive lots, record output and scrap, and trace affected batches when a source lot is quarantined.',
  canStart: admin,
  fields: () => [
    f('title', 'Finished product'),
    person('operator', 'Production lead'),
    integer('target', 'Planned good units'),
  ],
  create({ actor }, v) {
    return {
      owner: actor,
      operator: v.operator,
      title: v.title,
      target: qty(v.target),
      parts: [],
      stock: [],
      runs: [],
    }
  },
  members: (s) => [s.owner, s.operator],
  render({ actor, app, reserve }, s) {
    const owner = admin(app) && actor === s.owner
    if (!owner && actor !== s.operator) return
    const produced = s.runs.reduce((n, r) => n + r.good, 0),
      left = s.target - produced
    const plan = s.parts.map((p) => {
      const onHand = s.stock
        .filter((l) => l.part === p.part && !l.blocked)
        .reduce((n, l) => n + l.left, 0)
      const need = left * p.per
      return { ...p, need, onHand, short: Math.max(0, need - onHand) }
    })
    const affected = (r: Output) => r.inputs.some((i) => s.stock.some((l) => l.id === i.id && l.blocked))
    const available = s.stock.filter((l) => !l.blocked).map((l) => l.id)
    const recalled = s.runs.filter(affected).reduce((n, r) => n + r.good, 0)
    return panel(
      s.title,
      recalled
        ? 'Recall'
        : !left
          ? 'Complete'
          : !plan.length
            ? 'Planning'
            : plan.some((p) => p.short)
              ? 'Shortage'
              : 'Ready',
      {
        Target: s.target,
        Produced: produced,
        Scrap: s.runs.reduce((n, r) => n + r.scrap, 0),
        Quarantined: recalled,
        'Available output': produced - recalled,
      },
      [
        ...plan.map((p) =>
          row(
            p.part,
            p.per + ' per unit · need ' + p.need + ' · on hand ' + p.onHand,
            'Short ' + p.short,
          ),
        ),
        ...s.stock.map((l) =>
          row(
            l.id,
            l.part +
              ' · ' +
              l.left +
              ' of ' +
              l.initial +
              ' left' +
              (l.blocked ? ' · ' + l.blocked : ''),
            l.blocked ? 'Blocked' : 'Received',
          ),
        ),
        ...s.runs.map((r) =>
          row(
            r.lot + ' · ' + r.good + ' good · ' + r.scrap + ' scrap',
            r.inputs.map((i) => i.id + ' × ' + i.units).join(', '),
            affected(r) ? 'Recall' : 'Produced',
          ),
        ),
      ],
      [
        owner &&
          !s.runs.length &&
          act(
            'part',
            'Add component',
            [ref('part', 'Component code'), integer('per', 'Units per finished product')],
            (v) => {
              check(!s.parts.some((p) => p.part === v.part), 'Duplicate component')
              s.parts.push({ part: v.part, per: qty(v.per) })
            },
          ),
        left > 0 &&
          plan.length > 0 &&
          act(
            'receive',
            'Receive material',
            [
              select(
                'part',
                'Component',
                plan.map((p) => p.part),
              ),
              ref('lot', 'Source lot'),
              integer('count', 'Quantity'),
            ],
            async (v) => {
              await reserve('material lot', v.lot)
              const n = qty(v.count)
              s.stock.push({ id: v.lot, part: v.part, initial: n, left: n })
            },
          ),
        left > 0 &&
          plan.length > 0 &&
          act(
            'run',
            'Record output',
            [
              ref('lot', 'Output lot'),
              integer('good', 'Good units'),
              integer('scrap', 'Scrapped units', '0'),
            ],
            async (v) => {
              const good = Number(v.good),
                scrap = Number(v.scrap)
              check(good + scrap > 0 && good <= left, 'Check output against remaining target')
              await reserve('material lot', v.lot)
              const inputs: Output['inputs'] = []
              for (const p of plan) {
                let need = (good + scrap) * p.per
                check(need <= p.onHand, 'Shortage of ' + p.part)
                for (const l of s.stock) {
                  if (!need || l.part !== p.part || l.blocked || !l.left) continue
                  const units = Math.min(need, l.left)
                  need -= units
                  l.left -= units
                  inputs.push({ id: l.id, units })
                }
              }
              s.runs.push({ lot: v.lot, good, scrap, inputs })
            },
          ),
        available.length > 0 &&
          act(
            'block',
            'Quarantine source lot',
            [select('lot', 'Source lot', available), f('reason', 'Reason')],
            (v) => {
              s.stock.find((l) => l.id === v.lot)!.blocked = v.reason
            },
          ),
      ],
    )
  },
})
type Application = {
  account: string
  status: string
  reference?: string
  reason?: string
  rank?: number
}
type Course = {
  owner: string
  title: string
  places: number
  requirement: string
  applications: Application[]
  counter: number
}
const admissions = define<Course>({
  key: 'admissions',
  section,
  title: 'Admissions and offers',
  description:
    'Publish an internal program, review materials and release places in review order. Applicants see their own decisions.',
  canStart: admin,
  all: () => true,
  fields: () => [
    f('title', 'Program and term'),
    integer('places', 'Places'),
    f('requirement', 'Required material'),
  ],
  create({ actor }, v) {
    return {
      owner: actor,
      title: v.title,
      places: qty(v.places),
      requirement: v.requirement,
      applications: [],
      counter: 0,
    }
  },
  members: (s) => [s.owner],
  render({ actor, app }, s) {
    const owner = s.owner === actor && admin(app)
    const mine = s.applications.find((a) => a.account === actor)
    const count = (status: string) => s.applications.filter((a) => a.status === status).length
    const places = () => s.places - count('Accepted') - count('Offered')
    function promote() {
      const eligible = s.applications
        .filter((a) => a.status === 'Waitlisted')
        .sort((a, b) => a.rank! - b.rank!)
      while (places() > 0 && eligible.length) eligible.shift()!.status = 'Offered'
    }
    const review = s.applications.filter((a) => a.status === 'Submitted')
    return panel(
      s.title,
      owner ? 'Published' : mine?.status || 'Open',
      {
        Places: s.places,
        Accepted: count('Accepted'),
        Offered: count('Offered'),
        Waitlisted: count('Waitlisted'),
        Required: s.requirement,
      },
      (owner ? s.applications : mine ? [mine] : []).map((a) =>
        row(
          a.account,
          [a.reference || 'Material missing', a.reason].filter(Boolean).join(' · '),
          a.status,
        ),
      ),
      [
        actor !== s.owner &&
          !mine &&
          act('apply', 'Start application', [], () => {
            s.applications.push({ account: actor, status: 'Incomplete' })
          }),
        mine?.status === 'Incomplete' &&
          act('material', 'Submit material', [ref('reference', 'Material reference')], (v) => {
            mine.reference = v.reference
            mine.status = 'Submitted'
          }),
        owner &&
          review.length > 0 &&
          act(
            'review',
            'Review application',
            [
              select(
                'account',
                'Applicant',
                review.map((a) => a.account),
              ),
              select('result', 'Decision', ['Eligible', 'Incomplete', 'Declined']),
              f('reason', 'Reason shared with applicant'),
            ],
            (v) => {
              const a = review.find((a) => a.account === v.account)!
              a.reason = v.reason
              a.status = v.result
              if (v.result === 'Eligible') {
                a.rank = ++s.counter
                a.status = 'Waitlisted'
                promote()
              }
            },
          ),
        mine?.status === 'Offered' &&
          act(
            'reply',
            'Reply to offer',
            [select('result', 'Response', ['Accepted', 'Deferred', 'Declined'])],
            (v) => {
              mine.status = v.result
              promote()
            },
          ),
      ],
    )
  },
})
type Handoff = {
  owner: string
  subject: string
  scope: string
  next?: string
  active?: string
  receipt?: string
  events: { date: string; actor: string; event: string; reference: string }[]
  status: string
}
const handoff = define<Handoff>({
  key: 'handoff',
  section,
  title: 'Administrative handoffs',
  description:
    'A participant authorizes each assignment and may revoke access. Use fictional scheduling references only. Keep clinical information out of this workspace.',
  canStart: admin,
  fields: () => [
    person('subject', 'Participant'),
    person('next', 'Proposed coordinator'),
    select('scope', 'Administrative follow-up', [
      'Schedule appointment',
      'Confirm transport',
      'Return call',
    ]),
  ],
  create({ actor }, v) {
    independent(actor, v.subject)
    independent(actor, v.next)
    independent(v.subject, v.next)
    return {
      owner: actor,
      subject: v.subject,
      next: v.next,
      scope: v.scope,
      status: 'Awaiting consent',
      events: [],
    }
  },
  members: (s) => [s.owner, s.subject, s.active || ''],
  render({ actor, app, today }, s) {
    const owner = actor === s.owner && admin(app),
      self = s.subject === actor,
      current = actor === s.active
    if (!owner && !self && !current) return
    function log(event: string, reference: string) {
      s.events.push({ date: today, actor, event, reference })
    }
    return panel(
      s.scope,
      s.status,
      {
        Participant: s.subject,
        Coordinator: s.active || 'Unassigned',
        ...(!current ? { Proposed: s.next || 'None' } : {}),
        Receipt: s.receipt || 'Pending',
      },
      current ? [] : s.events.map((e) => row(e.event, e.actor + ' · ' + e.reference, e.date)),
      [
        self &&
          !!s.next &&
          act('consent', 'Authorize assignment', [ref('proof', 'Consent reference')], async (v) => {
            check(await app.member(s.next!), 'Choose an active coordinator')
            s.active = s.next
            delete s.next
            delete s.receipt
            s.status = 'Awaiting receipt'
            log('Authorized ' + s.active, v.proof)
          }),
        current &&
          !s.receipt &&
          act('receive', 'Confirm receipt', [ref('proof', 'Receipt reference')], (v) => {
            s.receipt = v.proof
            s.status = 'Received'
            log('Received', v.proof)
          }),
        (owner || current) &&
          !!s.receipt &&
          !s.next &&
          act('transfer', 'Propose transfer', [person('next', 'Next coordinator')], (v) => {
            for (const other of [s.owner, s.subject, s.active!]) independent(other, v.next)
            s.next = v.next
            s.status = 'Awaiting consent'
            log('Proposed', v.next)
          }),
        self &&
          !!(s.active || s.next) &&
          act('revoke', 'Revoke authorization', [ref('proof', 'Revocation reference')], (v) => {
            delete s.active
            delete s.next
            delete s.receipt
            s.status = 'Revoked'
            log('Revoked', v.proof)
          }),
      ],
    )
  },
})
export const programs = [marketing, production, grants, admissions, handoff]
