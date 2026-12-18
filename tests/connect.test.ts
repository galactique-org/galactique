import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/storage.ts'
import type { Store } from '../server/tables.ts'
import { dispatch } from '../server/router.ts'
import { people } from '../shared/model.ts'
import { Platform } from '../server/platform.ts'
import { Connect } from '../server/connect.ts'

let db: Store
before(async () => {
  db = await database('memory://')
})
after(async () => db.close())
const call = (path: string, data?: unknown, user = 0, method = data ? 'POST' : 'GET') =>
  dispatch(db, people[user], new URL('http://localhost/api/' + path), method, data)
const operate = (op: string, data: unknown, t: number): Promise<any> =>
  db.transaction(async (q) =>
    new Connect(await new Platform(q, people[0]).load()).operate('ops', op, data, t),
  )

test('Integration imports are atomic, reject ID reuse and replay an earlier response without repeating work', async () => {
  const row = {
    source: 'service',
    external: 'office-14',
    model: 'incident',
    data: { title: 'New ticket', priority: 2 },
  }
  await assert.rejects(call('intake', [row], 8), /Administrator/)
  await call('feeds', { name: 'ops', models: ['incident'] })
  await assert.rejects(call('intake', [row, { ...row, external: '15', model: 'missing' }]))
  assert.equal((await call('feeds'))[0].ready, 0)
  const [created, duplicate] = await call('intake', [
    row,
    { ...row, data: { priority: 2, title: 'New ticket' } },
  ])
  assert.equal(duplicate.id, created.id)
  assert.equal(duplicate.replayed, true)
  assert.equal((await call('feeds'))[0].ready, 1)
  await assert.rejects(call('intake', [{ ...row, data: { title: 'Changed' } }]), /different input/)
  await call('records/' + created.id, { version: 1, patch: { title: 'Local revision' } }, 0, 'PATCH')
  await call('records/problem', { title: 'No subscription' })
  assert.equal((await call('feeds'))[0].ready, 2)
})
test('Pull subscribers claim immutable revisions, reject old leases, back off and replay expired work', async () => {
  await assert.rejects(call('feeds/ops/claim', {}, 2), /Administrator/)
  const now = Date.now()
  const batch = await operate('claim', {}, now)
  const ids = batch.rows.map((x: any) => x.seq)
  assert.deepEqual(
    batch.rows.map((x: any) => x.snapshot.title),
    ['New ticket', 'Local revision'],
  )
  assert.deepEqual((await operate('claim', {}, now + 1)).rows, [])
  const next = await operate('claim', { limit: 1 }, now + 60000)
  await assert.rejects(operate('ack', { lease: batch.lease, ids }, now + 60001), /expired/)
  await assert.rejects(operate('ack', { lease: next.lease, ids }, now + 60002), /expired/)
  await operate('ack', { lease: next.lease, ids: [ids[0]] }, now + 60003)
  let t = now + 60005
  for (let i = 2; i <= 5; i++) {
    const lease = await operate('claim', {}, t)
    assert.equal(lease.rows.length, 1)
    assert.equal(lease.rows[0].attempts, i)
    await operate('retry', { lease: lease.lease, ids: [ids[1]], reason: 'Offline' }, t + 5)
    assert.deepEqual((await operate('claim', {}, t + 10)).rows, [])
    t += 600000
  }
  const status = (await call('feeds'))[0]
  assert.equal(status.failed, 1)
  assert.equal(status.delivered, 1)
  assert.equal((await call('feeds/ops'))[0].reason, 'Offline')
  await call('feeds/ops/replay', { seq: ids[1] })
  const replay = await call('feeds/ops/claim', {})
  assert.equal(replay.rows[0].seq, ids[1])
  assert.equal(replay.rows[0].attempts, 1)
  await call('feeds/ops/ack', { lease: replay.lease, ids: [ids[1]] })
  assert.equal((await call('feeds'))[0].delivered, 2)
})
test('Monitor readings correlate breaches, create a single critical incident, and clear independently', async () => {
  const monitor = await call('records/monitor', {
    title: 'Checkout',
    fields: { 'Threshold (ms)': '200' },
  })
  const path = 'signals/' + monitor.id
  const post = (key: string, value: number) => call(path, { key, value })
  await assert.rejects(post('first', 250), /Activate/)
  await call('records/' + monitor.id, { version: 1, to: 'Active' }, 0, 'PATCH')
  assert.equal((await post('steady', 175)).event, null)
  const slow = await post('first', 250)
  assert.equal((await post('first', 250)).replayed, true)
  await assert.rejects(post('first', 125), /different/)
  assert.equal((await post('second', 460)).event, slow.event)
  assert.equal((await post('third', 510)).event, slow.event)
  assert.equal((await call('records/' + slow.event)).fields.Occurrences, '3')
  assert.equal((await call('records?parent=' + slow.event + '&table=incident')).length, 1)
  assert.equal((await post('recovered', 200)).event, slow.event)
  assert.equal((await call('records/' + slow.event)).state, 'Cleared')
  assert.notEqual((await post('again', 225)).event, slow.event)
  assert.equal((await call(path)).length, 6)
  await assert.rejects(call(path, undefined, 8), /unavailable/i)
})
