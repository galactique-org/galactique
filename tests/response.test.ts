import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { dispatch } from '../server/router.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { restricted } from './restricted.ts'
import { connection } from '../server/storage.ts'
import type { Store } from '../server/tables.ts'
import { day, hour } from '../shared/model.ts'
import { availability, coverage } from '../shared/response.ts'
import { agent } from '../server/agent.ts'

const binding = { tenant: 'alpha', issuer: 'https://work.example.org', audience: 'suite' }
const root = await connection('memory://')
let db: Store
const profiles = [
  ['admin', 'admin'],
  ['worker', 'employee'],
  ['desk', 'agent', ['service_desk']],
  ['agent', 'agent', ['customer_support']],
  ['responder', 'agent', ['service_desk', 'operations', 'customer_support']],
  ['backup', 'agent', ['service_desk', 'operations']],
  ['hardware', 'agent', ['assets']],
  ['energy', 'agent', ['sustainability']],
  ['risk', 'agent', ['compliance']],
  ['planner', 'agent', ['portfolio']],
  ['other', 'agent', ['portfolio']],
  ['consumer', 'external'],
  ['peer', 'external'],
] as const
const actor = (subject: string) => ({ ...binding, subject, request: crypto.randomUUID() })
const url = (p: string) => new URL('/api/' + p, binding.issuer)
const api = (who: string, path: string, data?: object, method = data ? 'POST' : 'GET') =>
  dispatch(db, actor(who), url(path), method, data)
const create = (who: string, k: string, body: object = {}) =>
  api(who, 'records/' + k, { title: 'Test ' + k, ...body })
const update = (who: string, r: any, body: object) =>
  api(who, 'records/' + r.id, { version: r.version, ...body }, 'PATCH')
const ref = (r: any) => ({ id: r.id, version: r.version })
const see = (who: string, r: any) => api(who, 'records/' + r.id)
const act = (data: object) => api('responder', 'response', data)
const talk = (who: string, prompt: string) =>
  agent(db, actor(who), url('agent'), 'POST', { prompt, local: true }) as Promise<any>
before(async () => {
  await migrateManaged(root, binding)
  await provision(
    root,
    binding,
    profiles.map(([account, role, duties]) => ({
      account,
      role,
      subject: account,
      group: account === 'risk' ? 'Security' : 'Service Desk',
      duties,
      ...(role === 'external' ? { external: { kind: 'consumer' } } : {}),
    })),
  )
  db = await restricted(root)
})
after(async () => root.close())

