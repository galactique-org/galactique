import assert from 'node:assert/strict'
import { test } from 'node:test'
import { migrateManaged, provision } from '../server/directory.ts'
import { connection } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { restricted } from './restricted.ts'
import { headerFor, historyExample } from '../shared/staging.ts'
import type { Bundle } from '../shared/staging.ts'

test('Protected rehearsal survives interruption and preserves immutable evidence without operational writes', async (t) => {
  const db = await connection('memory://')
  t.after(() => db.close())
  const binding = { tenant: 'practice', issuer: 'https://example.invalid', audience: 'practice' }
  await migrateManaged(db, binding)
  await provision(
    db,
    binding,
    ['admin', 'employee'].map((role) => ({ account: role, subject: role, role, group: 'Operations' })),
  )
  const runtime = await restricted(db)
  const call = (body?: object, path = '', subject = 'admin') =>
    dispatch(
      runtime,
      { ...binding, subject, request: crypto.randomUUID() },
      new URL('/api/staging' + path, 'https://example.invalid'),
      body ? 'POST' : 'GET',
      body,
    )
  const bundle = await historyExample()
  const begin = async (b: Bundle) => call({ action: 'begin', header: await headerFor(b) })
  const { id } = await begin(bundle)
  const send = (page: Bundle['pages'][number], key = id) => call({ action: 'page', id: key, page })
  await assert.rejects(call(undefined, '', 'employee'), /Administrator/)
  await send(bundle.pages[1])
  await assert.rejects(call({ action: 'verify', id }), /missing pages/)
  assert.deepEqual((await begin(bundle)).received, [2])
  const wrong = structuredClone(bundle)
  wrong.pages[1].history[0].notes[1].text = 'changed'
  await assert.rejects(send(wrong.pages[1]), /Page changed/)
  await send(bundle.pages[0])
  await send(bundle.pages[0])
  const verify = async (b: Bundle) => {
    const { id } = await begin(b)
    for (const page of b.pages) await send(page, id)
    return call({ action: 'verify', id })
  }
  const saved = await verify(bundle)
  assert.deepEqual(saved.issues, [])
  const detail = await call(undefined, '/' + id)
  assert.deepEqual(detail.bundle, bundle)
  assert.equal(Object.keys(detail.keys).length, 3)
  await assert.rejects(call(undefined, '/' + id, 'employee'), /Administrator/)
  await call({ action: 'select', id, version: 0 })
  const reassigned = structuredClone(bundle)
  reassigned.manifest.people[0].account = 'someone-else'
  assert.match((await verify(reassigned)).issues[0], /author mapping changed/)
  const conflict = await verify(wrong)
  assert.equal(conflict.status, 'Blocked')
  await assert.rejects(call({ action: 'select', id: conflict.id, version: 1 }), /verified/)
  for (const change of ['digest', 'author', 'link', 'audience', 'clock']) {
    const bad = structuredClone(bundle)
    const { history, result } = bad.pages[0]
    if (change === 'digest') history[0].files[0].sha256 = '0'.repeat(64)
    if (change === 'author') history[0].notes[0].author = 'missing'
    if (change === 'link') result[1].record.parent_incident = 'missing'
    if (change === 'audience') history[0].notes[1].audience = 'public'
    if (change === 'clock') result[0].clock!.remainingMinutes = 43
    assert.equal((await verify(bad)).status, 'Blocked', change)
  }
  wrong.pages[1].result[0].record.sys_mod_count = '4'
  const next = await verify(wrong)
  assert.equal(next.status, 'Verified')
  assert.deepEqual((await call(undefined, '/' + next.id)).keys, detail.keys)
  await assert.rejects(call({ action: 'select', id: next.id, version: 0 }), /Comparison changed/)
  await call({ action: 'select', id: next.id, version: 1 })
  await assert.rejects(call({ action: 'select', id, version: 2 }), /Newer source/)
  const rollback = await call({ action: 'restore', id: next.id, version: 2 })
  assert.equal(rollback.current, id)
  assert.deepEqual((await call(undefined, '/' + id)).bundle, bundle)
  await db.transaction(async (q) => {
    for (const table of [
      'galactique_records',
      'galactique_stream',
      'galactique_events',
      'galactique_deliveries',
      'galactique_jobs',
      'galactique_files',
    ])
      assert.equal((await q('SELECT * FROM ' + table)).length, 0, table)
    assert.equal((await q('SELECT * FROM galactique_switches')).length, 3)
  })
})
