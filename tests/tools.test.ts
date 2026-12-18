import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bridge, connect } from '../scripts/bridge.ts'
import { database } from '../server/storage.ts'
import { people } from '../shared/model.ts'
import { dispatch } from '../server/router.ts'
import { spawnSync } from 'node:child_process'

test('MCP discovery and execution recheck the current role, prevent arbitrary filters and omit private details', async () => {
  const db = await database('memory://')
  const url = (path: string) => new URL('/api/' + path, 'https://example.invalid')
  let user = people[0]
  const get = (path: string) => dispatch(db, user, url(path), 'GET', null)
  try {
    await dispatch(db, user, url('records/contract'), 'POST', {
      title: 'Terms',
      description: 'Private paragraph',
      fields: { Terms: 'Private terms' },
    })
    const handler = bridge({
      list: () => get('work-tools'),
      inventory: (q) => get('capabilities?' + new URLSearchParams({ q })),
      call: (name, query) => get('work-tools/' + name + '?' + query),
    })
    const invoke = async (method: string, params?: object, id: number | undefined = 1) =>
      (await handler(JSON.stringify({ jsonrpc: '2.0', id, method, params }))) as any
    const call = (name: string, args: object = {}) => invoke('tools/call', { name, arguments: args })
    assert.ok((await invoke('tools/list')).error)
    const handshake = await invoke('initialize', {
      protocolVersion: '2025-11-25',
      clientInfo: { name: 'test', version: '1' },
      capabilities: {},
    })
    assert.equal(handshake.result.protocolVersion, '2025-11-25')
    assert.equal(handshake.result.serverInfo.name, 'galactique')
    await handler(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }))
    const tools = (await invoke('tools/list')).result.tools
    assert.equal(tools.length, 8)
    const registry = async (q = '') =>
      JSON.parse((await call('work_capabilities', { q })).result.content[0].text)
    assert.equal((await registry()).length, 106)
    assert.ok((await registry('Incidents')).some((r: any) => r.events.includes('incident.created')))
    assert.equal((await call('work_capabilities', { models: 'contract' })).error.code, -32602)
    const catalog = JSON.parse((await call('automation_catalog')).result.content[0].text)
    assert.equal(catalog.events.length, 6)
    const draft = JSON.parse(
      (await call('preview_automation', { prompt: catalog.events[0].example })).result.content[0].text,
    )
    assert.equal(draft.draft.route, 'Infrastructure')
    assert.equal((await call('preview_automation', { prompt: 'a', activate: true })).error.code, -32602)
    for (const tool of tools.filter((t: any) => t.name.startsWith('search_'))) {
      const response = await call(tool.name, { limit: 2 })
      assert.equal(response.result.content[0].type, 'text')
      assert.doesNotMatch(JSON.stringify(response), /Private paragraph|Private terms/)
    }
    assert.match(JSON.stringify(await call('search_contracts', { q: 'Terms' })), /Terms/)
    assert.ok((await call('search_service_desk', { table: 'contract' })).error)
    assert.ok((await call('search_service_desk', { table: 'incident', models: 'contract' })).error)
    assert.ok((await call('search_service_desk', { limit: 200 })).error)
    user = people.find((p) => p.name === 'Alexis Grant')!
    assert.deepEqual(
      (await get('work-tools')).map((t: any) => t.name),
      ['search_portfolio'],
    )
    assert.ok((await call('search_contracts')).error)
    assert.equal(
      (await registry('contract')).some((r: any) => r.key === 'contract'),
      false,
    )
    await assert.rejects(get('work-tools/search_contracts'), /unavailable/)
    user = people[8]
    await assert.rejects(get('work-tools'), /Staff/)
    user = people[15]
    await assert.rejects(get('work-tools'), /portal/)
  } finally {
    await db.close()
  }
})
test('Stdio transport emits only JSON-RPC and refuses insecure origins', () => {
  assert.throws(() => connect('http://example.invalid', 'unused'), /HTTPS/)
  const out = spawnSync(process.execPath, ['scripts/bridge.ts'], {
    encoding: 'utf8',
    env: { GALACTIQUE_ORIGIN: 'https://example.invalid', GALACTIQUE_KEY_FILE: 'unused' },
    input: '{"jsonrpc":"2.0","id":8,"method":"ping"}\n',
  })
  assert.equal(out.status, 0)
  assert.deepEqual(JSON.parse(out.stdout), { jsonrpc: '2.0', id: 8, result: {} })
})
