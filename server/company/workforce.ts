import { hrAccess } from '../../shared/staffing.ts'
import { controllerAccess } from '../../shared/ledger.ts'
import { staffing, vacancy } from '../staffing.ts'
import type { Platform } from '../platform.ts'
import {
  act,
  admin,
  check,
  date,
  dayDiff,
  define,
  f,
  independent,
  money,
  optional,
  panel,
  person,
  positive,
  prorate,
  ref,
  row,
  select,
  usd,
  worker,
  cents,
} from './core.ts'
const hr = (app: Platform) => hrAccess(app.user)
const section = 'People'
const reason = f('reason', 'Decision reason')
type Conversion = {
  account: string
  vendor: string
  contract: string
  seat: string
  day: string
  author: string
  manager: string
  canceled?: string
  approved?: string
  proof?: string
  worker?: string
}
const conversion = define<Conversion>({
  key: 'conversion',
  title: 'Contractor conversion',
  section,
  description:
    'Record an engagement, collect the manager decision and end vendor access before starting employment on the same identity.',
  canStart: hr,
  all: hr,
  fields: () => [
    person('account', 'Contractor account'),
    f('vendor', 'Vendor'),
    ref('contract', 'Engagement reference'),
    ref('seat', 'Vacant position code'),
    date('day', 'First employment day'),
  ],
  async create({ app, actor, reserve }, v) {
    const seat = await vacancy(app.q, v.seat)
    independent(actor, seat.manager)
    independent(actor, v.account)
    independent(seat.manager, v.account)
    check(
      !(await app.q('SELECT 1 FROM galactique_workers WHERE account=$1', [v.account])).length,
      'Account is already employed',
      409,
    )
    check(
      !(
        await app.q(
          "SELECT 1 FROM galactique_requisitions WHERE status='Accepted' AND doc->'applications' @> jsonb_build_array(jsonb_build_object('account',$1::text,'status','Accepted'))",
          [v.account],
        )
      ).length,
      'An accepted offer must be completed through Hiring',
      409,
    )
    await reserve('contractor engagement', v.contract)
    check(
      !(
        await app.q(
          "SELECT code FROM galactique_company_cases WHERE kind='conversion' AND doc->>'account'=$1 AND doc->>'canceled' IS NULL",
          [v.account],
        )
      ).length,
      'An engagement is already active for this account',
      409,
    )
    return {
      account: v.account,
      vendor: v.vendor,
      contract: v.contract,
      seat: v.seat,
      day: v.day,
      author: actor,
      manager: seat.manager,
    }
  },
  members: (s) => [s.account, s.manager],
  render({ app, actor, today, code, reserve }, s) {
    if (!hr(app) && ![s.manager, s.account].includes(actor)) return
    if (s.canceled)
      return panel(s.account, 'Canceled', { Position: s.seat }, [row('Canceled', s.canceled)], [])
    return panel(
      s.account,
      s.worker ? 'Employed' : s.proof ? 'Access ended' : s.approved ? 'Approved' : 'Manager review',
      {
        Position: s.seat,
        Manager: s.manager,
        'Employment begins': s.day,
        'Engagement through': new Date(Date.parse(s.day) - 86400000).toISOString().slice(0, 10),
      },
      [
        row(s.vendor, s.contract, s.proof ? 'Ended' : 'Active'),
        ...(s.worker ? [row('Worker', s.worker)] : []),
      ],
      [
        !s.proof &&
          (hr(app) || s.manager === actor) &&
          actor !== s.account &&
          act('cancel', 'Cancel conversion', [reason], (v) => {
            s.canceled = v.reason
          }),
        !s.approved &&
          s.manager === actor &&
          act('approve', 'Approve conversion', [], () => {
            s.approved = actor
          }),
        !!s.approved &&
          !s.proof &&
          admin(app) &&
          today >= s.day &&
          actor !== s.account &&
          act('end', 'Confirm vendor access ended', [ref('proof', 'Revocation receipt')], async (v) => {
            const p = await app.member(s.account)
            check(
              p?.role === 'employee' && !p.duties?.length && !p.models?.length && !p.delegations?.length,
              'Remove prior duties and delegations in the directory first',
              409,
            )
            await reserve('access receipt', v.proof)
            s.proof = v.proof
          }),
        !!s.proof &&
          !s.worker &&
          hr(app) &&
          actor !== s.account &&
          act('hire', 'Start employment', [], async () => {
            const p = await app.member(s.account)
            check(
              p?.role === 'employee' && !p.duties?.length && !p.models?.length && !p.delegations?.length,
              'Directory access changed',
              409,
            )
            const hired = await staffing(
              app,
              true,
              { action: 'hire', seat: s.seat, since: s.day, account: s.account },
              new URLSearchParams(),
              code,
            )
            check('id' in hired && typeof hired.id === 'string', 'Assignment failed')
            s.worker = hired.id
            await app.create('journey', {
              title: 'Convert ' + s.account,
              fields: { Employee: s.account, Manager: s.manager, Event: 'Onboarding', Start: s.day },
            })
          }),
      ],
    )
  },
})

