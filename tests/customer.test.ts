import { restricted } from './restricted.ts'
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { connection } from '../server/storage.ts'
import type { Store } from '../server/tables.ts'
import { initialize } from '../server/tables.ts'
import { customer, work } from '../server/customer.ts'
import { deployment, introspector } from '../server/customer-auth.ts'
import { digest, secret } from '../server/access.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { dispatch } from '../server/router.ts'

const config = deployment.parse({
  origin: 'https://example.org',
  issuer: 'https://example.org',
  audience: 'service',
  tenant: 'north',
})
const tokens = Array.from({ length: 6 }, () => secret())
const roster = [
  { account: 'owner', role: 'admin', group: 'Operations' },
  { account: 'sam', role: 'employee', group: 'Operations' },
  {
    account: 'review',
    role: 'approver',
    group: 'Finance',
    models: ['purchase', 'invoice', 'request', 'request_item', 'catalog_task', 'task'],
  },
  { account: 'desk', role: 'agent', group: 'Service Desk', models: ['incident', 'task'] },
  { account: 'manager', role: 'admin', group: 'Operations' },
  {
    account: 'builder',
    role: 'developer',
    group: 'Engineering',
    models: ['task', 'incident', 'workplace'],
  },
].map((p, i) => ({ ...p, subject: 'identity-' + i, digest: digest(tokens[i]) }))
let app: Awaited<ReturnType<typeof customer>>, db: Store
const logs: object[] = []
before(async () => {
  db = await connection('memory://')
  await migrateManaged(db, config)
  await migrateManaged(db, config)
  await provision(db, config, roster)
  app = await customer({ db: await restricted(db), config, log: (info) => logs.push(info) })
})
after(async () => app?.close())
type Reply = { status: number; headers: Record<string, string>; data: any }
async function send(
  path: string,
  body?: unknown,
  actor = -1,
  extra: Record<string, string> = {},
  method = body ? 'POST' : 'GET',
  server = app.server,
) {
  const headers = {
    host: 'example.org',
    origin: config.origin,
    'content-type': 'application/json',
    ...(actor >= 0 ? { authorization: 'Bearer ' + tokens[actor] } : {}),
    ...extra,
  }
  const request = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), {
    url: '/api/' + path,
    headers,
    method,
  })
  return new Promise<Reply>((resolve) => {
    const output: Record<string, string> = {}
    server.emit('request', request, {
      statusCode: 200,
      setHeader(k: string, v: string) {
        output[k] = v
      },
      end(raw: string) {
        resolve({ status: this.statusCode, data: JSON.parse(raw), headers: output })
      },
    })
  })
}
async function ok(path: string, body?: unknown, actor = 0, method?: string) {
  const response = await send(path, body, actor, {}, method)
  assert.equal(response.status, 200, JSON.stringify(response.data).slice(0, 300))
  return response.data
}
test('Managed deployment cannot open as a demo or be adopted by another tenant', async () => {
  await assert.rejects(initialize(db), /demo mode/)
  await assert.rejects(migrateManaged(db, { ...config, tenant: 'south' }), /mismatch/)
  await assert.rejects(provision(db, config, [{ ...roster[0], subject: 'other' }]), /permanent/)
  const stranger = { ...config, tenant: 'south', subject: roster[0].subject, request: 'r' }
  await assert.rejects(
    dispatch(db, stranger, new URL('/api/workspace', config.origin), 'GET', null),
    /mismatch/,
  )
  assert.equal((await send('workspace', undefined, -1, { 'x-persona': 'Alex Morgan' })).status, 401)
  assert.equal((await send('workspace', undefined, 0, { host: 'wrong.example.org' })).status, 403)
  assert.equal((await send('workspace', undefined, 0, { origin: 'https://other.org' })).status, 403)
})
test('Persistent cookie, directory revocation, account permanence and sign out', async () => {
  const login = await send('session', { key: tokens[1] })
  assert.equal(login.status, 200)
  assert.match(login.headers['Set-Cookie'], /HttpOnly; Secure; SameSite=Strict/)
  const session = { cookie: login.headers['Set-Cookie'].split(';')[0] }
  assert.equal((await send('workspace', undefined, -1, session)).data.user.name, 'sam')
  assert.equal(
    (await send('records/incident', { title: 'Bad origin' }, -1, { ...session, origin: '' })).status,
    403,
  )
  await provision(
    db,
    config,
    roster.filter((r) => r.account !== 'sam'),
  )
  assert.equal((await send('workspace', undefined, -1, session)).status, 401)
  assert.equal((await send('workspace', undefined, 1)).status, 401)
  await provision(db, config, roster)
  assert.equal((await send('workspace', undefined, -1, session)).status, 401)
  const h = { cookie: (await send('session', { key: tokens[1] })).headers['Set-Cookie'].split(';')[0] }
  assert.equal((await send('session/end', {}, -1, h)).status, 200)
  assert.equal((await send('workspace', undefined, -1, h)).status, 401)
  assert.ok(!JSON.stringify(logs).includes(tokens[1]))
})
test('Customers get their own directory and actions enforce independent review', async () => {
  const ws = await ok('workspace')
  assert.equal(ws.directory.length, roster.length)
  assert.equal(ws.items.length, 0)
  assert.equal((await ok('workspace', undefined, 1)).directory.length, 1)
  const row = await ok('records/purchase', {
    title: 'Display',
    requester: 'sam',
    fields: { Product: 'Monitor', Quantity: '4', 'Unit price': '50' },
  })
  assert.equal((await send('records/' + row.id, undefined, 3)).status, 404)
  const review = await ok('records/' + row.id, { version: 1, to: 'Review' }, 4, 'PATCH')
  for (const i of [0, 4, 1, 3]) {
    const response = await send(
      'records/' + row.id,
      { version: review.version, decision: 'Approved' },
      i,
      {},
      'PATCH',
    )
    assert.ok([403, 404].includes(response.status), JSON.stringify(response))
  }
  const ordered = await ok('records/' + row.id, { version: 2, decision: 'Approved' }, 2, 'PATCH')
  assert.equal(ordered.state, 'Ordered')
})
test('Portal fields are scoped on reads, writes, search and aggregations', async () => {
  const row = await ok('records/incident', {
    requester: 'sam',
    title: 'Monitor',
    fields: { 'Hold reason': 'RestrictedDetail' },
  })
  const read = await ok('records/' + row.id, undefined, 1)
  assert.equal(read.fields['Hold reason'], undefined)
  assert.equal((await ok('query?q=RestrictedDetail', undefined, 1)).total, 0)
  assert.equal((await ok('query?field=Hold+reason&value=RestrictedDetail', undefined, 1)).total, 0)
  assert.deepEqual((await ok('metrics?table=incident&by=Hold+reason', undefined, 1)).metrics, [])
  assert.equal(
    (await send('records/incident', { title: 'New issue', fields: { Impact: 'Enterprise' } }, 1)).status,
    403,
  )
  assert.equal((await ok('records/' + row.id, undefined, 3)).fields['Hold reason'], 'RestrictedDetail')
})
test('Create requests can be replayed without duplicating effects and audit receipts omit payloads', async () => {
  const key = { 'idempotency-key': 'order-11111111' }
  const a = await send('records/incident', { title: 'confidentialtitle' }, 1, key)
  const b = await send('records/incident', { title: 'confidentialtitle' }, 1, key)
  assert.equal(a.status, 200)
  assert.equal(b.data.id, a.data.id)
  assert.equal((await send('records/incident', { title: 'different' }, 1, key)).status, 409)
  const audit = await db.transaction((q) => q('SELECT * FROM galactique_audit'))
  assert.ok(audit.some((x) => x.request === a.headers['X-Request-ID']))
  assert.ok(!JSON.stringify(audit).includes('confidentialtitle'))
})
test('Periodic work is claimed across replicas, health details restricted to administrators', async () => {
  await work(db, config)
  await work(db, config)
  assert.deepEqual((await ok('operations')).workers.map((w: { name: string }) => w.name).sort(), [
    'breaches',
    'cleanup',
    'monthly reports',
    'timers',
  ])
  assert.equal((await send('operations', undefined, 3)).status, 403)
})
test('Introspection requires active audience, issuer, scope, expiry and approved client', async () => {
  const claims = {
    active: true,
    scope: 'galactique',
    token_type: 'Bearer',
    iss: config.issuer,
    sub: 'test',
    client_id: 'gateway',
    aud: [config.audience],
    exp: (Date.now() / 1000) | 0,
  }
  claims.exp += 1000
  const settings = {
    ...config,
    introspection: {
      endpoint: 'https://id.example.org/introspect',
      clients: ['gateway'],
      client: 'application',
    },
  }
  const verify = (patch: object) =>
    introspector(settings, 'fake', async () => Response.json({ ...claims, ...patch }))('token')
  assert.equal(await verify({}), 'test')
  for (const patch of [
    { active: false },
    { scope: 'other' },
    { iss: 'unknown' },
    { aud: 'other' },
    { exp: 1 },
    { client_id: 'other' },
  ])
    await assert.rejects(verify(patch))
})
test('Admin can pause agent traffic without blocking local work and access changes revoke proposals', async () => {
  const path = 'operations/agent'
  assert.equal((await send(path, { enabled: false }, 1)).status, 403)
  assert.equal((await ok(path, { enabled: false })).enabled, false)
  const state = await ok('operations')
  assert.equal(state.agentEnabled, false)
  assert.equal(state.actions[0].verb, 'pause')
  const { agent } = await import('../server/agent.ts')
  const actor = { ...config, subject: roster[1].subject, request: crypto.randomUUID() }
  const url = new URL('/api/agent', config.origin)
  let calls = 0
  const brain = {
    model: 'test',
    respond: async () => {
      calls++
      return {
        answer: 'check',
        plan: [{ action: 'create', target: 'incident', data: { title: 'Access test' } }],
      }
    },
  }
  await assert.rejects(agent(db, actor, url, 'POST', { prompt: 'run' }, brain), /paused/)
  assert.equal(calls, 0)
  const local = await ok('agent', { prompt: 'Request a laptop refresh', local: true }, 1)
  assert.equal(local.messages[0].impact.length, 2)
  assert.ok(local.messages[0].impact.some((r: any) => r.cost === 1299))
  assert.ok(local.messages[0].impact.some((r: any) => r.approval === 'Pending'))
  await ok(path, { enabled: true })
  const t: any = await agent(db, actor, url, 'POST', { prompt: 'run' }, brain)
  assert.equal(calls, 1)
  assert.equal((await ok('operations')).requests, 1)
  await ok(path, { enabled: false })
  assert.equal((await send('agent/' + t.id, { version: t.version, action: 'apply' }, 1)).status, 409)
  await ok(path, { enabled: true })
  await provision(
    db,
    config,
    roster.map((p) => (p.account === 'sam' ? { ...p, role: 'agent', models: ['task'] } : p)),
  )
  assert.equal((await send('agent/' + t.id, { version: t.version, action: 'apply' }, 1)).status, 404)
  await provision(db, config, roster)
})
test('Agent context follows the record, and reassignment removes access to the conversation', async () => {
  const r = await ok('records/incident', { title: 'Badge printer supplies' }, 1)
  const t = await ok('agent', { prompt: 'Brief me on ' + r.id, context: r.id }, 1)
  const again = await ok('agent/' + t.id, { version: t.version, prompt: 'Show my requests' }, 1)
  assert.equal(again.context, r.id)
  assert.equal(again.messages.at(-1).tools[0], 'record')
  await ok('records/' + r.id, { version: r.version, patch: { requester: 'desk' } }, 0, 'PATCH')
  assert.equal((await send('agent/' + t.id, undefined, 1)).status, 404)
  assert.equal(
    (await send('agent/' + t.id, { version: again.version, prompt: 'Show my requests' }, 1)).status,
    404,
  )
})
test('Historic requesters remain attributed after offboarding without permitting new assignments', async () => {
  const r = await ok('records/incident', { title: 'Laptop replacement' }, 1)
  await provision(
    db,
    config,
    roster.filter((p) => p.account !== 'sam'),
  )
  try {
    const next = await ok(
      'records/' + r.id,
      { version: r.version, patch: { owner: 'desk' } },
      3,
      'PATCH',
    )
    assert.equal(next.requester, 'sam')
    assert.equal(
      (await send('records/incident', { title: 'Another request', requester: 'sam' }, 0)).status,
      422,
    )
  } finally {
    await provision(db, config, roster)
  }
})

