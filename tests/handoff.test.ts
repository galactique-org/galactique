import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connection } from '../server/storage.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { restricted } from './restricted.ts'
import { dispatch } from '../server/router.ts'
import { headerFor, historyExample } from '../shared/staging.ts'
import type { Handoff } from '../shared/handoff.ts'

test('Verified history cutover rehearsal commits contiguous changes, blocks stale writers, survives retry and hands back', async (t) => {
  const db = await connection('memory://')
  t.after(() => db.close())
  const binding = { tenant: 'practice', issuer: 'https://example.invalid', audience: 'practice' }
  await migrateManaged(db, binding)
  await provision(
    db,
    binding,
    ['admin', 'employee'].map((role) => ({ role, account: role, subject: role, group: 'Operations' })),
  )
  const runtime = await restricted(db)
  const call = (body?: object, path = 'handoff', subject = 'admin') =>
    dispatch(
      runtime,
      { ...binding, subject, request: crypto.randomUUID() },
      new URL('/api/' + path, 'https://example.invalid'),
      body ? 'POST' : 'GET',
      body,
    )
  const bundle = await historyExample()
  const { id: run } = await call({ action: 'begin', header: await headerFor(bundle) }, 'staging')
  const open = { action: 'open', run }
  const path = 'handoff?run=' + run
  const view = async (): Promise<Handoff> => call(undefined, path)
  await assert.rejects(call(open), /verified/)
  for (const page of bundle.pages) await call({ action: 'page', id: run, page }, 'staging')
  await call({ action: 'verify', id: run }, 'staging')
  const original = await call(undefined, 'staging/' + run)
  await assert.rejects(call(open, 'handoff', 'employee'), /Administrator/)
  await assert.rejects(call(undefined, path, 'employee'), /Administrator/)
  await call(open)
  await call(open)
  const initial = await view()
  assert.equal(initial.matched, true)
  assert.equal(initial.authority.length, 1)
  const change = (sequence: number, external: string, data: object, epoch = 1) => ({
    writer: epoch === 1 ? 'Source' : 'Target',
    epoch,
    sequence,
    token: 'ev-' + sequence,
    external,
    change: data,
  })
  const send = (...events: object[]) =>
    call({ action: 'send', run, format: 'galactique-deltas-1', events })
  const sync = (through: number, epoch = 1) => call({ action: 'sync', through, epoch, run })
  const switchTo = ({ epoch, checkpoint }: Handoff) => call({ action: 'switch', run, epoch, checkpoint })
  const a = 'case-101',
    b = 'case-102',
    c = 'case-103'
  const update = change(1, a, { kind: 'Edit', revision: '3', title: 'Warehouse access restored' })
  const merge = change(2, b, { kind: 'Merge', into: c, revision: '3' })
  const create = change(3, 'case-104', {
    kind: 'Create',
    caller: 'staff-1',
    number: 'INC00104',
    title: 'New impact',
    parent: b,
  })
  await assert.rejects(send(merge), /Expected event 1/)
  await assert.rejects(
    send(update, change(2, a, { kind: 'Edit', revision: '3', title: 'Stale' })),
    /revision conflict/,
  )
  assert.equal((await view()).head, 0)
  await assert.rejects(send(change(1, a, { kind: 'Delete', revision: '3' })), /children/)
  await assert.rejects(send(change(1, a, { kind: 'Merge', revision: '3', into: b })), /cycle/)
  await send(update, merge, create)
  await send(update, merge, create)
  await assert.rejects(send({ ...update, external: c }), /token reused/)
  assert.equal((await view()).head, 3)
  assert.equal((await view()).matched, false)
  await sync(2)
  await sync(2)
  assert.equal((await view()).delivered, 2)
  await assert.rejects(switchTo(await view()), /Deliver/)
  await sync(3)
  await assert.rejects(switchTo(initial), /checkpoint/)
  const matched = await view()
  assert.equal(matched.matched, true)
  assert.equal(matched.digests.Source, matched.digests.Target)
  await switchTo(matched)
  await assert.rejects(switchTo(matched), /checkpoint/)
  await assert.rejects(sync(3), /stale epoch/)
  await send(update)
  const remove = change(4, 'case-104', { kind: 'Delete', revision: '1' }, 2)
  await assert.rejects(send({ ...remove, writer: 'Source', epoch: 1 }), /replaced/)
  await assert.rejects(send(change(4, c, { kind: 'Reparent', parent: b, revision: '3' }, 2)), /cycle/)
  await send(remove)
  await assert.rejects(
    send({ ...create, sequence: 5, token: 'fresh', epoch: 2, writer: 'Target' }),
    /already used/,
  )
  await db.transaction((q) =>
    q(
      "UPDATE galactique_replicas SET doc=jsonb_set(doc,'{title}',to_jsonb('conflict'::text)) WHERE run=$1 AND side='Source' AND external='case-104'",
      [run],
    ),
  )
  await assert.rejects(sync(4, 2), /diverged/)
  assert.equal((await view()).delivered, 3)
  await db.transaction((q) =>
    q(
      "UPDATE galactique_replicas SET doc=jsonb_set(doc,'{title}',to_jsonb('New impact'::text)) WHERE run=$1 AND side='Source' AND external='case-104'",
      [run],
    ),
  )
  await sync(4, 2)
  await switchTo(await view())
  const final = await view()
  assert.equal(final.writer, 'Source')
  assert.equal(final.epoch, 3)
  assert.equal(final.matched, true)
  assert.equal(final.rows.find((r) => r.external === a)?.title, 'Warehouse access restored')
  assert.equal(final.rows.find((r) => r.external === b)?.merged, c)
  assert.equal(final.rows.find((r) => r.external === 'case-104')?.deleted, true)
  assert.equal(
    final.rows.find((r) => r.external === 'case-104')?.local,
    matched.rows.find((r) => r.external === 'case-104')?.local,
  )
  await assert.rejects(send({ ...remove, token: 'more', sequence: 5 }), /replaced/)
  await assert.rejects(
    send({ ...remove, writer: 'Source', epoch: 1, token: 'older', sequence: 5 }),
    /replaced/,
  )
  const log = await call(undefined, path + '&after=0')
  assert.equal(log.logs.length, 4)
  for (const entry of log.logs) assert.equal(entry.ack.digest, entry.after)
  assert.deepEqual(await call(undefined, 'staging/' + run), original)
  await db.transaction(async (q) => {
    for (const table of [
      'galactique_records',
      'galactique_jobs',
      'galactique_deliveries',
      'galactique_events',
      'galactique_stream',
    ])
      assert.equal((await q('SELECT 1 FROM ' + table)).length, 0)
  })
})
