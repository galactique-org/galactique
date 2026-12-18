import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { digest, secret } from '../server/access.ts'
import { boot } from '../server/http.ts'

test('HTTP interface validates requests, returns records, preserves edits and filters access', async () => {
  const { server, close } = await boot('memory://', false)
  try {
    const send = client(server)
    assert.equal((await send('/api/workspace', undefined, { host: 'unrecognized.test' })).status, 403)
    assert.equal(
      (await send('/api/workspace', undefined, { origin: 'https://external.test' })).status,
      403,
    )
    assert.equal((await send('/api/records/incident', '{')).status, 400)
    assert.equal((await send('/api/records/incident', '{}')).status, 422)
    const { data } = await send('/api/records/incident', JSON.stringify({ title: 'HTTP created' }))
    assert.match(data.id, /^INC/)
    const changed = await send(
      '/api/records/' + data.id,
      JSON.stringify({ version: 1, patch: { title: 'Changed' } }),
      {},
      'PATCH',
    )
    assert.equal(changed.data.title, 'Changed')
    assert.equal(
      (await send('/api/records/' + data.id, JSON.stringify({ version: 1, note: 'stale' }), {}, 'PATCH'))
        .status,
      409,
    )
    assert.equal((await send('/api/records?q=changed&table=incident')).data.length, 1)
    assert.equal(
      (await send('/api/records/' + data.id, undefined, { 'x-persona': 'Sam Taylor' })).status,
      404,
    )
    assert.equal(
      (
        await send('/api/records/incident', JSON.stringify({ title: 'Demo' }), {
          'x-persona': 'Sam Taylor',
        })
      ).data.requester,
      'Sam Taylor',
    )
    assert.equal((await send('/api/workspace')).data.items.length, 2)
  } finally {
    await close()
  }
})

// Feed the same request handler directly so this test also runs with sockets disabled.
function client(server: Awaited<ReturnType<typeof boot>>['server']) {
  return function send(
    url: string,
    body?: string,
    extra: Record<string, string> = {},
    method = body ? 'POST' : 'GET',
  ) {
    return new Promise<{ status: number; data: any; cookie: string }>((resolve, reject) => {
      const headers = { host: '127.0.0.1:4310', 'content-type': 'application/json', ...extra }
      const request = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), {
        method,
        url,
        headers,
      })
      let cookie = ''
      const response = {
        statusCode: 200,
        setHeader(name: string, value: string) {
          if (name === 'Set-Cookie') cookie = value
        },
        end(value: string) {
          try {
            resolve({ status: this.statusCode, cookie, data: JSON.parse(value) })
          } catch (e) {
            reject(e)
          }
        },
      }
      server.emit('request', request, response)
    })
  }
}
test('Server isolates keys, sessions, records and application revisions across workspaces', async () => {
  const adminA = secret(),
    adminB = secret(),
    employee = secret()
  const credentials = [
    { workspace: 'north', person: 'Alex Morgan', digest: digest(adminA) },
    { workspace: 'south', person: 'Alex Morgan', digest: digest(adminB) },
    { workspace: 'north', person: 'Sam Taylor', digest: digest(employee) },
  ]
  const { server, close } = await boot('memory://', false, false, credentials)
  try {
    const send = client(server)
    const auth = (key: string) => ({ authorization: 'Bearer ' + key })
    const ws = '/api/workspace'
    assert.equal((await send(ws, undefined, { 'x-persona': 'Alex Morgan' })).status, 401)
    assert.equal((await send('/api/session', JSON.stringify({ key: 'bad' }))).status, 401)
    const login = await send('/api/session', JSON.stringify({ key: employee }))
    assert.equal(login.status, 200)
    assert.match(login.cookie, /HttpOnly; SameSite=Strict/)
    const session = { cookie: login.cookie.split(';')[0], 'x-persona': 'Alex Morgan' }
    const employeeView = await send(ws, undefined, session)
    assert.equal(employeeView.data.workspace, 'north')
    assert.equal(employeeView.data.user.name, 'Sam Taylor')
    assert.equal((await send('/api/logs', undefined, session)).status, 403)
    const make = (key: string, title: string) =>
      send('/api/records/incident', JSON.stringify({ title }), auth(key))
    const first = await make(adminA, 'Northern office')
    assert.equal(first.status, 200)
    const path = '/api/records/' + first.data.id
    assert.equal((await send(path, undefined, auth(adminB))).status, 404)
    assert.equal((await send(path, undefined, session)).status, 404)
    const other = await make(adminB, 'Southern office')
    assert.equal(other.data.id, first.data.id)
    assert.equal((await send(path, undefined, auth(adminA))).data.title, 'Northern office')
    assert.equal((await send(path, undefined, auth(adminB))).data.title, 'Southern office')
    const publish = {
      name: 'Research',
      slug: 'research',
      purpose: 'Review',
      views: [{ name: 'Requests', filter: 'All', models: ['task'] }],
      steps: [],
      revision: 1,
    }
    assert.equal((await send('/api/apps', JSON.stringify(publish), auth(adminA))).status, 200)
    assert.equal((await send('/api/apps/research', undefined, auth(adminB))).status, 404)
    assert.equal((await send('/api/apps/research', undefined, session)).data.name, 'Research')
    assert.equal((await send('/api/session/end', '{}', session)).status, 200)
    assert.equal((await send(ws, undefined, session)).status, 401)
  } finally {
    await close()
  }
})
test('Invalid access configuration fails closed', async () => {
  await assert.rejects(boot('memory://', false, false, []))
  const item = { workspace: 'alpha', person: 'Alex Morgan', digest: digest(secret()) }
  await assert.rejects(boot('memory://', false, false, [item, item]))
  await assert.rejects(boot('memory://', false, false, [{ ...item, workspace: 'bad workspace' }]))
  await assert.rejects(boot('memory://', false, true, [item]))
})