test('A scoped customer developer can ship and start a package but cannot write out-of-scope apps or studio models', async () => {
  const t = await ok('agent', { prompt: 'Build a site opening app', local: true }, 5)
  const plan = t.messages[0].plan[0].data
  assert.equal(
    (
      await send(
        'apps',
        {
          ...plan,
          slug: 'dev-payroll',
          name: 'Payroll',
          views: [{ name: 'Payroll', models: ['invoice'], filter: 'All' }],
        },
        5,
      )
    ).status,
    403,
  )
  assert.equal((await send('tables', {}, 5)).status, 403)
  const shipped = await ok('agent/' + t.id, { version: t.version, action: 'apply' }, 5)
  assert.equal(shipped.messages[0].results[0].route, 'app/dev-site-opening')
  const launch = { token: crypto.randomUUID(), name: 'Seattle', revision: 1 }
  assert.equal((await send('apps/dev-site-opening/start', launch, 3)).status, 403)
  const run = await ok('apps/dev-site-opening/start', launch, 5)
  assert.equal(run.steps.length, 2)
  assert.equal((await ok('apps/dev-site-opening/start', launch, 5)).id, run.id)
  assert.equal((await send('runs/' + run.id, undefined, 1)).status, 404)
})
test('Administrator can launch and review a managed onboarding playbook through the agent', async () => {
  const t = await ok('agent', { prompt: 'Start employee onboarding for London', local: true })
  const proposal = t.messages[0]
  assert.equal(proposal.status, 'proposed')
  assert.ok(proposal.impact.length >= 3)
  const result = await ok('agent/' + t.id, { version: t.version, action: 'apply' })
  const id = result.messages[0].results[0].route.split('/').at(-1)
  const run = await ok('runs/' + id)
  assert.equal(run.name, 'London')
  assert.equal(run.actor, 'owner')
})
test('Customer HTTP sessions resolve scoped portal roles and invalidate the old session after loss of account oversight', async () => {
  const created = await ok('records/account', { title: 'Example account' })
  const company = await ok(
    'records/' + created.id,
    { version: created.version, to: 'Active' },
    0,
    'PATCH',
  )
  const external = (account: string, kind: string, token: string) => ({
    account,
    subject: 'portal-' + account,
    role: 'external',
    external: { kind, organization: company.id },
    group: 'Example',
    digest: digest(token),
  })
  const first = tokens.push(secret(), secret()) - 2
  const contact = external('external.reader', 'contact', tokens[first])
  const lead = external('external.lead', 'customer_admin', tokens[first + 1])
  try {
    await provision(db, config, [...roster, contact, lead])
    const request = await ok('records/case', { title: 'Portal support request' }, first)
    const login = await send('session', { key: tokens[first + 1] })
    assert.equal(login.status, 200)
    const cookie = login.headers['Set-Cookie'].split(';')[0]
    const read = () => send('records/' + request.id, null, -1, { cookie, 'x-persona': 'Alex Morgan' })
    assert.equal((await read()).status, 200)
    assert.equal((await send('operations', null, first + 1)).status, 403)
    assert.equal((await send('records/account', { title: 'Not allowed' }, first)).status, 403)
    const downgraded = external('external.lead', 'contact', tokens[first + 1])
    await provision(db, config, [...roster, contact, downgraded])
    assert.equal((await read()).status, 401)
    assert.equal((await send('records/' + request.id, null, first + 1)).status, 404)
    assert.equal((await ok('workspace', null, first + 1)).user.external.kind, 'contact')
  } finally {
    await provision(db, config, roster)
    tokens.splice(first, 2)
  }
})