test('Human handoff is isolated, claim is exclusive, feedback is one-time and ending chat leaves the case open', async () => {
  await talk('consumer', 'Keep this text out of the handoff')
  const { id } = await api('consumer', 'support', {
    title: 'Account assistance',
    message: 'Only this message',
    fromAgent: true,
  })
  const path = 'support/' + id
  const r = await api('consumer', path)
  assert.equal(r.messages[0].text, 'Only this message')
  assert.equal((await api('agent', 'support?mode=waiting')).rows[0].id, id)
  assert.equal((await api('desk', 'support?mode=team')).rows.length, 0)
  for (const person of ['peer', 'desk', 'worker']) await assert.rejects(api(person, path))
  await assert.rejects(api('consumer', 'support?mode=team'))
  await assert.rejects(api('consumer', path, { version: r.version, action: 'claim' }))
  await assert.rejects(api('agent', path, { version: r.version, action: 'send', message: 'oops' }))
  await api('agent', path, { version: r.version, action: 'claim' })
  await assert.rejects(api('responder', path, { version: r.version, action: 'claim' }))
  await api('agent', path, { version: r.version + 1, action: 'send', message: 'Welcome' })
  const responded = await api('consumer', path)
  assert.equal(responded.messages[1].actor, 'Support')
  assert.equal(responded.messages[1].text, 'Welcome')
  assert.ok(!JSON.stringify(await api('agent', path)).includes('Keep this text'))
  await api('consumer', path, { version: responded.version, action: 'end' })
  await assert.rejects(
    api('agent', path, { version: responded.version + 1, action: 'send', message: 'late' }),
  )
  await api('consumer', path, { version: responded.version + 1, action: 'rate', score: 5 })
  await assert.rejects(
    api('consumer', path, { version: responded.version + 2, action: 'rate', score: 4 }),
  )
  const stats = await api('agent', 'support/workload')
  assert.equal(stats[0].score, 5)
  assert.equal(stats[0].finished, 1)
  assert.equal((await see('consumer', { id })).state, 'Open')
  await assert.rejects(api('peer', 'support/workload'))
})
test('Employee support routes to IT and can return to the waiting queue', async () => {
  const { id } = await api('worker', 'support', {
    title: 'Monitor cable',
    message: 'Need a replacement',
  })
  const path = 'support/' + id
  const r = await api('desk', path)
  assert.equal(r.table, 'incident')
  await assert.rejects(update('desk', r, { patch: { requester: 'peer' } }), /original requester/)
  await assert.rejects(api('agent', path))
  await api('desk', path, { action: 'claim', version: r.version })
  await api('desk', path, { action: 'leave', version: r.version + 1 })
  assert.equal((await api('desk', path)).label, 'Waiting')
})
test('SLOs clip and merge downtime, use the active window for ongoing outages and flag incomplete closed ones', async () => {
  const service = await create('responder', 'service', { fields: { 'Availability target (%)': '99.5' } })
  await update('responder', service, { to: 'Active' })
  const now = Date.now(),
    from = now - day
  const outage = (start: number, end?: number) =>
    create('responder', 'outage', {
      fields: {
        Service: service.id,
        Start: new Date(now + start * hour).toISOString(),
        ...(end === undefined ? {} : { End: new Date(now + end * hour).toISOString() }),
      },
    })
  const rows = [await outage(-26, -22), await outage(-23, -21), await outage(-1), await outage(-12, -11)]
  const a = availability(service, rows, from, now)
  assert.equal(a.loss, 5 * hour)
  assert.equal(a.budget, day * 0.005)
  assert.equal(availability(service, [{ ...rows[2], ended: now }], from, now).invalid, 1)
  assert.equal((await api('responder', 'response/services?days=7')).services[0].incidents, 4)
  await assert.rejects(api('worker', 'response/services'))
  await assert.rejects(api('responder', 'response/services?days=1'))
})
test('Restoring service stops the downtime clock and requires a past start', async () => {
  const r = await create('responder', 'outage', {
    fields: { Start: new Date(Date.now() - hour).toISOString() },
  })
  const current = await update('responder', r, { to: 'Investigating' })
  const restored = await update('responder', current, { to: 'Restored' })
  assert.ok(Date.parse(restored.fields.End + 'Z') <= Date.now())
  const invalid = await create('responder', 'outage', {
    fields: { Start: new Date(Date.now() + hour).toISOString() },
  })
  await assert.rejects(
    update('responder', await update('responder', invalid, { to: 'Investigating' }), { to: 'Restored' }),
    /outage start/,
  )
})
test('Dispatch requires current, same-team coverage and a versioned unassigned incident', async () => {
  const stamp = (n: number) => new Date(Date.now() + n * hour).toISOString().slice(0, 16)
  const shift = (owner: string) =>
    create('responder', 'rotation', {
      owner,
      group: 'Service Desk',
      fields: { Start: stamp(-2), End: stamp(2), 'Escalation contact': 'backup' },
    })
  const a = await shift('responder')
  const i = await create('worker', 'incident')
  const input = { action: 'route', incident: ref(i), shift: ref(a) }
  await assert.rejects(api('desk', 'response', input))
  const b = await shift('backup')
  await assert.rejects(act(input), /overlaps/)
  const ranges = coverage([a, b], Date.now(), Date.now() + day)
  assert.equal(ranges[0].people.length, 2)
  assert.equal(ranges.at(-1)?.people.length, 0)
  await update('backup', b, { cancel: true, note: 'Cover changed' })
  const roster = await api('responder', 'response/shifts?group=Service%20Desk')
  assert.equal(roster.windows[0].people.length, 1)
  await assert.rejects(act({ ...input, shift: { ...ref(a), version: 5 } }))
  await act({ ...input, backup: true })
  assert.equal((await see('responder', i)).owner, 'backup')
  await assert.rejects(act(input))
})
test('Cases in separate accounts share a problem, never each other or the internal investigation', async () => {
  const a = await create('consumer', 'case'),
    b = await create('peer', 'case')
  const cases = [ref(a), ref(b)]
  await assert.rejects(api('agent', 'response', { action: 'link', cases, title: 'Investigation' }))
  const { id } = await act({ action: 'link', cases, title: 'Private root cause' })
  const problem = ref(await see('responder', { id }))
  const chosen = [ref(await see('responder', a)), ref(await see('responder', b))]
  const publish = { action: 'update', message: 'We are investigating', cases: chosen, problem }
  await assert.rejects(act({ ...publish, cases: [chosen[0], ref(b)] }))
  assert.ok(
    !JSON.stringify(await api('consumer', 'records/' + a.id + '/detail')).includes(
      'We are investigating',
    ),
  )
  await act(publish)
  const publicView = JSON.stringify(await api('consumer', 'records/' + a.id + '/detail'))
  assert.ok(publicView.includes('We are investigating'))
  assert.ok(
    !publicView.includes('Private root cause') && !publicView.includes(b.id) && !publicView.includes(id),
  )
  await assert.rejects(see('peer', a))
  await assert.rejects(act(publish))
})
test('Recovery exercise checks both targets, keeps evidence and reuses an open remediation risk', async () => {
  let plan = await create('risk', 'continuity', {
    fields: {
      'Recovery time (hours)': '2',
      'Recovery point (hours)': '1',
      'Recovery steps': 'Standby test',
    },
  })
  plan = await update('risk', plan, { to: 'Review' })
  plan = await update('admin', plan, { decision: 'Approved' })
  const drill = (r: any, hours: number, loss: number) =>
    api('risk', 'response', {
      action: 'exercise',
      plan: ref(r),
      notes: 'Verified test restore',
      hours,
      loss,
    })
  const failed = await drill(plan, 1, 2)
  assert.ok(failed.risk)
  await assert.rejects(drill(plan, 0, 0))
  assert.equal((await drill(await see('risk', plan), 3, 0)).risk, failed.risk)
  assert.equal((await drill(await see('risk', plan), 2, 1)).passed, true)
  assert.equal((await see('risk', plan)).exercise.passed, true)
  await assert.rejects(api('responder', 'response/drills'))
})

