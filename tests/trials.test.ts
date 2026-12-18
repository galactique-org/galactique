import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { customer, work } from '../server/customer.ts'
import { connection } from '../server/storage.ts'
import { restricted } from './restricted.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { allowance, reserveCall } from '../server/ai-limit.ts'
import { secret, digest } from '../server/access.ts'
import { openAI } from '../server/openai.ts'
import { betaDomain } from '../shared/brand.ts'
import { deployment } from '../server/customer-auth.ts'

const origin = 'https://' + betaDomain
const config = deployment.parse({ tenant: 'beta', origin, issuer: origin, audience: 'demo' })
test('Public requests need personal review, grant only employee access and cannot bypass the trial caps', async () => {
  const owner = await connection('memory://')
  await migrateManaged(owner, config)
  const key = secret()
  await provision(owner, config, [
    { subject: 'operator', role: 'admin', account: 'admin', group: 'Operations', digest: digest(key) },
  ])
  const db = await restricted(owner)
  let calls = 0
  const brain = openAI('test-only', 'mock', async (_, req) => {
    const body = JSON.parse(String(req!.body))
    assert.equal(body.max_output_tokens, 1200)
    ++calls
    return Response.json({
      usage:
        calls % 3 === 1
          ? undefined
          : { input_tokens: 100, input_tokens_details: { cached_tokens: 30 }, output_tokens: 10 },
      status: 'completed',
      output:
        body.tool_choice === 'none'
          ? [
              {
                type: 'message',
                content: [{ type: 'output_text', text: JSON.stringify({ answer: 'Ready', steps: [] }) }],
              },
            ]
          : [
              {
                type: 'function_call',
                name: 'lookup',
                call_id: 'id' + calls,
                arguments: JSON.stringify({ operation: 'attention', args: '{}' }),
              },
            ],
    })
  })
  const app = await customer({ db, config, brain, allowImpersonation: true, log: () => {} })
  async function send(path: string, body?: unknown, cookie = '', source = origin, extra = {}) {
    const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), {
      url: '/api/' + path,
      method: body ? 'POST' : 'GET',
      headers: {
        host: betaDomain,
        origin: source,
        'content-type': 'application/json',
        cookie,
        'x-real-ip': '192.0.2.1',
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
    const form = { email: 'visitor@example.org', purpose: 'Try a request' }
    assert.equal((await send('trial-request', form, '', 'null')).status, 403)
    assert.equal((await send('trial-request', form)).status, 200)
    assert.equal((await send('trial-request', form)).status, 200)
    assert.equal((await send('trial-request', form)).status, 429)
    assert.equal((await send('trial-requests')).status, 401)
    assert.equal((await send('agent', { prompt: 'Hello' })).status, 401)
    const admin = (await send('session', { key })).cookie
    const queue = async () => (await send('trial-requests', undefined, admin)).data
    const list = await queue()
    assert.equal(list.length, 1)
    assert.equal(list[0].email, form.email)
    const approve = { id: list[0].id, approve: true }
    const decision = await send('trial-requests', approve, admin)
    assert.equal(decision.status, 200)
    assert.equal((await send('trial-requests', approve, admin)).status, 409)
    assert.equal((await queue()).length, 0)
    const employee = (await send('session', { key: decision.data.key })).cookie
    assert.equal((await send('workspace', undefined, employee)).data.user.role, 'employee')
    assert.equal((await send('trial-requests', undefined, employee)).status, 403)
    assert.equal((await send('users', undefined, employee)).status, 403)
    const acting = await send('impersonation', { account: decision.data.account }, admin)
    const headers = { 'x-galactique-impersonation': acting.data.id }
    assert.equal((await send('acting/trial-requests', undefined, admin, origin, headers)).status, 403)
    assert.equal((await send('acting/agent', undefined, admin, origin, headers)).data.connected, false)
    const prompt = { prompt: 'How is my queue?' }
    for (let i = 0; i < 5; i++) assert.equal((await send('agent', prompt, employee)).status, 200)
    assert.equal(calls, 15)
    assert.equal((await send('agent', prompt, employee)).status, 429)
    assert.equal((await send('agent', { ...prompt, local: true }, employee)).status, 200)
    assert.equal(calls, 15)
    assert.deepEqual((await send('agent', undefined, employee)).data.remaining, {
      monthly: 20,
      personal: 0,
    })
    const stats = async () => (await send('specialists', undefined, admin)).data
    assert.equal((await send('specialists', undefined, employee)).status, 403)
    const metered = (await stats()).monthly
    assert.deepEqual(metered, [
      {
        model: 'mock',
        month: new Date().toISOString().slice(0, 7),
        requests: 15,
        input: 1000,
        cached: 300,
        output: 100,
        missing: 5,
      },
    ])
    await db.transaction((q) => q('DELETE FROM galactique_threads'))
    assert.deepEqual((await stats()).usage, [])
    assert.deepEqual((await stats()).monthly, metered)
    const month = Date.UTC(2030, 5, 1)
    const reserve = (id: number) => db.transaction((q) => allowance(q, String(id), true, month))
    const results = await Promise.allSettled(Array.from({ length: 27 }, (_, i) => reserve(i)))
    assert.equal(results.filter((x) => x.status === 'fulfilled').length, 25)
    for (let i = 0; i < 75; i++) await db.transaction((q) => reserveCall(q, month))
    await assert.rejects(
      db.transaction((q) => reserveCall(q, month)),
      /Monthly provider/,
    )
    await work(db, config, month + 86400000)
    await assert.rejects(reserve(30), /shared monthly/)
    const next = Date.UTC(2030, 6, 1)
    assert.deepEqual(await db.transaction((q) => allowance(q, '0', false, next)), {
      personal: 4,
      monthly: 25,
    })
    await db.transaction((q) => reserveCall(q, next))
  } finally {
    await app.close()
  }
})