test('Customer handler routes an employee chat to an opted-in desk and keeps the portal and studio scoped', async () => {
  const room = await ok('support', { title: 'Laptop setup', message: 'I need help docking.' }, 1)
  assert.equal((await send('support/' + room.id, null, 2)).status, 404)
  assert.equal((await send('support/capacity', { table: 'case', capacity: 3 }, 3)).status, 403)
  await ok('support/capacity', { table: 'incident', capacity: 1 }, 3)
  const routed = await ok('support/route', { table: 'incident' }, 3)
  assert.equal(routed.owner, 'desk')
  assert.equal(routed.id, room.id)
  const working = await ok('support/' + room.id, null, 3)
  await ok(
    'support/' + room.id,
    { version: working.version, action: 'send', message: 'Can we check the dock?' },
    3,
  )
  const reply = await ok('support/' + room.id, null, 1)
  assert.equal(reply.messages.at(-1).text, 'Can we check the dock?')
  await ok('support/' + room.id, { version: reply.version, action: 'end' }, 1)
  assert.equal((await send('specialists', null, 3)).status, 403)
  const profile = await ok('specialists', {
    version: 0,
    group: 'Service Desk',
    name: 'IT queue',
    starter: 'Show open incidents',
    instructions: 'Read only',
    tools: ['find'],
    actions: [],
    enabled: true,
  })
  assert.equal((await ok('agent', null, 1)).specialists.length, 0)
  assert.equal((await ok('agent', null, 3)).specialists[0].id, profile.id)
  const thread = await ok(
    'agent',
    {
      local: true,
      prompt: 'Show open incidents',
      specialist: { id: profile.id, version: profile.version },
    },
    3,
  )
  assert.ok(thread.messages[0].sources.some((r: any) => r.id === room.id))
})