type Election = {
  event: string
  date: string
  dependent: string
  amount: string
  ack?: string
  reversal?: string
  denied?: string
}
type Plan = {
  account: string
  since: string
  plan: string
  single: string
  family: string
  history: Election[]
}
export const currentElection = (p: Plan) => p.history.findLast((e) => e.ack && !e.reversal)
const benefits = define<Plan>({
  key: 'benefits',
  title: 'Benefit elections',
  section,
  description:
    'Track a life event, dependent changes, carrier responses and reversible monthly deduction inputs.',
  canStart: hr,
  all: hr,
  fields: () => [
    person('account', 'Worker'),
    f('plan', 'Plan name'),
    date('since', 'Eligible starting'),
    money('single', 'Individual monthly deduction · USD'),
    money('family', 'Family monthly deduction · USD'),
  ],
  async create({ app, reserve }, v) {
    const w = await worker(app, v.account)
    check(
      w.since <= v.since && cents(v.single) <= cents(v.family),
      'Check start date and deduction amounts',
    )
    await reserve('worker benefit plan', JSON.stringify([w.id, v.plan.toLowerCase()]))
    return {
      account: w.account,
      since: v.since,
      plan: v.plan,
      single: v.single,
      family: v.family,
      history: [],
    }
  },
  members: (s) => [s.account],
  render({ app, actor, today, reserve }, s) {
    const mine = s.account === actor,
      review = hr(app) && !mine
    if (!mine && !review) return
    const last = s.history.at(-1),
      pending = last && !last.ack && !last.denied
    const current = currentElection(s)
    return panel(
      s.plan + ' · ' + s.account,
      pending ? 'Awaiting carrier' : current ? 'Confirmed' : 'Eligible from ' + s.since,
      {
        'Monthly input': usd(current?.amount ?? '0'),
        Individual: usd(cents(s.single)),
        Family: usd(cents(s.family)),
        Dependent: current?.dependent || 'None',
      },
      s.history.map((e) =>
        row(
          e.event + ' · ' + e.date,
          [e.dependent, usd(e.amount), e.ack, e.denied, e.reversal].filter(Boolean).join(' · '),
          e.reversal ? 'Reversed' : e.denied ? 'Declined' : e.ack ? 'Accepted' : 'Pending',
        ),
      ),
      [
        mine &&
          !pending &&
          act(
            'elect',
            'Submit election',
            [
              select(
                'event',
                'Eligibility event',
                current
                  ? ['Marriage', 'New dependent', 'Loss of coverage', 'Annual enrollment']
                  : ['Newly eligible', 'Annual enrollment'],
              ),
              date('date', 'Event date', today),
              select('level', 'Coverage', ['Individual', 'Family', 'Waive']),
              optional(f('dependent', 'Dependent reference for family coverage')),
            ],
            async (v) => {
              const w = await worker(app, actor)
              check(
                v.date >= s.since &&
                  v.date >= w.since &&
                  v.date <= today &&
                  dayDiff(v.date, today) <= 30 &&
                  (!current || current.date <= v.date),
                'Choose an eligible event in the last 30 days, in date order',
              )
              check(
                (v.level === 'Family') === !!v.dependent,
                'Include a dependent reference only for family coverage',
              )
              s.history.push({
                event: v.event + ' · ' + v.level,
                date: v.date,
                dependent: v.dependent,
                amount: String(
                  cents(v.level === 'Waive' ? '0' : v.level === 'Family' ? s.family : s.single),
                ),
              })
            },
          ),
        review &&
          pending &&
          act(
            'ack',
            'Record carrier response',
            [
              select('decision', 'Response', ['Accepted', 'Declined']),
              ref('proof', 'Response reference'),
            ],
            async (v) => {
              await reserve('carrier response', v.proof)
              if (v.decision === 'Accepted') last.ack = v.proof
              else last.denied = v.proof
            },
          ),
        review &&
          !!current &&
          !pending &&
          act(
            'reverse',
            'Reverse last confirmed election',
            [ref('proof', 'Carrier reversal reference')],
            async (v) => {
              await reserve('carrier response', v.proof)
              current.reversal = v.proof
            },
          ),
      ],
    )
  },
})

