import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { customer, work } from '../server/customer.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { connection } from '../server/storage.ts'
import { restricted, signedIn } from './restricted.ts'
import { secret, digest } from '../server/access.ts'
import { betaDomain } from '../shared/brand.ts'
import { operatorDomain, basePrice, validCompanyName } from '../shared/hosting.ts'

const beta = betaDomain,
  ops = operatorDomain
const form = {
  company: 'North Works',
  slug: 'north-works',
  purpose: 'Try approvals across teams',
  email: 'admin@example.org',
}
const report = {
  month: '2026-12',
  requests: 0,
  input: 0,
  output: 0,
  missing: 0,
  backup: Date.now(),
  release: 'a'.repeat(64),
}
test('An approved company has a unique address and a fenced operator-only job, never a shared identity', async () => {
  for (const name of [
    'admin',
    'beta',
    'api',
    'www',
    'mail',
    'xn--box',
    '1box',
    'bad-',
    '-abc',
    'foo.bar',
    'test_abc',
    'a'.repeat(31),
  ])
    assert.equal(validCompanyName(name), false, name)
  const db = await connection('memory://')
  const origin = 'https://' + beta
  const config = { origin, issuer: origin, tenant: 'beta', audience: 'demo' }
  const key = secret(),
    other = secret()
  await migrateManaged(db, config)
  await migrateManaged(db, config)
  await provision(db, config, [
    { subject: 'owner', account: 'admin', role: 'admin', group: 'Operations', digest: digest(key) },
    {
      subject: 'another',
      account: 'another',
      role: 'admin',
      group: 'Operations',
      digest: digest(other),
    },
  ])
  const legacy = secret()
  await db.transaction((q) =>
    q("INSERT INTO galactique_sessions(digest,subject,credential,expires) VALUES($1,'owner',$2,$3)", [
      digest(legacy),
      digest(key),
      Date.now() + 60000,
    ]),
  )
  await migrateManaged(db, config)
  assert.equal(
    (await db.transaction((q) => q("SELECT 1 FROM galactique_sessions WHERE subject='owner'"))).length,
    0,
  )
  const runtime = await restricted(db)
  const workerToken = randomBytes(32).toString('hex')
  const ownerAuth = { workerDigest: digest(workerToken) }
  const app = await customer({ ownerAuth, db: runtime, config, allowImpersonation: true, log: () => {} })
  let ip = 1
  async function send(
    host: string,
    path: string,
    body?: unknown,
    cookie = '',
    extra: Record<string, string> = {},
  ) {
    const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), {
      url: '/api/' + path,
      method: body ? 'POST' : 'GET',
      headers: {
        host,
        ...(cookie ? { cookie } : {}),
        ...(extra.authorization ? {} : { origin: 'https://' + host }),
        'content-type': 'application/json',
        'x-real-ip': '192.0.2.' + ip++,
        ...extra,
      },
    })
    return new Promise<{ status: number; data: any; cookie: string }>((resolve) => {
      let saved = ''
      app.server.emit('request', req, {
        statusCode: 200,
        setHeader(k: string, v: string) {
          if (k === 'Set-Cookie') saved = v.split(';')[0]
        },
        end(data: string) {
          resolve({ data: JSON.parse(data), status: this.statusCode, cookie: saved })
        },
      })
    })
  }
  try {
    const submit = (body: unknown, extra = {}) => send(beta, 'instance-request', body, '', extra)
    assert.equal((await submit(form, { origin: 'null' })).status, 403)
    assert.equal((await submit({ ...form, slug: 'admin' })).status, 422)
    assert.equal((await submit({ ...form, verified: true })).status, 422)
    const sameIp = { 'x-real-ip': '198.51.100.1' }
    assert.deepEqual((await submit(form, sameIp)).data, { ok: true })
    assert.deepEqual((await submit({ ...form, slug: 'NORTH-WORKS' }, sameIp)).data, { ok: true })
    assert.equal((await submit(form, sameIp)).status, 429)
    for (const h of [ops, beta]) {
      assert.equal((await send(h, 'session', { key })).status, 403)
      assert.equal((await send(h, 'session', { key: other })).status, 403)
      assert.equal(
        (await send(h, 'passkeys/options', { email: form.email, invite: secret() })).status,
        403,
      )
      assert.equal(
        (
          await send(h, 'passkeys/options', { email: form.email }, '', {
            origin: 'https://other.example.org',
          })
        ).status,
        403,
      )
    }
    assert.equal((await send(beta, 'recovery/redeem', {})).status, 403)
    for (const token of [key, other, workerToken]) {
      assert.equal(
        (await send(beta, 'workspace', undefined, '', { authorization: 'Bearer ' + token })).status,
        403,
      )
      assert.equal(
        (await send(ops, 'hosting', undefined, '', { authorization: 'Bearer ' + token })).status,
        403,
      )
    }
    // A prior beta administrator and an unclaimed invitation have no implicit
    // access. A tester with an admin role still cannot grant more test access.
    const pending = secret()
    await db.transaction((q) =>
      q(
        `INSERT INTO galactique_passkey_invites(subject,email,binding,ticket,origin,expires)
      SELECT subject,'another@example.org',digest,$1,$2,$3 FROM galactique_logins WHERE subject='another'`,
        [digest(pending), origin, Date.now() + 60000],
      ),
    )
    assert.equal(
      (await send(beta, 'passkeys/options', { email: 'another@example.org', invite: pending })).status,
      403,
    )
    const otherSession = await signedIn(db, 'another')
    assert.equal((await send(beta, 'workspace', undefined, otherSession)).status, 401)
    await db.transaction((q) =>
      q("UPDATE galactique_passkeys SET internal_tester=true WHERE subject='another'"),
    )
    assert.equal((await send(beta, 'workspace', undefined, otherSession)).status, 200)
    assert.equal(
      (
        await send(
          beta,
          'users',
          {
            action: 'create',
            email: 'new@example.org',
            profile: { role: 'admin', group: 'Operations' },
            account: 'tester',
            revision: 0,
          },
          otherSession,
        )
      ).status,
      403,
    )
    assert.equal(
      (await send(ops, 'hosting', undefined, await signedIn(db, 'another', true))).status,
      401,
    )
    const owner = await signedIn(db, 'owner', true)
    const betaCookie = await signedIn(db, 'owner')
    assert.equal((await send(ops, 'hosting', undefined, betaCookie)).status, 401)
    assert.equal((await send(ops, 'hosting')).status, 401)
    assert.equal(
      (
        await send(ops, 'hosting', undefined, owner, {
          'x-galactique-impersonation': crypto.randomUUID(),
        })
      ).status,
      403,
    )
    assert.equal((await send(beta, 'workspace', undefined, owner)).status, 401)
    assert.equal((await send(beta, 'hosting', undefined, betaCookie)).status, 404)
    assert.equal((await send(ops, 'users', undefined, owner)).status, 404)
    assert.equal((await send(ops, 'jobs', undefined, owner)).status, 403)
    const queue = async () => (await send(ops, 'hosting', undefined, owner)).data
    const action = (cmd: unknown) => send(ops, 'hosting', cmd, owner)
    const job = (cmd?: unknown, token = workerToken) =>
      send(ops, 'jobs', cmd, '', { authorization: 'Bearer ' + token })
    const list = await queue()
    assert.equal(list.instances.length, 1)
    const id = list.instances[0].id
    const approval = {
      id,
      slug: form.slug,
      action: 'approve',
      verified: true,
      price: basePrice,
      version: 0,
    }
    assert.equal((await action({ ...approval, verified: false })).status, 422)
    assert.equal((await action({ ...approval, price: 1 })).status, 422)
    assert.equal((await send(ops, 'hosting', approval, owner, { origin })).status, 403)
    assert.equal((await job(undefined, key)).status, 403)
    assert.equal((await job(undefined, other)).status, 403)
    assert.deepEqual((await job()).data, [])
    assert.equal((await action(approval)).data.state, 'queued')
    assert.equal((await action(approval)).status, 409)
    assert.deepEqual((await job()).data, [{ id, version: 1, slug: form.slug, job: 'provision' }])
    assert.equal((await action({ id, action: 'claim', version: 1 })).status, 422)
    const claim = { id, action: 'claim', version: 1 }
    const claimed = (await job(claim)).data
    assert.equal(claimed.state, 'running')
    assert.equal(claimed.email, form.email.toLowerCase())
    assert.equal((await job(claim)).status, 409)
    assert.equal((await job({ id, version: 2, action: 'failed' })).data.state, 'failed')
    assert.equal(
      (await action({ id, version: 3, slug: form.slug, action: 'retry' })).data.state,
      'queued',
    )
    assert.equal((await job({ ...claim, version: 4 })).data.state, 'running')
    assert.equal((await job({ id, version: 2, action: 'complete', report })).status, 409)
    assert.equal((await job({ id, version: 5, action: 'complete', report })).data.state, 'ready')
    assert.equal((await action({ id, version: 6, slug: form.slug, action: 'delivered' })).status, 200)
    assert.equal(
      (await action({ id, version: 7, action: 'cost', month: report.month, hosting: 700, ai: 42 }))
        .status,
      200,
    )
    const ready = await queue()
    assert.equal(ready.instances[0].purpose, '')
    assert.equal(ready.instances[0].delivered, true)
    assert.equal(ready.costs[0].ai, 42)
    assert.ok(ready.events.length >= 8)
    assert.equal((await submit({ ...form, email: 'second@example.org' })).status, 200)
    const rival = (await queue()).instances.find((x: any) => x.state === 'pending')
    assert.equal((await action({ ...approval, id: rival.id })).status, 409)
    assert.equal(
      (await action({ id: rival.id, version: 0, slug: rival.slug, action: 'decline' })).status,
      200,
    )
    let version = 8
    for (const [actionName, expected] of [
      ['suspend', 'suspended'],
      ['resume', 'ready'],
      ['drill', 'ready'],
      ['upgrade', 'ready'],
      ['suspend', 'suspended'],
      ['retire', 'archived'],
    ]) {
      assert.equal(
        (await action({ id, version: version++, slug: form.slug, action: actionName })).data.state,
        'queued',
      )
      assert.equal((await job({ ...claim, version: version++ })).data.state, 'running')
      assert.equal(
        (await job({ id, version: version++, action: 'complete', report })).data.state,
        expected,
      )
    }
    assert.equal((await action({ id, version, slug: form.slug, action: 'resume' })).status, 409)
    await submit({ ...form, slug: 'expires' })
    await db.transaction((q) => q("UPDATE galactique_hosting SET created=1 WHERE state='pending'"))
    await work(runtime, config)
    assert.equal((await queue()).instances.length, 1)
    assert.equal((await db.transaction((q) => q('SELECT * FROM galactique_principals'))).length, 2)
    assert.equal((await db.transaction((q) => q('SELECT * FROM galactique_trial_usage'))).length, 0)
  } finally {
    await app.close()
  }
})