test('Only an interactive admin manages users, grants, sessions and new keys across redeploys', async () => {
  const login = async (key: string) => {
    const res = await send('session', { key })
    assert.equal(res.status, 200)
    return { cookie: res.headers['Set-Cookie'].split(';')[0] }
  }
  const owner = await login(tokens[0])
  const employee = await login(tokens[1])
  const request = (body?: unknown, session = owner) => send('users', body, -1, session)
  const account = 'beta.desk'
  const profile = { role: 'employee', group: 'Operations' }
  const create = { account, action: 'create', revision: 0, profile }
  assert.equal((await request(undefined, employee)).status, 403)
  assert.equal((await request(create, employee)).status, 403)
  assert.equal((await send('users', create, 0)).status, 403)
  assert.equal((await request({ ...create, account: 'owner' })).status, 403)
  assert.equal((await request({ account: 'manager', action: 'suspend', revision: 1 })).status, 403)
  assert.equal((await request({ ...create, profile: { ...profile, role: 'agent' } })).status, 422)
  const added = await request(create)
  assert.equal(added.status, 200, added.data.error)
  assert.equal((await request(create)).status, 409)
  const first = await login(added.data.key)
  const inspect = () => request()
  const listed = await inspect()
  assert.equal(listed.data.find((u: any) => u.account === account).editable, true)
  assert.doesNotMatch(JSON.stringify(listed.data), /digest|subject|credential|"key"/)
  await migrateManaged(db, config)
  await provision(db, config, roster)
  assert.equal((await send('workspace', null, -1, first)).data.user.name, account)
  const edit = {
    account,
    action: 'update',
    revision: 1,
    profile: { role: 'agent', group: 'Service Desk', duties: ['service_desk'], models: ['task'] },
  }
  const changed = await request(edit)
  assert.equal(changed.status, 200, changed.data.error)
  assert.equal((await request(edit)).status, 409)
  assert.equal((await send('workspace', null, -1, first)).status, 401)
  const desk = await login(added.data.key)
  const user = (await send('workspace', null, -1, desk)).data.user
  assert.equal(user.role, 'agent')
  assert.deepEqual(user.duties, ['service_desk'])
  assert.deepEqual(user.models, ['task'])
  const reset = await request({ account, action: 'reset', revision: 2 })
  assert.equal(reset.status, 200)
  assert.equal((await send('session', { key: added.data.key })).status, 401)
  assert.equal((await send('workspace', null, -1, desk)).status, 401)
  const rotated = await login(reset.data.key)
  assert.equal((await request({ account, action: 'suspend', revision: 3 })).status, 200)
  await provision(db, config, roster)
  assert.equal((await send('workspace', null, -1, rotated)).status, 401)
  assert.equal((await send('session', { key: reset.data.key })).status, 401)
  assert.equal((await request({ account, action: 'reset', revision: 4 })).status, 409)
  const restored = await request({ account, action: 'reactivate', revision: 4 })
  assert.equal(restored.status, 200)
  await login(restored.data.key)
  assert.equal((await send('session', { key: reset.data.key })).status, 401)
  const events = await db.transaction((q) =>
    q('SELECT actor,verb FROM galactique_audit WHERE route=$1 ORDER BY id', ['users/' + account]),
  )
  assert.deepEqual(
    events.map((e) => e.verb),
    ['CREATE', 'UPDATE', 'RESET', 'SUSPEND', 'REACTIVATE'],
  )
  assert.ok(events.every((e) => e.actor === 'owner'))
  assert.equal((await send('users/activity', null, -1, employee)).status, 403)
  assert.equal((await send('users/activity', null, 0)).status, 403)
  const other = await login(tokens[1])
  const ended = await send('session/end-others', {}, -1, employee)
  assert.equal(ended.status, 200)
  assert.ok(ended.data.count >= 1)
  assert.equal((await send('workspace', null, -1, other)).status, 401)
  assert.equal((await send('workspace', null, -1, employee)).status, 200)
  const history = await send('users/activity', null, -1, owner)
  assert.equal(history.status, 200)
  assert.ok(history.data.length <= 100)
  assert.equal(history.data[0].verb, 'END_OTHERS')
  assert.equal(history.data[0].actor, 'sam')
  const resets = await send('users/activity?q=' + account + '&verb=RESET', null, -1, owner)
  assert.equal(resets.data[0].actor, 'owner')
  assert.equal(resets.data[0].route, 'users/' + account)
  assert.ok(
    history.data.some((row: any) => row.verb === 'REACTIVATE' && row.route === 'users/' + account),
  )
  for (const token of [added.data.key, reset.data.key, restored.data.key]) {
    assert.ok(!JSON.stringify(history.data).includes(token))
    assert.ok(!JSON.stringify(logs).includes(token))
  }
})