async function approvedDemand(amount: string) {
  let r = await create('planner', 'demand', { fields: { Budget: amount, Benefit: '520.15' } })
  for (const to of ['Submitted', 'Screening', 'Qualified']) r = await update('planner', r, { to })
  return update('admin', r, { decision: 'Approved' })
}
test('Scenario comparison checks permissions, snapshots, annual goal limits and exact totals. Funding creates linked projects once.', async () => {
  const goal = await update('planner', await create('planner', 'goal'), { to: 'Active' })
  const a = await approvedDemand('100.10'),
    b = await approvedDemand('130.20'),
    c = await approvedDemand('0.25')
  const draft = {
    action: 'save',
    title: 'Option 1',
    year: 2028,
    goal: ref(goal),
    items: [ref(a), ref(b)],
    limit: 230.3,
  }
  await assert.rejects(api('worker', 'planning', draft))
  await assert.rejects(api('planner', 'planning', { ...draft, items: [ref(a), ref(a)] }))
  const plan = await api('planner', 'planning', draft)
  assert.equal(plan.cost, 23030)
  const alternative = await api('planner', 'planning', { ...draft, title: 'Option 2', items: [ref(c)] })
  const fund = (who: string, p: any) => api(who, 'planning', { action: 'fund', id: p.id })
  const over = await api('planner', 'planning', { ...draft, limit: 230.29 })
  await assert.rejects(fund('admin', over), /exceeds/)
  await assert.rejects(fund('planner', plan))
  assert.ok(
    (await talk('planner', 'Compare portfolio scenarios')).messages[0].answer.includes('over budget'),
  )
  const opened = await fund('admin', plan)
  assert.equal(opened.projects.length, 2)
  assert.equal((await see('planner', a)).state, 'Completed')
  const project = await see('planner', { id: opened.projects[0] })
  assert.equal(project.fields.Goal, goal.id)
  assert.equal(project.parent, a.id)
  assert.equal(project.fields.Budget, '100.10')
  await assert.rejects(fund('admin', plan))
  await assert.rejects(fund('admin', alternative), /funded scenario/)
  assert.equal((await see('planner', c)).state, 'Approved')
})
test('Snapshot drift and incorrect reviewer cannot commit partial projects', async () => {
  const goal = await update('planner', await create('planner', 'goal'), { to: 'Active' })
  const a = await approvedDemand('15.45'),
    b = await approvedDemand('16.25')
  const draft = {
    action: 'save',
    year: 2029,
    title: 'Scenario A',
    goal: ref(goal),
    items: [ref(a), ref(b)],
    limit: 350,
  }
  const plan = await api('admin', 'planning', draft)
  await assert.rejects(api('admin', 'planning', { action: 'fund', id: plan.id }), /Another reviewer/)
  const alt = await api('planner', 'planning', draft)
  await update('planner', b, { note: 'Changed assumptions' })
  await assert.rejects(api('admin', 'planning', { action: 'fund', id: alt.id }), /changed/)
  assert.equal((await api('planner', 'query?parent=' + a.id)).total, 0)
})
test('Administrator can explain relationship and role decisions without impersonation', async () => {
  const own = await create('peer', 'case')
  const check = (name: string) => api('admin', 'access-review', { name, id: own.id })
  const viewer = await check('peer')
  assert.equal(viewer.read, true)
  assert.equal(viewer.staff, false)
  assert.ok(!viewer.fields.includes('Account'))
  const other = await check('consumer')
  assert.equal(other.read, false)
  assert.deepEqual(other.fields, [])
  const assigned = await check('agent')
  assert.equal(assigned.staff, true)
  await assert.rejects(api('desk', 'access-review', { name: 'agent', id: own.id }))
  await assert.rejects(api('consumer', 'access-review', { name: 'peer', id: own.id }))
  await assert.rejects(see('consumer', own))
})
test('Operational agent reads are scoped and derived from service and shift data', async () => {
  for (const prompt of ['Check service health', 'Who is on call?']) {
    const m = (await talk('responder', prompt)).messages[0]
    assert.equal(m.plan.length, 0)
    assert.ok(!m.answer.includes('Local mode'))
    await assert.rejects(talk('consumer', prompt))
    await assert.rejects(talk('worker', prompt))
  }
})
test('Specialist capabilities intersect user grants. Republishing requires the latest revision and blocks earlier proposals.', async () => {
  const spec = {
    name: 'Service reviewer',
    group: 'Service Desk',
    version: 0,
    enabled: true,
    starter: 'Show open incidents',
    instructions: 'Review open work.',
    tools: ['find'],
    actions: [],
  }
  await assert.rejects(api('desk', 'specialists', spec))
  const initial = await api('admin', 'specialists', spec)
  const run = (who: string, prompt: string, s: any = initial) =>
    agent(db, actor(who), url('agent'), 'POST', {
      prompt,
      local: true,
      specialist: ref(s),
    }) as Promise<any>
  const read = await run('desk', 'Show open incidents')
  assert.equal(read.specialist.name, spec.name)
  await assert.rejects(run('consumer', 'Show open incidents'))
  await assert.rejects(run('risk', 'Show open incidents'))
  await assert.rejects(run('desk', 'Report an issue with printer'), /disabled/)
  await assert.rejects(run('desk', 'Check service health'), /disabled/)
  const v2 = await api('admin', 'specialists', { ...initial, actions: ['create'] })
  await assert.rejects(api('admin', 'specialists', { ...initial, enabled: false }))
  const proposal = await run('desk', 'Report an issue with the laptop', v2)
  assert.equal(proposal.messages[0].status, 'proposed')
  const apply = () =>
    agent(db, actor('desk'), url('agent/' + proposal.id), 'POST', {
      version: proposal.version,
      action: 'apply',
    })
  await api('admin', 'specialists', { ...v2, enabled: false })
  await assert.rejects(apply(), /changed or unavailable/)
  const usage = await api('admin', 'specialists')
  assert.ok(usage.publishers[initial.id].name)
  assert.ok(usage.publishers[initial.id].at > 0)
  assert.ok(usage.bySkill.some((s: any) => s.pending === 1))
  assert.equal((await api('admin', 'query?q=laptop')).total, 0)
  await assert.rejects(api('desk', 'specialists'))
})
test('A pending decision has a scoped evidence summary and a read-only agent lookup', async () => {
  let d = await create('planner', 'demand', { fields: { Budget: '500', Benefit: '100' } })
  for (const to of ['Submitted', 'Screening', 'Qualified']) d = await update('planner', d, { to })
  await assert.rejects(api('planner', 'approval/' + d.id))
  const summary = await api('admin', 'approval/' + d.id)
  assert.match(summary.summary, /500/)
  assert.match(summary.flags.join(' '), /exceeds/)
  const m = (await talk('admin', 'Summarize approval ' + d.id)).messages[0]
  assert.equal(m.plan.length, 0)
  assert.equal(m.sources[0].id, d.id)
  assert.equal((await see('admin', d)).approval, 'Pending')
  await update('admin', d, { decision: 'Rejected', note: 'Benefits are insufficient' })
  await assert.rejects(api('admin', 'approval/' + d.id))
})
test('Workload routing honors the queue, active capacities, oldest waiting chat and pauses', async () => {
  const first = await api('consumer', 'support', { title: 'First', message: 'Support please' })
  const next = await api('peer', 'support', { title: 'Second', message: 'Support too' })
  const limit = (who: string, capacity: number) =>
    api(who, 'support/capacity', { table: 'case', capacity })
  const route = () => api('agent', 'support/route', { table: 'case' })
  await assert.rejects(limit('worker', 2))
  await assert.rejects(limit('desk', 2))
  await limit('agent', 1)
  const one = await route()
  assert.equal(one.id, first.id)
  assert.equal(one.owner, 'agent')
  await assert.rejects(route(), /free capacity/)
  await limit('responder', 2)
  await limit('responder', 0)
  await assert.rejects(route(), /free capacity/)
  await limit('responder', 2)
  const two = await route()
  assert.equal(two.id, next.id)
  assert.equal(two.owner, 'responder')
  assert.equal((await api('desk', 'support/capacity')).length, 0)
  await assert.rejects(api('consumer', 'support/capacity'))
})
test('Asset and cloud reports keep budgets and entitlements separate. Agent lookups obey the same grants', async () => {
  await create('hardware', 'asset', { fields: { 'Warranty end': '2022-02-02' } })
  await create('hardware', 'asset')
  for (const n of [0, 7]) {
    const r = await create('hardware', 'license', {
      fields: { 'Purchased seats': '5', 'Assigned seats': String(n) },
    })
    await update('hardware', r, { to: 'Active' })
  }
  const warranties = await api('hardware', 'reviews/asset')
  assert.equal(warranties.totals.Expired, '1')
  assert.equal(warranties.excluded, 1)
  const software = (await talk('hardware', 'Review software licenses')).messages[0]
  assert.match(software.answer, /Seats short · 2/)
  assert.match(software.answer, /Unused seats · 5/)
  assert.equal(software.sources.length, 2)
  for (const Spend of ['88.00', '100.10'])
    await create('responder', 'cloud', { fields: { Spend, Budget: '100' } })
  const costs = await api('responder', 'reviews/cloud')
  assert.equal(costs.totals['Sum of overruns'], '$0.10')
  assert.equal(costs.totals.Spend, '$188.10')
  await assert.rejects(api('consumer', 'reviews/asset'))
  await assert.rejects(api('hardware', 'reviews/cloud'))
  await assert.rejects(talk('worker', 'Review software licenses'))
  await assert.rejects(talk('hardware', 'Review cloud budgets'))
})
test('Application decisions become draft demands once and keep the application version, reason and budget', async () => {
  const make = async () =>
    update(
      'planner',
      await create('planner', 'application', {
        fields: { Disposition: 'Migrate', 'Annual cost': '1700.03' },
      }),
      { to: 'Active' },
    )
  const item = await make()
  assert.equal((await api('planner', 'reviews/application')).totals.Migrate, '$1,700.03')
  const propose = (r: any, who = 'planner') =>
    api(who, 'reviews/application', { ...ref(r), budget: '2300.44', reason: 'Replace aging systems' })
  await assert.rejects(propose(item, 'hardware'))
  const demand = await see('planner', await propose(item))
  assert.equal(demand.parent, item.id)
  assert.equal(demand.state, 'Draft')
  assert.equal(demand.fields.Budget, '2300.44')
  assert.match(demand.fields['Business case'], /Replace aging systems/)
  await assert.rejects(propose(item), /open demand/)
  const stale = await make()
  await update('planner', stale, { note: 'new assumptions' })
  await assert.rejects(propose(stale), /changed/)
})
test('Sustainability summaries compare approved years and exclude ambiguous readings at the same site', async () => {
  const reading = async (Site: string, date: string, n: number) => {
    const row = await create('energy', 'energy', {
      fields: { Site, 'Reporting period': date, 'Energy (kWh)': '25', 'Emissions (tCO2e)': String(n) },
    })
    await update('admin', await update('energy', row, { to: 'Review' }), { decision: 'Approved' })
  }
  await reading('Main', '2024-04-01', 10)
  await reading('Main', '2025-04-01', 7)
  await reading('Branch', '2025-04-01', 5)
  await reading('branch', '2025-04-01', 4)
  await create('energy', 'energy', {
    fields: { Site: 'Other', 'Reporting period': '2025-04-01', 'Emissions (tCO2e)': '5' },
  })
  const a = await api('energy', 'reviews/energy?year=2025')
  assert.equal(a.total, 4)
  assert.equal(a.excluded, 2)
  assert.equal(a.totals['Change in reported emissions'], '-30%')
  await assert.rejects(api('hardware', 'reviews/energy'))
})
test('The application agent previews draft demands and rechecks the source before creating a linked record', async () => {
  const proposal = (r: any) =>
    talk('planner', 'Draft demand for ' + r.id + ' budget $500.14 because support is ending')
  const apply = (t: any) =>
    agent(db, actor('planner'), url('agent/' + t.id), 'POST', { action: 'apply', version: t.version })
  const app = await update(
    'planner',
    await create('planner', 'application', {
      fields: { Disposition: 'Eliminate', 'Annual cost': '4500' },
    }),
    { to: 'Active' },
  )
  const stale = await proposal(app)
  const updated = await update('planner', app, { note: 'New context' })
  await assert.rejects(apply(stale), /changed/)
  const t = await proposal(updated)
  assert.equal(t.messages[0].status, 'proposed')
  assert.equal((await api('planner', 'query?parent=' + app.id)).total, 0)
  assert.equal(t.messages[0].impact[0].table, 'demand')
  await apply(t)
  const saved = await api('planner', 'query?parent=' + app.id)
  assert.equal(saved.total, 1)
  assert.equal(saved.rows[0].fields.Budget, '500.14')
  assert.equal(saved.rows[0].state, 'Draft')
  await assert.rejects(apply(t))
})
test('Revoking support duties removes opted-in routing availability even after reactivation', async () => {
  const roster = profiles.map(([account, role, duties]) => ({
    account,
    role,
    subject: account,
    group: account === 'risk' ? 'Security' : 'Service Desk',
    duties,
    ...(role === 'external' ? { external: { kind: 'consumer' } } : {}),
  }))
  await api('desk', 'support/capacity', { table: 'incident', capacity: 4 })
  const optedIn = async () =>
    (await api('responder', 'support/capacity')).some((p: any) => p.name === 'desk')
  assert.ok(await optedIn())
  await provision(
    root,
    binding,
    roster.filter((p) => p.account !== 'desk'),
  )
  assert.equal(await optedIn(), false)
  await provision(root, binding, roster)
  assert.equal(await optedIn(), false)
})

