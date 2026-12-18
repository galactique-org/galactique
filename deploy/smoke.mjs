// CI only. Run inside the disposable application container with the test key on stdin.
import { request } from 'node:http'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const key = readFileSync(0, 'utf8').trim()
const origin = 'https://ci.example.org'
const send = (path, body, method = body ? 'POST' : 'GET', headers = {}, auth = true) =>
  new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: '127.0.0.1',
        port: 4310,
        path,
        method,
        headers: {
          origin,
          host: 'ci.example.org',
          'content-type': 'application/json',
          ...(auth ? { authorization: 'Bearer ' + key } : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = ''
        res.on('data', (b) => (raw += b.toString()))
        res.on('end', () =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: res.headers['content-type']?.includes('application/json') ? JSON.parse(raw) : raw,
          }),
        )
      },
    )
    req.on('error', reject)
    req.end(body ? JSON.stringify(body) : undefined)
  })
const ok = async (...args) => {
  const r = await send(...args)
  assert.equal(r.status, 200, 'Unexpected HTTP ' + r.status + ' from ' + args[0])
  return r.body
}
assert.match(await ok('/'), /id="root"/)
assert.equal((await send('/api/workspace', null, 'GET', {}, false)).status, 401)
const session = await send('/api/session', { key }, 'POST', {}, false)
assert.equal(session.status, 200)
const cookie = session.headers['set-cookie'][0].split(';')[0]
assert.equal((await ok('/api/workspace', null, 'GET', { cookie }, false)).user.name, 'admin')
assert.equal((await ok('/api/operations')).agentConfigured, false)
const sheet = {
  source: 'SMOKE',
  kind: 'channels',
  rows: [{ code: 'SHIFT', values: { name: 'Shift handover', days: '7' } }],
}
const preview = await ok('/api/company/import', sheet)
assert.equal(preview.rows[0].status, 'New')
assert.equal((await ok('/api/company?kind=channels')).items.length, 0)
const confirmedSheet = { ...sheet, signature: preview.signature }
assert.equal((await ok('/api/company/import', confirmedSheet)).rows[0].status, 'New')
assert.equal((await ok('/api/company/import', confirmedSheet)).rows[0].status, 'Matched')
assert.equal((await ok('/api/company?kind=channels&code=SHIFT')).detail.version, 1)
const path = '/api/records/incident'
const report = () =>
  ok(path, { title: 'Continuity check' }, 'POST', { 'idempotency-key': 'smoke-test-transaction-001' })