test('Admins can find and transfer open assignments after suspension without rewriting closed records', async () => {
  const login = await send('session', { key: tokens[0] })
  const session = { cookie: login.headers['Set-Cookie'].split(';')[0] }
  const account = 'outgoing.desk'
  const manage = (body?: unknown) => send('users', body, -1, session)
  const assignments = async () =>
    (await manage()).data.find((u: any) => u.account === account).assignments
  const created = await manage({
    action: 'create',
    revision: 0,
    account,
    profile: { role: 'agent', group: 'Service Desk', duties: ['service_desk'] },
  })
  assert.equal(created.status, 200)
  assert.deepEqual(await assignments(), {})
  const incident = await ok('records/incident', { title: 'Replace keyboard', owner: account })
  const article = await ok('records/knowledge', { title: 'Keyboard setup', owner: account })
  const closed = await ok('records/incident', { title: 'Old ticket', owner: account })
  await ok(
    'records/' + closed.id,
    { version: closed.version, cancel: true, note: 'Duplicate' },
    0,
    'PATCH',
  )
  assert.deepEqual(await assignments(), { incident: 1, knowledge: 1 })
  assert.equal((await manage({ action: 'suspend', account, revision: 1 })).status, 200)
  assert.deepEqual(await assignments(), { incident: 1, knowledge: 1 })
  const open = () => ok('query?owner=' + account + '&status=open')
  assert.equal((await open()).total, 2)
  const transfer = (r: typeof article, owner: string) => ({
    id: r.id,
    version: r.version,
    patch: { owner },
  })
  const attempt = await send('batch', [transfer(incident, 'desk'), transfer(article, 'desk')], 0)
  assert.equal(attempt.status, 422)
  assert.match(attempt.data.error, /eligible assignee/)
  assert.equal((await open()).total, 2)
  assert.equal((await send('batch', [transfer(incident, account)], 0)).status, 422)
  assert.equal(
    (await send('batch', [transfer(incident, 'desk'), transfer({ ...article, version: 0 }, 'owner')], 0))
      .status,
    409,
  )
  assert.equal((await open()).total, 2)
  await ok('batch', [transfer(incident, 'desk'), transfer(article, '')])
  assert.deepEqual(await assignments(), {})
  assert.equal((await open()).total, 0)
  assert.equal((await ok('records/' + incident.id, null, 3)).owner, 'desk')
  assert.equal((await ok('records/' + article.id)).owner, '')
  assert.equal((await ok('records/' + closed.id)).owner, account)
})

