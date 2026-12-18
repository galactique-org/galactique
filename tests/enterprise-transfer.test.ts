import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agent } from '../server/agent.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { dispatch } from '../server/router.ts'
import { connection } from '../server/storage.ts'
import type { Item } from '../shared/model.ts'
import { restricted } from './restricted.ts'

// A synthetic rehearsal using already mapped drafts. No vendor clients, customer files or live writes.
// The test operator coordinates separate steps. The product does not yet orchestrate a dated transfer.
test('Seller transfer rehearsal covers replay, stale handoff, history and loss of agent access', async (t) => {
  const db = await connection('memory://')
  t.after(() => db.close())
  const binding = { tenant: 'practice', issuer: 'https://example.invalid', audience: 'practice' }
  const seller = {
    account: 'seller',
    subject: 'person-42',
    role: 'agent',
    group: 'Sales',
    models: ['opportunity', 'task'],
  }
  const team = [
    { account: 'operator', subject: 'operator', role: 'admin', group: 'Operations' },
    { ...seller, account: 'successor', subject: 'person-99' },
  ]
  await migrateManaged(db, binding)
  await provision(db, binding, [...team, seller])
  const runtime = await restricted(db)
  const identity = (subject: string) => ({ ...binding, subject, request: crypto.randomUUID() })
  const url = (path: string) => new URL('/api/' + path, 'https://example.invalid')
  const call = (path: string, body?: unknown, subject = 'operator', method = body ? 'POST' : 'GET') =>
    dispatch(runtime, identity(subject), url(path), method, body)
  const read = (id: string, subject?: string): Promise<Item> => call('records/' + id, undefined, subject)
  const owner = seller.account
  const drafts = [
    {
      source: 'workday',
      external: 'change/42',
      model: 'journey',
      data: {
        title: 'Change team',
        fields: { Employee: owner, Event: 'Transfer', Start: '2030-02-01' },
      },
    },
    {
      source: 'servicenow',
      external: 'task/42',
      model: 'task',
      data: { title: 'Return demo kit', owner },
    },
    {
      source: 'salesforce',
      external: 'opportunity/12',
      model: 'opportunity',
      data: {
        title: 'Expansion',
        owner,
        fields: { Amount: '7500.25' },
      },
    },
    {
      source: 'salesforce',
      external: 'opportunity/13',
      model: 'opportunity',
      data: { title: 'Prior deal', owner },
    },
  ]
  const imported = await call('intake', drafts)
  const [move, task, deal, prior] = imported
  assert.deepEqual(
    await call('intake', drafts),
    imported.map((r: object) => ({ ...r, replayed: true })),
  )
  assert.equal((await call('query?table=hr_task&parent=' + move.id)).total, 3)
  await assert.rejects(read(move.id, seller.subject), /Record unavailable/)
  await assert.rejects(
    call('intake', [{ ...drafts[0], data: { title: 'Corrected date' } }]),
    /different input/,
  )
  const patch = (row: Item, action: object) =>
    call('records/' + row.id, { version: row.version, ...action }, 'operator', 'PATCH')
  const history = await patch(prior, { to: 'Lost' })
  const thread = await agent(runtime, identity(seller.subject), url('agent'), 'POST', {
    prompt: 'Brief me on ' + deal.id,
    context: deal.id,
    local: true,
  })
  assert.ok('messages' in thread && thread.messages[0].sources.some((s) => s.id === deal.id))

  // The expected handoff is defined by the fixture, not by a blanket "move all records" rule.
  const handoff = (row: Item) => ({ id: row.id, version: row.version, patch: { owner: 'successor' } })
  const revised = await patch(deal, { patch: { title: 'Expansion revised' } })
  await assert.rejects(call('batch', [handoff(task), handoff(deal)]), /Record changed/)
  assert.equal((await read(task.id)).owner, owner)
  assert.equal((await read(deal.id)).owner, owner)
  await call('batch', [handoff(task), handoff(revised)])
  await provision(db, binding, [
    ...team,
    { ...seller, group: 'Operations', role: 'employee', models: undefined },
  ])
  await assert.rejects(read(deal.id, seller.subject), /Record unavailable/)
  await assert.rejects(
    agent(runtime, identity(seller.subject), url('agent/' + thread.id), 'GET', undefined),
    /Conversation unavailable/,
  )
  const current = await read(deal.id, 'person-99')
  assert.equal(current.owner, 'successor')
  assert.equal(current.fields.Amount, '7500.25')
  assert.equal(current.title, 'Expansion revised')
  assert.equal((await read(task.id, 'person-99')).owner, 'successor')
  assert.deepEqual(await read(prior.id), history)
  assert.equal((await call('query?owner=seller&status=open')).total, 0)
  assert.equal((await call('query?owner=successor&status=open')).total, 2)
})