test('Equipment responses stay with the current holder and reveal no inventory details', async () => {
  const item = await create('hardware', 'asset', {
    title: 'Build laptop',
    description: 'Staff notes',
    fields: { 'Serial number': 'S-42', 'Assigned to': 'worker', Cost: '2600' },
  })
  const stock = await update('hardware', item, { to: 'In stock' })
  const device = await update('hardware', stock, { to: 'In use' })
  assert.equal((await api('desk', 'equipment')).rows.length, 0)
  await assert.rejects(api('worker', 'equipment?view=audit'), /Hardware access/)
  await assert.rejects(api('consumer', 'equipment'))
  await assert.rejects(see('worker', device))
  await assert.rejects(api('worker', 'equipment', { ...ref(device), action: 'request' }))
  const request = await api('hardware', 'equipment', { ...ref(device), action: 'request' })
  const [mine] = (await api('worker', 'equipment?q=s-42')).rows
  assert.equal(mine.status, 'Pending')
  assert.equal(mine.holder, 'worker')
  assert.doesNotMatch(JSON.stringify(mine), /2600|Staff notes|Cost/)
  assert.equal((await api('worker', 'workspace')).outstanding.equipment, 1)
  await assert.rejects(
    api('desk', 'equipment', { ...ref(request), action: 'confirm' }),
    /Device unavailable/,
  )
  await assert.rejects(api('worker', 'equipment', { ...ref(device), action: 'confirm' }), /changed/)
  const confirmed = await api('worker', 'equipment', { ...ref(request), action: 'confirm' })
  assert.equal(confirmed.status, 'Confirmed')
  await assert.rejects(api('worker', 'equipment', { ...ref(confirmed), action: 'missing' }), /pending/)
  const again = await api('hardware', 'equipment', { ...ref(confirmed), action: 'request' })
  const moved = await update('hardware', again, { patch: { fields: { 'Assigned to': 'desk' } } })
  assert.equal(moved.confirmation, undefined)
  assert.equal((await api('worker', 'equipment')).rows.length, 0)
  await assert.rejects(api('worker', 'equipment', { ...ref(again), action: 'confirm' }), /unavailable/)
  const pending = await api('hardware', 'equipment', { ...ref(moved), action: 'request' })
  const missing = await api('desk', 'equipment', { ...ref(pending), action: 'missing' })
  assert.equal((await api('hardware', 'equipment?view=audit&status=Missing')).rows[0].id, item.id)
  await assert.rejects(api('hardware', 'equipment', { ...ref(missing), action: 'request' }), /review/)
  await assert.rejects(
    api('hardware', 'equipment', { ...ref(missing), action: 'review' }),
    /investigation/,
  )
  const reviewed = await api('hardware', 'equipment', {
    ...ref(missing),
    action: 'review',
    note: 'Staff outcome',
  })
  assert.equal(reviewed.status, 'Reviewed')
  assert.doesNotMatch(JSON.stringify(await api('desk', 'equipment')), /Staff outcome/)
  assert.equal((await api('desk', 'workspace')).outstanding.equipment, 0)
  assert.equal((await update('hardware', reviewed, { to: 'Maintenance' })).confirmation, undefined)
})