type Award = {
  account: string
  merit: string
  bonus: string
  days: number
  total: string
  exception: boolean
}
type Cycle = {
  title: string
  start: string
  end: string
  budget: string
  limit: string
  author: string
  reviewer: string
  lines: Award[]
  decision?: string
  exception?: string
  status: string
}
const awards = define<Cycle>({
  key: 'awards',
  title: 'Merit and bonuses',
  section,
  description:
    'Prorate merit by active days, check the total budget and publish individual USD statements after independent approval.',
  canStart: hr,
  all: hr,
  fields: () => [
    f('title', 'Cycle'),
    date('start', 'First day'),
    date('end', 'Last day'),
    money('budget', 'Total budget · USD'),
    money('limit', 'Per-person review threshold · USD'),
    person('reviewer', 'Finance reviewer'),
  ],
  async create({ actor, app }, v) {
    independent(actor, v.reviewer)
    check(controllerAccess((await app.member(v.reviewer))!), 'Choose a finance controller')
    check(v.end >= v.start && dayDiff(v.start, v.end) < 366, 'Choose up to one year')
    return {
      title: v.title,
      start: v.start,
      end: v.end,
      budget: String(positive(v.budget)),
      limit: String(positive(v.limit)),
      author: actor,
      reviewer: v.reviewer,
      lines: [],
      status: 'Draft',
    }
  },
  members: (s) => [s.reviewer, ...(s.status === 'Published' ? s.lines.map((l) => l.account) : [])],
  render({ app, actor }, s) {
    const manage = hr(app) && actor === s.author,
      review = actor === s.reviewer && controllerAccess(app.user)
    const own = s.lines.filter((l) => l.account === actor)
    if (!manage && !review && (!own.length || s.status !== 'Published')) return
    const total = s.lines.reduce((t, l) => t + BigInt(l.total), 0n)
    const extra = s.lines.some((l) => l.exception)
    const full = manage || review
    const draft = manage && s.status === 'Draft'
    return panel(
      s.title,
      s.status,
      full
        ? { Budget: usd(s.budget), Allocated: usd(total), Remaining: usd(BigInt(s.budget) - total) }
        : { Statement: usd(own[0].total) },
      [
        ...(full && s.decision ? [row('Decision', s.decision)] : []),
        ...(full ? s.lines : own).map((l) =>
          row(
            l.account,
            usd(l.merit) + ' prorated merit · ' + usd(l.bonus) + ' bonus · ' + l.days + ' days',
            usd(l.total) + (l.exception ? ' · Exception' : ''),
          ),
        ),
      ],
      [
        draft &&
          act(
            'line',
            'Set worker award',
            [
              person('account', 'Worker'),
              money('merit', 'Full-period merit · USD'),
              money('bonus', 'One-time bonus · USD'),
            ],
            async (v) => {
              const w = await worker(app, v.account)
              check(
                ![s.author, s.reviewer].includes(w.account) && w.since <= s.end,
                'Choose an independent eligible worker',
              )
              const days = dayDiff(w.since > s.start ? w.since : s.start, s.end) + 1
              const merit = prorate(cents(v.merit), days, dayDiff(s.start, s.end) + 1),
                bonus = cents(v.bonus)
              s.lines = s.lines.filter((l) => l.account !== w.account)
              if (merit + bonus > 0n)
                s.lines.push({
                  account: w.account,
                  merit: String(merit),
                  bonus: String(bonus),
                  total: String(merit + bonus),
                  days,
                  exception: merit + bonus > BigInt(s.limit),
                })
              check(
                s.lines.reduce((n, l) => n + BigInt(l.total), 0n) <= BigInt(s.budget),
                'Cycle exceeds budget',
                409,
              )
            },
          ),
        draft &&
          s.lines.length > 0 &&
          act('submit', 'Send to finance', [], () => {
            s.status = 'Review'
          }),
        review &&
          s.status === 'Review' &&
          act(
            'decide',
            'Record decision',
            [
              select('decision', 'Decision', ['Return', 'Approve']),
              reason,
              ...(extra ? [f('exception', 'Exception justification')] : []),
            ],
            (v) => {
              s.decision = v.reason
              s.exception = v.exception
              s.status = v.decision === 'Approve' ? 'Approved' : 'Draft'
            },
          ),
        manage &&
          s.status === 'Approved' &&
          act('publish', 'Publish private statements', [], () => {
            s.status = 'Published'
          }),
      ],
    )
  },
})