test('Account history includes explicit logout once, filters actors and pages by event ID', async () => {
  const login = async (key: string) => ({
    cookie: (await send('session', { key })).headers['Set-Cookie'].split(';')[0],
  })
  const admin = await login(tokens[0])
  const sam = await login(tokens[1])
  const history = (p: string) => send('users/activity?' + p, undefined, -1, admin)
  const before = (await history('q=sam&verb=LOGOUT')).data.length
  await send('session/end', {}, -1, sam)
  await send('session/end', {}, -1, sam)
  const logouts = (await history('q=SAM&verb=LOGOUT')).data
  assert.equal(logouts.length, before + 1)
  assert.equal(logouts[0].actor, 'sam')
  const [latest] = (await history('limit=1')).data
  const page = await history('limit=2&before=' + latest.id)
  assert.equal(page.data.length, 2)
  assert.ok(page.data.every((a: any) => BigInt(a.id) < BigInt(latest.id)))
  assert.equal((await history('before=invalid')).status, 422)
  assert.equal((await history('verb=NOT_REAL')).status, 422)
  assert.equal((await history('limit=101')).status, 422)
  assert.equal((await history('q=%25')).data.length, 0)
  assert.doesNotMatch(JSON.stringify(page.data), /digest|subject|credential|"key"/)
})
test('Self-service recovery verifies an active local account, invalidates earlier codes and sessions and never restores suspended accounts', async () => {
  const login = async (key: string) => ({
    cookie: (await send('session', { key })).headers['Set-Cookie'].split(';')[0],
  })
  const owner = await login(tokens[0])
  const account = 'recovery.worker'
  const manage = async (action: string, revision: number) =>
    send(
      'users',
      {
        account,
        action,
        revision,
        ...(action === 'create' ? { profile: { role: 'employee', group: 'Operations' } } : {}),
      },
      -1,
      owner,
    )
  const { key } = (await manage('create', 0)).data
  const session = await login(key)
  const issue = async (k = key, h = session) => send('recovery/enroll', { key: k }, -1, h)
  const redeem = async (code: string, a = account) => send('recovery/redeem', { account: a, code })
  assert.equal((await issue(tokens[0], owner)).status, 403)
  assert.equal((await issue(secret())).status, 403)
  const old = (await issue()).data.code
  const code = (await issue()).data.code
  assert.ok(code && old && code !== old)
  assert.equal((await redeem(old)).status, 403)
  assert.equal((await redeem(code, 'owner')).status, 403)
  const recovered = await redeem(code)
  assert.equal(recovered.status, 200)
  assert.equal((await redeem(code)).status, 403)
  assert.equal((await send('workspace', null, -1, session)).status, 401)
  assert.equal((await send('session', { key })).status, 401)
  const latest = recovered.data.key
  const h = await login(latest)
  const backup = (await issue(latest, h)).data.code
  await db.transaction((q) =>
    q(
      'UPDATE galactique_recovery SET expires=0 WHERE subject=(SELECT subject FROM galactique_principals WHERE account=$1)',
      [account],
    ),
  )
  assert.equal((await redeem(backup)).status, 403)
  const last = (await issue(latest, h)).data.code
  assert.equal((await manage('suspend', 2)).status, 200)
  assert.equal((await redeem(last)).status, 403)
  for (const privateValue of [key, latest, code, old, last])
    assert.ok(!JSON.stringify(logs).includes(privateValue))
})

test('Managed directory tracks a join, permission move, removal and return without reusing a session', async () => {
  const key = secret()
  const member = {
    account: 'custodian',
    subject: 'staff-468',
    group: 'Service Desk',
    role: 'agent',
    models: ['incident'],
    digest: digest(key),
  }
  const login = async (key: string) => ({
    cookie: (await send('session', { key })).headers['Set-Cookie'].split(';')[0],
  })
  const admin = await login(tokens[0])
  try {
    await provision(db, config, [...roster, member])
    const first = await login(key)
    assert.equal((await send('workspace', null, -1, first)).data.user.role, 'agent')
    const moved = { ...member, group: 'Operations', role: 'employee', models: undefined }
    await provision(db, config, [...roster, moved])
    await provision(db, config, [...roster, moved])
    assert.equal((await send('workspace', null, -1, first)).status, 401)
    const next = await login(key)
    assert.equal((await send('workspace', null, -1, next)).data.user.role, 'employee')
    await provision(db, config, roster)
    assert.equal((await send('workspace', null, -1, next)).status, 401)
    assert.equal((await send('session', { key })).status, 401)
    await assert.rejects(
      provision(db, config, [...roster, { ...member, subject: 'someone-else' }]),
      /permanent/,
    )
    await provision(db, config, [...roster, member])
    assert.equal((await send('workspace', null, -1, await login(key))).data.user.role, 'agent')
    assert.equal((await send('workspace', null, -1, next)).status, 401)
    const result = await send('users/activity?q=custodian', null, -1, admin)
    assert.deepEqual(
      result.data.filter((row: any) => row.route === 'users/custodian').map((row: any) => row.verb),
      ['RETURN', 'LEAVE', 'MOVE', 'JOIN'],
    )
  } finally {
    await provision(db, config, roster)
  }
})
test('Managed company requests rehearse the smoke import and recheck current access for file downloads', async () => {
  const sheet = {
    source: 'SMOKE',
    kind: 'channels',
    rows: [{ code: 'SHIFT', values: { name: 'Shift handover', days: '7' } }],
  }
  const route = 'company/import'
  assert.equal((await send(route, sheet)).status, 401)
  assert.equal((await send(route, sheet, 1)).status, 403)
  const preview = await ok(route, sheet)
  assert.equal(preview.rows[0].status, 'New')
  assert.equal((await ok('company?kind=channels')).items.length, 0)
  const commit = { ...sheet, signature: preview.signature }
  assert.equal((await ok(route, commit)).rows[0].status, 'New')
  assert.equal((await ok(route, commit)).rows[0].status, 'Matched')
  const write = (version: number, action: string, values: Record<string, string>) =>
    ok('company', {
      kind: 'channels',
      code: 'SHIFT',
      token: crypto.randomUUID(),
      version,
      action,
      values,
    })
  await write(1, 'post', {
    id: 'HANDOVER',
    title: 'Shift',
    type: 'Message',
    audience: 'Guests',
    text: 'Fictional shift content',
    bytes: btoa('Test payload'),
  })
  const path = 'company?kind=channels&code=SHIFT'
  assert.equal((await send(path, undefined, 1)).status, 404)
  await write(2, 'delegate', { name: 'sam', role: 'Guest' })
  const file = path + '&file=' + (await ok(path, undefined, 1)).detail.rows[0].file
  assert.equal(atob((await ok(file, undefined, 1)).bytes), 'Test payload')
  await write(3, 'revoke', { name: 'sam' })
  assert.equal((await send(file, undefined, 1)).status, 404)
  assert.doesNotMatch(JSON.stringify(logs), /Fictional shift content|Test payload/)
})

