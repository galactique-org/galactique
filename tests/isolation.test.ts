import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connection, database } from '../server/storage.ts'
import { provision, migrateManaged } from '../server/directory.ts'
import { restricted } from './restricted.ts'
import { dispatch } from '../server/router.ts'
import { people } from '../shared/model.ts'
import { populate } from '../server/sample.ts'
import { calendar } from '../shared/calendar.ts'
import type { Item } from '../shared/model.ts'
import { boot } from '../server/http.ts'
import { digest, secret } from '../server/access.ts'
import { Readable } from 'node:stream'
const url = (path: string) => new URL('/api/' + path, 'https://example.org')

test('Calendar preview creates a private UTC event without copying form content or injecting recipients', () => {
  const record = {
    id: 'VIS101',
    fields: {
      Start: '2027-03-14T01:30',
      End: '2027-03-14T02:30',
      Location: 'Sensitive\r\nATTENDEE:someone',
    },
    title: 'Sensitive',
  } as unknown as Item
  const text = calendar(record)
  assert.match(text, /PRODID:-\/\/Galactique\/\/Scheduled work\/\/EN\r\n/)
  assert.match(text, /UID:[\w-]+@galactique\.org\r\n/)
  assert.match(text, /SUMMARY:Galactique · VIS101\r\n/)
  assert.match(text, /DTSTART:20270314T013000Z\r\nDTEND:20270314T023000Z/)
  assert.doesNotMatch(text, /Sensitive|ATTENDEE/)
  assert.throws(() => calendar({ ...record, ended: 1 }))
})
test('Sandbox export is bounded and only imports synthetic content. Access expires even for a valid key.', async () => {
  const live = await database('memory://')
  let data: import('../server/sample.ts').Template
  try {
    const call = (p: string, body?: object, person = 0) =>
      dispatch(live, people[person], url(p), body ? 'POST' : 'GET', body)
    await call('records/task', { title: 'Private source title', priority: 2 })
    await call('records/incident', { title: 'Internal', priority: 4 })
    await assert.rejects(call('sample-template', undefined, 2))
    data = await call('sample-template')
    assert.deepEqual(data, {
      format: 'galactique-sample-1',
      tasks: [0, 1, 0, 0],
      incidents: [0, 0, 0, 1],
    })
    await assert.rejects(
      live.transaction((q) => populate(q, data)),
      /fresh/,
    )
    await assert.rejects(live.transaction((q) => populate(q, { ...data, name: 'raw content' })))
  } finally {
    await live.close()
  }
  const token = secret(),
    policy = { data, expires: Date.now() + 300000 }
  const app = await boot(
    'memory://',
    false,
    false,
    [{ workspace: 'sandbox', person: people[0].name, digest: digest(token) }],
    undefined,
    policy,
  )
  function get(key: string) {
    return new Promise<{ status: number; data: any }>((resolve) => {
      const req = Object.assign(Readable.from([]), {
        headers: { host: '127.0.0.1', authorization: 'Bearer ' + key },
        method: 'GET',
        url: '/api/query?table=task',
      })
      const res = {
        statusCode: 200,
        setHeader() {},
        end(value: string) {
          resolve({ status: this.statusCode, data: JSON.parse(value) })
        },
      }
      app.server.emit('request', req, res)
    })
  }
  try {
    assert.equal((await get('wrong')).status, 401)
    const response = await get(token)
    assert.equal(response.data.rows[0].title, 'Sample task P2 · 1')
    policy.expires = 0
    assert.equal((await get(token)).status, 410)
  } finally {
    await app.close()
  }
})
test('Business units on distinct managed databases isolate portfolio data, identities, exports, planning and linked references', async () => {
  async function unit(tenant: string) {
    const binding = { tenant, issuer: 'https://example.org', audience: 'portfolio' }
    const db = await connection('memory://')
    await migrateManaged(db, binding)
    await provision(db, binding, [
      { account: 'lead', subject: 'same-id', role: 'admin', group: 'Operations' },
    ])
    const runtime = await restricted(db)
    const api = (path: string, body?: object, other = tenant, method = body ? 'POST' : 'GET') =>
      dispatch(
        runtime,
        { ...binding, tenant: other, subject: 'same-id', request: crypto.randomUUID() },
        url(path),
        method,
        body,
      )
    return { db, api }
  }
  const a = await unit('north'),
    b = await unit('south')
  try {
    const goal = await a.api('records/goal', { title: 'North confidential' })
    await a.api('records/' + goal.id, { version: goal.version, to: 'Active' }, 'north', 'PATCH')
    await b.api('records/goal', { title: 'South only' })
    const project = await a.api('records/project', {
      title: 'North restricted',
      fields: { Goal: goal.id },
    })
    await assert.rejects(b.api('workspace', undefined, 'north'), /binding/)
    assert.equal((await a.api('planning')).goals[0].title, 'North confidential')
    assert.equal((await b.api('planning')).goals.length, 0)
    for (const endpoint of [
      'workspace',
      'query?table=goal',
      'query?table=project',
      'metrics?table=project',
      'planning',
      'stream',
    ]) {
      const result = await b.api(endpoint)
      assert.doesNotMatch(JSON.stringify(result), /North confidential|North restricted/)
    }
    await assert.rejects(b.api('records/' + project.id))
    await assert.rejects(b.api('records/project_task', { title: 'Bad reference', parent: project.id }))
  } finally {
    await a.db.close()
    await b.db.close()
  }
})