test('Equipment review requires a serial and an active internal holder', async () => {
  const item = await create('hardware', 'asset', { fields: { 'Assigned to': 'worker' } })
  const device = await update('hardware', await update('hardware', item, { to: 'In stock' }), {
    to: 'In use',
  })
  await assert.rejects(api('hardware', 'equipment', { ...ref(device), action: 'request' }), /serial/)
  const invalid = await update('hardware', device, {
    patch: { fields: { 'Assigned to': 'consumer', 'Serial number': 'E535' } },
  })
  await assert.rejects(api('hardware', 'equipment', { ...ref(invalid), action: 'request' }), /internal/)
})

test('Completed services invite the requester once. Results respect staff scope and omit individual data', async () => {
  const first = await create('worker', 'incident', { title: 'Drafting room' })
  await assert.rejects(api('worker', 'service-feedback', { ...ref(first), score: 4 }), /completed/)
  const active = await update('desk', first, { to: 'In progress' })
  const resolved = await update('desk', active, { to: 'Resolved', note: 'Replaced toner' })
  const r = await update('worker', resolved, { participate: 'confirmFix' })
  const pending = await api('worker', 'service-feedback')
  assert.ok(pending.rows.some((a: any) => a.id === r.id))
  assert.ok((await api('worker', 'workspace')).outstanding.feedback > 0)
  await assert.rejects(api('consumer', 'service-feedback'))
  await assert.rejects(api('desk', 'service-feedback', { ...ref(r), score: 5 }), /requester/)
  await assert.rejects(api('worker', 'service-feedback', { ...ref(resolved), score: 5 }), /changed/)
  await assert.rejects(api('worker', 'service-feedback', { ...ref(r), score: 7 }))
  await api('worker', 'service-feedback', { ...ref(r), score: 2, topic: 'Speed' })
  await assert.rejects(api('worker', 'service-feedback', { ...ref(r), score: 5 }), /already/)
  const done = await api('worker', 'service-feedback')
  assert.ok(!done.rows.some((a: any) => a.id === r.id))
  assert.deepEqual(done.results, [])
  assert.deepEqual((await api('hardware', 'service-feedback')).results, [])
  const [team] = (await api('desk', 'service-feedback')).results
  assert.equal(team.low, 1)
  assert.equal(team.average, 2)
  assert.equal(team.topics.find((t: any) => t.label === 'Speed').count, 1)
  assert.doesNotMatch(JSON.stringify(team), /worker|Drafting room|INC\d/)
})

test('Skipped surveys stay out of reporting, and withdrawn work never triggers a survey', async () => {
  const visit = await create('worker', 'workplace')
  const finished = await update('admin', await update('admin', visit, { to: 'In progress' }), {
    to: 'Completed',
  })
  const canceled = await update('admin', await create('worker', 'workplace'), {
    cancel: true,
    note: 'Duplicate',
  })
  await assert.rejects(api('worker', 'service-feedback', { ...ref(canceled), score: 3 }), /completed/)
  await api('worker', 'service-feedback', { ...ref(finished), skip: true })
  await assert.rejects(api('worker', 'service-feedback', { ...ref(finished), score: 2 }), /already/)
  assert.ok(!(await api('worker', 'service-feedback')).rows.some((a: any) => a.table === 'workplace'))
  assert.ok(!(await api('admin', 'service-feedback')).results.some((a: any) => a.table === 'workplace'))
})