test('Beta impersonation is tab-scoped, revocable and audited under both identities', async (t) => {
  const runtime = await restricted(db)
  const beta = await customer({
    db: { ...runtime, close: async () => {} },
    config,
    allowImpersonation: true,
    log: (info) => logs.push(info),
  })
  t.after(() => beta.close())
  const login = async (index: number) => ({
    cookie: (await send('session', { key: tokens[index] })).headers['Set-Cookie'].split(';')[0],
  })
  const admin = await login(0),
    other = await login(0),
    employee = await login(1)
  const request = (
    path: string,
    body?: unknown,
    headers: Record<string, string> = admin,
    method?: string,
  ) => send(path, body, -1, headers, method, beta.server)
  assert.equal((await send('impersonation', { account: 'sam' }, -1, admin)).status, 403)
  assert.equal((await request('workspace')).data.canImpersonate, true)
  assert.equal((await request('workspace', null, employee)).data.canImpersonate, false)
  assert.equal((await request('impersonation', null, employee)).status, 403)
  const denied: Record<string, string>[] = [
    employee,
    { authorization: 'Bearer ' + tokens[0] },
    { ...admin, origin: '' },
  ]
  for (const headers of denied)
    assert.equal((await request('impersonation', { account: 'sam' }, headers)).status, 403)
  for (const account of ['owner', 'manager', 'unknown', 'recovery.worker'])
    assert.equal((await request('impersonation', { account })).status, 403)
  const start = async (account: string) => {
    const result = await request('impersonation', { account })
    assert.equal(result.status, 200, result.data.error)
    assert.deepEqual(Object.keys(result.data), ['id'])
    assert.ok(!result.headers['Set-Cookie'])
    return { ...admin, 'x-galactique-impersonation': result.data.id }
  }
  const asSam = await start('sam')
  const asDesk = await start('desk')
  for (const headers of [
    admin,
    { ...asSam, ...other },
    { ...asSam, ...employee },
    { ...asSam, 'x-galactique-impersonation': crypto.randomUUID() },
  ])
    assert.equal((await request('acting/workspace', null, headers)).status, 403)
  assert.equal((await request('workspace', null, asSam)).status, 403)
  const ws = (await request('acting/workspace', null, asSam)).data
  assert.equal(ws.user.name, 'sam')
  assert.equal(ws.impersonatedBy, 'owner')
  assert.equal(ws.canImpersonate, false)
  assert.equal(ws.canRecover, false)
  assert.deepEqual(
    ws.directory.map((p: any) => p.name),
    ['sam'],
  )
  assert.equal((await request('workspace')).data.user.name, 'owner')
  assert.equal((await request('acting/workspace', null, asDesk)).data.user.name, 'desk')
  for (const route of [
    'users',
    'users/activity',
    'operations',
    'session/end',
    'session/end-others',
    'recovery/enroll',
    'recovery/redeem',
    'impersonation',
    'impersonation/end',
  ])
    assert.equal((await request('acting/' + route, {}, asSam)).status, 403)
  assert.equal(
    (
      await request(
        'acting/records/incident',
        { title: 'Denied', fields: { Impact: 'Enterprise' } },
        asSam,
      )
    ).status,
    403,
  )
  const incident = await request('acting/records/incident', { title: 'Fictional tab issue' }, asSam)
  assert.equal(incident.status, 200)
  assert.equal(incident.data.requester, 'sam')
  assert.equal(
    (await request('acting/agent', { local: true, prompt: 'Show my leave balance' }, asSam)).status,
    200,
  )
  const id = asSam['x-galactique-impersonation']
  assert.equal((await request('impersonation/end', { id })).status, 200)
  assert.equal((await request('acting/records/incident', { title: 'Stale' }, asSam)).status, 403)
  assert.equal((await request('workspace', null, employee)).data.user.name, 'sam')
  const activity = (await request('users/activity?verb=ACTING&q=sam')).data
  assert.ok(activity.length >= 5)
  assert.ok(activity.every((row: any) => row.actor === 'sam' && row.administrator === 'owner'))
  assert.equal(activity.at(-1).verb, 'IMPERSONATE')
  assert.equal(activity[0].verb, 'END_IMPERSONATION')
  assert.ok(activity.some((row: any) => row.verb === 'POST' && row.route === 'records'))
  assert.ok(activity.some((row: any) => row.verb === 'plan' && row.route === 'agent'))
  assert.equal((await request('users/activity?verb=IMPERSONATE&q=owner')).data.length, 2)
  assert.doesNotMatch(
    JSON.stringify(activity),
    /Fictional tab issue|leave balance|digest|subject|session_hash/,
  )
  assert.ok(!JSON.stringify([logs, activity, ws]).includes(id))
  assert.equal((await request('session/end', {})).status, 200)
  assert.equal((await request('acting/workspace', null, asDesk)).status, 401)
  assert.equal(
    (await request('users/activity?verb=END_IMPERSONATION&q=desk', null, other)).data.length,
    1,
  )
})