type Rating = { value: string; actor: string; note: string; date: string }
type Review = {
  account: string
  manager: string
  period: string
  owner: string
  ratings: Rating[]
  slate: { account: string; readiness: string }[]
  published?: boolean
}
const ratingFields = [select('rating', 'Rating', ['Developing', 'Meets', 'Exceeds']), reason]
const talent = define<Review>({
  key: 'talent',
  title: 'Calibration and succession',
  section,
  description:
    'Capture a manager assessment, retain calibration history and restrict successor slates to People Ops.',
  canStart: hr,
  all: hr,
  fields: () => [person('account', 'Worker'), ref('period', 'Review cycle')],
  async create({ app, actor, reserve }, v) {
    const w = await worker(app, v.account)
    independent(actor, w.account)
    independent(actor, w.manager)
    await reserve('review cycle', w.id + '/' + v.period)
    return {
      account: w.account,
      manager: w.manager,
      period: v.period,
      owner: actor,
      ratings: [],
      slate: [],
    }
  },
  members: (s) => [s.manager, s.account],
  async render({ actor, app, today }, s) {
    const op = hr(app) && s.account !== actor
    const subject = actor === s.account && s.published
    const assigned = actor === s.manager && (await worker(app, s.account)).manager === actor
    if (!op && !assigned && !subject) return
    const add = (v: { [k: string]: string }) => {
      s.ratings.push({ value: v.rating, note: v.reason, actor, date: today })
    }
    return panel(
      s.account + ' · ' + s.period,
      s.published ? 'Released' : s.ratings.length ? 'Calibration' : 'Manager input',
      { Manager: s.manager },
      [
        ...(subject ? s.ratings.slice(-1) : s.ratings).map((r) =>
          row(r.value, r.note, r.actor + ' · ' + r.date),
        ),
        ...(op ? s.slate.map((p) => row('Successor · ' + p.account, p.readiness)) : []),
      ],
      [
        !s.published &&
          assigned &&
          !s.ratings.length &&
          act('assess', 'Submit assessment', ratingFields, add),
        !s.published &&
          op &&
          actor !== s.manager &&
          s.ratings.length > 0 &&
          act('calibrate', 'Record calibration', ratingFields, add),
        op &&
          act(
            'nominate',
            'Nominate successor',
            [
              person('account', 'Successor'),
              select('readiness', 'Readiness', ['Ready now', 'Developing', 'Long term']),
            ],
            async (v) => {
              independent(v.account, s.account)
              await worker(app, v.account)
              s.slate = s.slate.filter((r) => r.account !== v.account)
              s.slate.push({ account: v.account, readiness: v.readiness })
            },
          ),
        op &&
          !s.published &&
          s.ratings.length === 0 &&
          act('reroute', 'Refresh assigned manager', [], async () => {
            s.manager = (await worker(app, s.account)).manager
          }),
        op &&
          !s.published &&
          s.ratings.length >= 2 &&
          act('release', 'Release calibrated rating', [], () => {
            s.published = true
          }),
      ],
    )
  },
})
export const workforce = [conversion, benefits, awards, talent]