const [first, replay] = await Promise.all([report(), report()])
assert.equal(first.id, replay.id)
const edits = await Promise.all(
  ['Left', 'Right'].map((note) =>
    send('/api/records/' + first.id, { version: first.version, note }, 'PATCH'),
  ),
)
assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409])
const proposal = await ok('/api/agent', { prompt: 'Report an issue with the printer', local: true })
const apply = () => send('/api/agent/' + proposal.id, { action: 'apply', version: proposal.version })
assert.deepEqual((await Promise.all([apply(), apply()])).map((r) => r.status).sort(), [200, 409])
assert.equal((await ok('/api/query?table=incident')).total, 2)
console.log('PostgreSQL HTTP sessions, concurrent edits, retries and agent confirmations passed.')
const profile = await ok('/api/specialists', {
  name: 'Queue briefing',
  group: 'Operations',
  version: 0,
  tools: ['find'],
  actions: [],
  instructions: 'Review visible incidents',
  starter: 'Show open incidents',
  enabled: true,
})
const proposalRead = await ok('/api/agent', {
  prompt: profile.starter,
  local: true,
  specialist: { id: profile.id, version: profile.version },
})
assert.equal(proposalRead.messages[0].status, 'answered')
assert.equal(proposalRead.messages[0].sources.length, 2)
const revisions = await Promise.all(
  ['First', 'Second'].map((name) => send('/api/specialists', { ...profile, name })),
)
assert.deepEqual(revisions.map((r) => r.status).sort(), [200, 409])
assert.equal(
  (
    await send('/api/agent', {
      prompt: profile.starter,
      local: true,
      specialist: { id: profile.id, version: profile.version },
    })
  ).status,
  409,
)
console.log('Read-only specialist, concurrent publication and stale revision checks passed.')
const manage = (body) => send('/api/users', body, 'POST', { cookie }, false)
const account = 'example.user'
const createUser = {
  action: 'create',
  account,
  revision: 0,
  profile: { role: 'agent', group: 'Service Desk', duties: ['service_desk'] },
}
const additions = await Promise.all([manage(createUser), manage(createUser)])
assert.deepEqual(additions.map((r) => r.status).sort(), [200, 409])
const userKey = additions.find((r) => r.status === 200).body.key
const login = await send('/api/session', { key: userKey }, 'POST', {}, false)
assert.equal(login.status, 200)
const userCookie = login.headers['set-cookie'][0].split(';')[0]
// The ordinary customer stack must never opt in to beta impersonation.
assert.equal((await send('/api/impersonation', { account }, 'POST', { cookie }, false)).status, 403)
assert.equal((await send('/api/users', null, 'GET', { cookie: userCookie }, false)).status, 403)
assert.equal((await manage({ action: 'suspend', account: 'admin', revision: 1 })).status, 403)
const reset = () => manage({ action: 'reset', account, revision: 1 })
const changes = await Promise.all([reset(), reset()])
assert.deepEqual(changes.map((r) => r.status).sort(), [200, 409])
assert.equal((await send('/api/workspace', null, 'GET', { cookie: userCookie }, false)).status, 401)
assert.equal((await send('/api/session', { key: userKey }, 'POST', {}, false)).status, 401)
console.log('User creation, role enforcement, concurrent key rotation and session revocation passed.')
// Race a one-time credential in the disposable database. Keep all keys out of logs.
const fresh = changes.find((r) => r.status === 200).body.key
const local = await send('/api/session', { key: fresh }, 'POST', {}, false)
assert.equal(local.status, 200)
const enrollmentCookie = local.headers['set-cookie'][0].split(';')[0]
const enrollment = await ok(
  '/api/recovery/enroll',
  { key: fresh },
  'POST',
  { cookie: enrollmentCookie },
  false,
)
const redeem = () => send('/api/recovery/redeem', { account, code: enrollment.code }, 'POST', {}, false)
const redeemed = await Promise.all([redeem(), redeem()])
assert.deepEqual(redeemed.map((r) => r.status).sort(), [200, 403])
assert.equal(
  (await send('/api/workspace', null, 'GET', { cookie: enrollmentCookie }, false)).status,
  401,
)
assert.equal((await send('/api/session', { key: fresh }, 'POST', {}, false)).status, 401)
assert.equal(
  (
    await send(
      '/api/session',
      { key: redeemed.find((r) => r.status === 200).body.key },
      'POST',
      {},
      false,
    )
  ).status,
  200,
)
const publishArticles = (source) =>
  send('/api/library', {
    version: 0,
    source,
    pages: [
      {
        id: 'demo',
        title: 'Handoff',
        body: 'Example',
        link: 'https://example.org/handbook',
        audience: 'Staff',
      },
    ],
  })
const snapshots = await Promise.all([publishArticles('A'), publishArticles('B')])
assert.deepEqual(snapshots.map((r) => r.status).sort(), [200, 409])
assert.equal((await ok('/api/library')).source, snapshots.find((r) => r.status === 200).body.source)
console.log(
  'Concurrent recovery consumed one code once. Concurrent article replacement accepted one revision.',
)
const assignments = async () =>
  (await ok('/api/users', null, 'GET', { cookie }, false)).find((u) => u.account === account).assignments
assert.deepEqual(await assignments(), {})
const tickets = (await ok('/api/query?table=incident')).rows
await ok(
  '/api/batch',
  tickets.map(({ id, version }) => ({ id, version, patch: { owner: account } })),
)
assert.deepEqual(await assignments(), { incident: 2 })
console.log('Batch ownership and the admin assignment counts agree.')
const advance = (r, to) => ok('/api/records/' + r.id, { version: r.version, to }, 'PATCH')
const hardware = await ok('/api/records/asset', {
  title: 'Loan device',
  fields: { 'Assigned to': 'admin', 'Serial number': 'DEMO-24' },
})
const device = await advance(await advance(hardware, 'In stock'), 'In use')
const pending = await ok('/api/equipment', { id: device.id, version: device.version, action: 'request' })
assert.equal((await ok('/api/equipment')).rows[0].status, 'Pending')
const confirm = () =>
  send('/api/equipment', { id: pending.id, version: pending.version, action: 'confirm' })
assert.deepEqual((await Promise.all([confirm(), confirm()])).map((r) => r.status).sort(), [200, 409])
const job = await ok('/api/records/workplace', { title: 'Return badge' })
const done = await advance(await advance(job, 'In progress'), 'Completed')
const rate = () =>
  send('/api/service-feedback', { id: done.id, version: done.version, score: 4, topic: 'Speed' })
assert.deepEqual((await Promise.all([rate(), rate()])).map((r) => r.status).sort(), [200, 409])
assert.equal((await ok('/api/service-feedback')).results[0].average, 4)
console.log('Concurrent equipment and service feedback responses accepted once.')