test('Beta picker includes external participants and drops access when membership changes', async (t) => {
  const runtime = await restricted(db)
  const beta = await customer({
    db: { ...runtime, close: async () => {} },
    config,
    allowImpersonation: true,
    log: () => {},
  })
  t.after(() => beta.close())
  const admin = {
    cookie: (await send('session', { key: tokens[0] })).headers['Set-Cookie'].split(';')[0],
  }
  const request = (path: string, body?: unknown, headers: Record<string, string> = admin) =>
    send(path, body, -1, headers, undefined, beta.server)
  const guest = {
    account: 'demo.jules',
    subject: 'external-test',
    role: 'external',
    group: 'Personal',
    external: { kind: 'consumer' },
  }
  try {
    await provision(db, config, [...roster, guest])
    const list = (await request('impersonation')).data
    assert.ok(list.some((p: any) => p.name === 'demo.jules' && p.external.kind === 'consumer' && p.hint))
    assert.ok(list.every((p: any) => p.role !== 'admin' && p.name !== 'recovery.worker'))
    assert.doesNotMatch(JSON.stringify(list), /digest|subject|credential/)
    const { id } = (await request('impersonation', { account: 'demo.jules' })).data
    const asGuest = { ...admin, 'x-galactique-impersonation': id }
    assert.equal((await request('acting/workspace', null, asGuest)).data.user.external.kind, 'consumer')
    assert.equal((await request('acting/company', null, asGuest)).status, 403)
    await provision(db, config, roster)
    await provision(db, config, [...roster, guest])
    assert.equal((await request('acting/workspace', null, asGuest)).status, 403)
    assert.equal((await request('impersonation/end', { id })).status, 200)
    const account = 'suspended.member'
    const add = await request('users', {
      account,
      action: 'create',
      revision: 0,
      profile: { role: 'employee', group: 'Operations' },
    })
    assert.equal(add.status, 200)
    const session = (await request('impersonation', { account })).data
    assert.equal(
      (await request('acting/workspace', null, { ...admin, 'x-galactique-impersonation': session.id }))
        .data.canRecover,
      false,
    )
    assert.equal((await request('users', { account, action: 'suspend', revision: 1 })).status, 200)
    assert.equal(
      (await request('acting/workspace', null, { ...admin, 'x-galactique-impersonation': session.id }))
        .status,
      403,
    )
    assert.equal((await request('impersonation', { account })).status, 403)
  } finally {
    await provision(db, config, roster)
  }
})

test('Scheduled team snapshots run once under current owner grants and stop after suspension', async (t) => {
  const owner = await connection('memory://')
  await migrateManaged(owner, config)
  await provision(owner, config, roster)
  const runtime = await restricted(owner)
  const teamApp = await customer({ db: runtime, config, log: () => {} })
  t.after(() => teamApp.close())
  const address = 'company?team=1&kind=channels&code=RUN'
  const get = async (actor = 3) => send(address, undefined, actor, {}, 'GET', teamApp.server)
  let version = 0
  const write = async (action: string, values: Record<string, string>) => {
    const r = await send(
      address,
      { action, values, kind: 'channels', code: 'RUN', token: crypto.randomUUID(), version },
      3,
      {},
      'POST',
      teamApp.server,
    )
    assert.equal(r.status, 200, JSON.stringify(r.data))
    version = r.data.version
  }
  await write('start', { name: 'Dispatch', days: '365' })
  await write('post', { id: 'DOCK', title: 'Hours', type: 'Message', text: 'Delay', audience: 'Team' })
  await write('task', { item: 'DOCK', title: 'Check shipment' })
  for (const to of ['In progress', 'Completed']) {
    const { id, version } = (await get()).data.items[0].task
    await write('advance', { task: id, version: String(version), to })
  }
  await write('metric', { name: 'Dispatch', schedule: 'On' })
  const today = new Date()
  const next = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)
  const late = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 2, 1)
  await work(runtime, config, late)
  await work(runtime, config, late + 1000)
  const after = (await get()).data
  assert.equal(after.reports.length, 1)
  assert.equal(after.reports[0].tasks.length, 1)
  assert.equal(after.reports[0].by, '@worker')
  assert.equal(after.reports[0].month, today.toISOString().slice(0, 7))
  await work(runtime, config, late + 4000000)
  await work(runtime, config, late + 8000000)
  const catchup = (await get()).data.reports
  assert.equal(catchup.length, 2)
  assert.equal(catchup[1].month, new Date(next).toISOString().slice(0, 7))
  assert.deepEqual(catchup[1].tasks, [])
  await provision(
    owner,
    config,
    roster.filter((p) => p.account !== 'desk'),
  )
  await work(runtime, config, Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 3, 1))
  const actions = await runtime.transaction((q) =>
    q("SELECT actor FROM galactique_company_actions WHERE action='monthly report'"),
  )
  assert.deepEqual(actions, [{ actor: '@worker' }, { actor: '@worker' }])
})
