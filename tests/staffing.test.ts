import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connection } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { restricted } from './restricted.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { balance } from '../shared/staffing.ts'
import type { WorkRef } from '../shared/staffing.ts'

test('Dated seller transfer requires two managers, fresh work and an eligible successor. Leave follows the seat.', async (t) => {
  const db = await connection('memory://')
  t.after(() => db.close())
  let now = Date.parse('2027-01-12T12:00:00Z')
  t.mock.method(Date, 'now', () => now)
  const binding = { tenant: 'practice', issuer: 'https://example.invalid', audience: 'practice' }
  await migrateManaged(db, binding)
  const team = [
    { account: 'operator', role: 'admin', group: 'Operations' },
    { account: 'seller', role: 'agent', group: 'Sales', models: ['task', 'opportunity'] },
    { account: 'relief', role: 'agent', group: 'Sales', models: ['task', 'opportunity'] },
    { account: 'people', role: 'agent', group: 'People Ops', duties: ['people_ops'] },
    ...['origin', 'destination', 'bystander'].map((account) => ({
      account,
      role: 'employee',
      group: 'Operations',
    })),
  ].map((p) => ({ ...p, subject: p.account }))
  await provision(db, binding, team)
  const runtime = await restricted(db)
  const call = (subject: string, body?: object, path = 'staffing', method = body ? 'POST' : 'GET') =>
    dispatch(
      runtime,
      { ...binding, subject, request: crypto.randomUUID() },
      new URL('/api/' + path, 'https://example.invalid'),
      method,
      body,
    )
  const admin = (body?: object, path?: string) => call('operator', body, path)
  for (const [code, team, manager] of [
    ['S1', 'Sales', 'origin'],
    ['O1', 'Operations', 'destination'],
  ]) {
    const job = { action: 'position', code, team, title: 'Specialist', manager }
    await assert.rejects(call('seller', job), /People operations/)
    await call('people', job)
  }
  const { id: worker } = await call('people', {
    action: 'hire',
    account: 'seller',
    since: '2026-01-01',
    seat: 'S1',
  })
  const grant = { action: 'grant', worker, year: 2027, days: 3, holidays: ['2027-01-18'] }
  await call('people', grant)
  await assert.rejects(call('people', grant), /already granted/)
  const request = { action: 'request', id: crypto.randomUUID(), start: '2027-01-15', end: '2027-01-19' }
  const pending = await call('seller', request)
  assert.deepEqual(await call('seller', request), pending)
  const { allowances, requests } = await call('seller')
  assert.deepEqual(balance(allowances[0], requests), { available: 1, reserved: 2, approved: 0 })
  assert.equal((await call('origin')).requests.length, 1)
  assert.equal((await call('origin')).allowances.length, 0)
  assert.equal((await call('bystander')).requests.length, 0)
  await assert.rejects(call('seller', { ...request, id: crypto.randomUUID() }), /overlaps/)
  await assert.rejects(
    call('seller', { ...request, id: crypto.randomUUID(), start: '2027-01-20', end: '2027-01-21' }),
    /Not enough/,
  )
  const decide = { action: 'acceptLeave', id: pending.id, version: 1 }
  await assert.rejects(call('seller', decide), /unavailable/)
  await assert.rejects(admin(decide), /unavailable/)
  const create = (key: string) =>
    admin({ title: 'Review for ' + key, owner: 'seller' }, 'records/' + key)
  const task = await create('task'),
    deal = await create('opportunity'),
    old = await create('opportunity')
  const patch = (id: string, body: object) => call('operator', body, 'records/' + id, 'PATCH')
  await patch(old.id, { version: old.version, to: 'Lost' })
  const plan = async (successor = 'relief') => {
    const items: WorkRef[] = await admin(undefined, 'staffing?handoff=' + worker)
    assert.equal(items.length, 2)
    return admin({
      action: 'move',
      worker,
      version: 1,
      destination: 'O1',
      effective: '2027-01-13',
      successor,
      items: items.map(({ id, version }) => ({ id, version })),
    })
  }
  await assert.rejects(plan('bystander'), /cannot own/)
  const approve = async (id: string) => {
    await assert.rejects(call('operator', { action: 'approve', id, version: 1 }), /unavailable/)
    await call('origin', { action: 'approve', id, version: 1 })
    await assert.rejects(call('origin', { action: 'approve', id, version: 2 }), /already decided/)
    await assert.rejects(admin({ action: 'apply', id, version: 2 }), /Both manager/)
    await call('destination', { action: 'approve', id, version: 2 })
    return { action: 'apply', id, version: 3 }
  }
  const move = await plan()
  assert.equal((await call('origin')).moves[0].items, undefined)
  assert.equal((await call('bystander')).moves.length, 0)
  assert.equal((await call('people')).moves[0].successor, '')
  const apply = await approve(move.id)
  await assert.rejects(admin(apply), /Effective date/)
  now += 86400000
  await patch(deal.id, { version: deal.version, patch: { title: 'Repriced' } })
  await assert.rejects(admin(apply), /work changed/)
  const read = (id: string) => admin(undefined, 'records/' + id)
  assert.equal((await read(task.id)).owner, 'seller')
  await admin({ ...apply, action: 'cancel' })
  const retry = await approve((await plan()).id)
  const conflict = await admin(
    {
      name: 'Competing assignment',
      table: 'task',
      when: 'updated',
      condition: '',
      equals: '',
      active: true,
      actions: [{ kind: 'assign', value: 'seller' }],
    },
    'flows',
  )
  await assert.rejects(admin(retry), /overrode the approved owner/)
  assert.equal((await read(deal.id)).owner, 'seller')
  assert.equal((await read(task.id)).owner, 'seller')
  await admin({ ...conflict, active: false }, 'flows')
  await admin(retry)
  await assert.rejects(admin(retry), /Transfer changed/)
  assert.equal((await read(task.id)).owner, 'relief')
  assert.equal((await read(deal.id)).owner, 'relief')
  assert.equal((await read(old.id)).owner, 'seller')
  assert.deepEqual(
    (await call('seller')).postings.map((p: { seat: string }) => p.seat),
    ['O1', 'S1'],
  )
  assert.equal((await call('origin')).requests.length, 0)
  await assert.rejects(call('origin', decide), /unavailable/)
  await call('destination', decide)
  assert.deepEqual(balance(allowances[0], (await call('seller')).requests), {
    approved: 2,
    reserved: 0,
    available: 1,
  })
  await call('seller', { ...decide, action: 'withdraw', version: 2 })
  assert.equal(balance(allowances[0], (await call('seller')).requests).available, 3)
  await db.transaction(async (q) =>
    assert.equal(
      (await q('SELECT * FROM galactique_people_history WHERE id=$1', [pending.id])).length,
      3,
    ),
  )
})
