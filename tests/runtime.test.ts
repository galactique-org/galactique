import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/storage.ts'
import type { Store } from '../server/storage.ts'
import { Apps } from '../server/apps.ts'
import { Platform } from '../server/platform.ts'
import { dispatch } from '../server/router.ts'
import { migrateLinks } from '../server/relations.ts'
import { people, hour } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'
import { builtins, criteria } from '../shared/apps.ts'
import type { Run, Application } from '../shared/apps.ts'
let db: Store
before(async () => {
  db = await database('memory://')
  await db.transaction(migrateLinks)
})
after(async () => db.close())
const call = (url: string, data?: unknown, user = 0, method = data ? 'POST' : 'GET') =>
  dispatch(db, people[user], new URL('http://localhost/api/' + url), method, data)
const create = (type: string, data: object = {}) =>
  call('records/' + type, { title: 'Example ' + type, ...data })
const patch = (r: Item, body: object) =>
  call('records/' + r.id, { version: r.version, ...body }, 0, 'PATCH')
const finish = async (id: string) =>
  patch(await patch(await call('records/' + id), { to: 'In progress' }), { to: 'Completed' })
const view = { name: 'New requests', models: ['task', 'incident'], filter: 'Open' as const }
test('Overdue application views exclude completed work while breach history retains it', async () => {
  const opened = await create('task')
  const completed = await finish((await create('task')).id)
  const ids = [opened.id, completed.id]
  await db.transaction((q) =>
    q("UPDATE galactique_records SET doc=jsonb_set(doc,'{due}','1') WHERE id=ANY($1::text[])", [ids]),
  )
  const params = new URLSearchParams({ ...criteria({ ...view, filter: 'Overdue' }), ids: ids.join(',') })
  const active = await call('query?' + params)
  assert.deepEqual(
    active.rows.map((r: Item) => r.id),
    [opened.id],
  )
  params.set('status', 'late')
  assert.equal((await call('query?' + params)).total, 2)
})
const app: Application = {
  name: 'New site',
  slug: 'new-site',
  revision: 1,
  purpose: 'Prepare a new site',
  views: [view],
  dependencies: [],
  steps: [
    { title: 'Equipment', model: 'task', after: [], hours: 1 },
    { title: 'Access', model: 'task', after: [] },
    { title: 'Walkthrough', model: 'task', after: [0, 1] },
  ],
}
const timers = (now: number) =>
  db.transaction(async (q) => new Apps(await new Platform(q, people[0]).load()).timers(now))
test('Applications may be read-only and need no schema or new fields', async () => {
  const n = (await call('tables')).length
  const original = await call('apps', { ...app, slug: 'read-only', name: 'Monitoring', steps: [] })
  assert.equal(original.steps.length, 0)
  assert.equal((await call('tables')).length, n)
  await assert.rejects(
    call('apps/read-only/start', { name: 'Test', token: 'test-0000', revision: 1 }),
    /no playbook/,
  )
  await assert.rejects(call('apps', app, 8), /Administrator/)
  await assert.rejects(call('apps', { ...app, dependencies: ['missing'] }), /dependency/)
  await assert.rejects(call('apps', { ...app, dependencies: ['new-site'] }), /Circular/)
  await assert.rejects(call('apps', { ...app, steps: [{ ...app.steps[0], after: [0] }] }), /earlier/)
})
test('Published revision is immutable, commands are idempotent and fan-in waits for every prerequisite', async () => {
  await call('apps', app)
  const input = { name: 'New office', token: 'office-123', revision: 1 }
  const r: Run = await call('apps/new-site/start', input)
  assert.equal((await call('apps/new-site/start', input)).id, r.id)
  await assert.rejects(call('apps/new-site/start', { ...input, name: 'Another office' }), /already used/)
  await assert.rejects(call('apps', app), /revision/)
  await call('apps', { ...app, revision: 2, steps: app.steps.slice(0, 1) })
  await finish(r.steps[1].record!)
  assert.equal((await call('runs/' + r.id)).steps[2].state, 'Waiting')
  await finish(r.steps[0].record!)
  const started = await call('runs/' + r.id)
  assert.equal(started.steps[2].state, 'Active')
  assert.equal(started.revision, 1)
  await finish(started.steps[2].record)
  assert.equal((await call('runs/' + r.id)).state, 'Completed')
  assert.equal((await call('apps/new-site/revisions')).length, 2)
})
test('Canceled work blocks its dependents and sponsor can retry or stop with optimistic versions', async () => {
  const r: Run = await call('apps/new-site/start', { name: 'Repair', token: 'repair-012', revision: 2 })
  await patch(await call('records/' + r.steps[0].record), { cancel: true, note: 'Resource unavailable' })
  const blocked = await call('runs/' + r.id)
  assert.equal(blocked.state, 'Blocked')
  await assert.rejects(call('runs/' + r.id, { action: 'retry', version: r.version }), /changed/)
  const retry = await call('runs/' + r.id, { action: 'retry', version: blocked.version })
  assert.notEqual(retry.steps[0].record, r.steps[0].record)
  assert.equal(
    (await call('runs/' + r.id, { action: 'stop', version: retry.version })).state,
    'Canceled',
  )
})
test('Deferred actions and reminders survive fresh workers without duplicate delivery', async () => {
  await call('apps', {
    ...app,
    name: 'Remind',
    slug: 'remind',
    steps: [{ ...app.steps[0], waitMinutes: 1 }],
  })
  const r = await call('apps/remind/start', { name: 'Late', token: 'late-1234', revision: 1 })
  assert.equal(r.steps[0].state, 'Scheduled')
  await timers(Date.now() + 120000)
  const run = await call('runs/' + r.id)
  assert.equal(run.steps[0].state, 'Active')
  for (let i = 0; i < 2; i++) await timers(Date.now() + 2 * hour)
  const history = await call('records/' + run.steps[0].record + '/history')
  assert.equal(history.events.filter((e: any) => e.kind === 'Notification').length, 1)
})
test('All bundled views resolve and runs respect restricted teams', async () => {
  const schemas = await call('tables')
  const covered = new Set()
  for (const spec of builtins) {
    for (const view of spec.views)
      for (const k of view.models) {
        assert.ok(
          schemas.some((s: any) => s.key === k),
          k,
        )
        covered.add(k)
      }
    if (spec.steps.length)
      assert.equal(
        (
          await call('apps/' + spec.slug + '/start', {
            name: 'Pilot',
            token: crypto.randomUUID(),
            revision: 1,
          })
        ).state,
        'Running',
      )
  }
  assert.deepEqual(
    schemas.filter((s: any) => !covered.has(s.key)).map((s: any) => s.key),
    [],
  )
  await assert.rejects(
    call('apps/first-day/start', { name: 'Private', token: crypto.randomUUID(), revision: 1 }, 2),
    /access/,
  )
  assert.deepEqual(await call('runs?app=first-day', undefined, 2), [])
})
test('Server filters, reference hiding, stable cursor, full text and queue counts use the same visibility', async () => {
  const hr = await create('hr_case', { title: 'Classified payroll file' })
  const x = await create('incident', {
    title: 'Investigate Xylophone',
    related: [hr.id],
    requester: 'Sam Taylor',
  })
  await create('incident', { title: 'Investigate Xylophone 2' })
  const a = await call('query?limit=1&q=xylop')
  assert.equal(a.total, 2)
  const b = await call('query?limit=1&q=xylop&after=' + a.next)
  assert.notEqual(a.rows[0].id, b.rows[0].id)
  assert.equal(b.next, null)
  assert.equal((await call('query?q=xylop', undefined, 8)).total, 1)
  assert.deepEqual((await call('records/' + x.id, undefined, 8)).related, [])
  assert.equal((await call('query?q=classified', undefined, 2)).total, 0)
  assert.equal((await call('metrics?days=30&table=hr_case', undefined, 2)).totals.open, 0)
  await assert.rejects(call('query?limit=50000'), /page/)
  await assert.rejects(call('query?after=bogus'), /cursor/)
})
test('Compare-and-swap preserves a winner and only committed revisions enter the stream', async () => {
  const r = await create('incident')
  const attempts = await Promise.allSettled([patch(r, { note: 'first' }), patch(r, { note: 'second' })])
  assert.equal(attempts.filter((x) => x.status === 'fulfilled').length, 1)
  assert.equal((await call('stream')).filter((e: any) => e.record === r.id).length, 2)
  await assert.rejects(call('stream', undefined, 8), /Administrator/)
})
test('Calendar scope and sorting apply to the entire query before the first page', async () => {
  const early = await create('walkup', { fields: { Appointment: '2030-02-01T11:00' } })
  await create('walkup', { fields: { Appointment: '2030-02-02T11:00' } })
  await create('walkup', { fields: { Appointment: '2030-02-08T00:00' } })
  await call(
    'import',
    Array.from({ length: 125 }, (_, i) => ({
      table: 'walkup',
      data: { title: 'Outside week ' + i, fields: { Appointment: '2030-03-04T10:00' } },
    })),
  )
  const page = await call(
    'query?table=walkup&from=2030-02-01&until=2030-02-08&zone=America%2FLos_Angeles&limit=1',
  )
  assert.equal(page.total, 2)
  assert.equal(page.rows[0].id, early.id)
  await assert.rejects(call('query?from=not-a-date'), /schedule/)
})
test('Feedback is per reader and unpublished articles cannot be rated', async () => {
  let item = await create('knowledge', { description: 'Sample answer' })
  const request = 'feedback/' + item.id
  await assert.rejects(call(request, { helpful: true }, 8))
  item = await patch(item, { to: 'Review' })
  await patch(item, { decision: 'Approved' })
  await call(request, { helpful: true }, 8)
  await call(request, { helpful: false }, 8)
  assert.deepEqual(await call(request, { helpful: true }, 2), { total: 2, yes: 1, mine: true })
  assert.deepEqual(await call(request, undefined, 8), { total: 2, yes: 1, mine: false })
})
test('Attention review creates a single draft, suppresses repeats, observes permissions and allows deferral', async () => {
  const stock = await create('stock', {
    fields: { Product: 'Chairs', 'On hand': '2', 'Reorder point': '3' },
  })
  const risk = await create('risk', { fields: { Impact: '5', Likelihood: '4' } })
  const summary = await call('attention')
  assert.ok(summary.rows.some((r: any) => r.record.id === risk.id))
  assert.equal((await call('attention?model=risk', undefined, 2)).rows.length, 0)
  assert.equal((await call('attention', undefined, 8)).total, 0)
  const action = { id: stock.id, version: 1, rule: 'stock', action: 'create' }
  const draft = await call('attention', action)
  assert.equal((await call('records/' + draft.id)).fields.Product, 'Chairs')
  await assert.rejects(call('attention', action), /unavailable|no longer/)
  await patch(stock, { note: 'Still low' })
  assert.equal((await call('attention?model=stock')).total, 0)
  await call('attention', { ...action, id: risk.id, rule: 'risk', action: 'snooze' })
  assert.equal((await call('attention?model=risk')).total, 0)
  await patch(risk, { patch: { fields: { Likelihood: '5' } } })
  assert.equal((await call('attention?model=risk')).total, 1)
})
test('An approved replenishment posts inventory once on receipt and movements reconcile balances', async () => {
  const item = await create('stock', {
    fields: { Product: 'Speakers', 'On hand': '1', 'Reorder point': '2' },
  })
  const created = await call('attention', { id: item.id, version: 1, rule: 'stock', action: 'create' })
  let order = await call('records/' + created.id)
  assert.equal(order.fields.Quantity, '2')
  order = await patch(order, { patch: { fields: { 'Unit price': '5' } } })
  order = await patch(order, { to: 'Review' })
  order = await patch(order, { decision: 'Approved' })
  await patch(order, { to: 'Received' })
  await assert.rejects(patch(order, { to: 'Received' }), /changed/)
  const path = 'movements/' + item.id
  const ledger = await call(path)
  assert.equal(ledger[0].balance, 3)
  assert.equal(ledger[0].receipt, order.id)
  const current = await call('records/' + item.id)
  await assert.rejects(patch(current, { patch: { fields: { 'On hand': '100' } } }), /movement/)
  const adjustment = {
    token: crypto.randomUUID(),
    reason: 'Issued to room 22',
    version: current.version,
    delta: -2,
  }
  await assert.rejects(call(path, { ...adjustment, delta: -4 }), /stock count/)
  assert.equal((await call(path, adjustment)).balance, 1)
  assert.ok((await call(path, adjustment)).replayed)
  assert.equal((await call(path)).length, 2)
  await assert.rejects(call(path, adjustment, 8))
})
test('Editing public work preserves unseen references without returning them in revisions or mutations', async () => {
  const hr = await create('hr_case')
  const item = await create('incident', { related: [hr.id], requester: people[8].name })
  const changed = await call(
    'records/' + item.id,
    { version: 1, patch: { title: 'Updated', related: [] } },
    2,
    'PATCH',
  )
  assert.deepEqual(changed.related, [])
  const note = await call('records/' + item.id, { version: 2, note: 'Confirmed' }, 8, 'PATCH')
  assert.deepEqual(note.related, [])
  const details = await call('records/' + item.id + '/detail', undefined, 2)
  assert.ok(!JSON.stringify(details).includes(hr.id))
  assert.deepEqual((await call('records/' + item.id)).related, [hr.id])
})

test('Five failed starts are surfaced on the affected run and can be retried after repair', async () => {
  const spec = {
    ...app,
    slug: 'worker-recovery',
    name: 'Worker recovery',
    steps: [{ title: 'Delayed step', model: 'task', after: [], waitMinutes: 1 }],
  }
  await call('apps', spec)
  const run = await call('apps/worker-recovery/start', {
    revision: 1,
    token: crypto.randomUUID(),
    name: 'Recovery',
  })
  const event = 'runs/' + run.id
  const getActor = async (name: string) =>
    db.transaction((q) =>
      q("UPDATE galactique_runs SET doc=jsonb_set(doc,'{actor}',to_jsonb($1::text)) WHERE id=$2", [
        name,
        run.id,
      ]),
    )
  await getActor('Unavailable')
  const now = Date.now()
  for (let i = 1; i <= 5; i++) await timers(now + i * hour)
  const blocked = await call(event)
  assert.equal(blocked.state, 'Blocked')
  assert.match(blocked.steps[0].notes, /five attempts/)
  await getActor(people[0].name)
  await call(event, { action: 'retry', version: blocked.version })
  await timers(now + 6 * hour)
  assert.equal((await call(event)).steps[0].state, 'Active')
})
test('All dashboard samples equal a direct scan of the visible work at the same timestamps', async () => {
  const now = Date.now(),
    day = 24 * hour
  const sample = await create('walkup')
  const fixtures = Array.from({ length: 225 }, (_, i) => {
    const ended = i % 4 === 0 ? 0 : now - (i % 71) * day - i * 12000
    return {
      ...sample,
      id: 'SAMPLE' + i,
      created: (ended || now) - (i % 13) * day - i * 12000,
      ended,
      priority: i % 3 ? 3 : 1,
      approval: i % 5 ? '' : 'Pending',
      due: i % 6 ? ended + ((i % 7) - 3) * hour : 0,
    }
  })
  await db.transaction((q) =>
    q(
      "INSERT INTO galactique_records(id,doc) SELECT v->>'id',v FROM jsonb_array_elements($1::jsonb) v",
      [JSON.stringify(fixtures)],
    ),
  )
  const all: Item[] = []
  let after = ''
  do {
    const page = await call('query?table=walkup&limit=250&after=' + after)
    all.push(...page.rows)
    after = page.next
  } while (after)
  for (const days of [7, 30, 60]) {
    const result = await call('metrics?table=walkup&days=' + days)
    assert.equal(result.spark.length, 18)
    for (const point of result.spark) {
      const t = result.now - (17 - point.n) * 24000000
      const active = all.filter((r) => r.created <= t && (!r.ended || r.ended > t))
      const timed = all.filter((r) => r.ended > t - days * day && r.ended <= t && r.due > 0)
      assert.equal(point.opened, active.length)
      assert.equal(point.critical, active.filter((r) => r.priority === 1).length)
      assert.equal(point.approvals, active.filter((r) => r.approval).length)
      assert.equal(
        point.rate,
        timed.length
          ? Math.round((timed.filter((r) => r.ended <= r.due).length * 1000) / timed.length) / 10
          : 0,
      )
    }
  }
})
test('Launch policy preserves active runs and idempotent replay, rejects stale changes and allows later resume', async () => {
  const slug = 'launch-test'
  await call('apps', { ...app, slug, name: 'Launch policy check' })
  const input = { name: 'Initial entry', token: 'launch-0001', revision: 1 }
  const path = 'apps/' + slug + '/start'
  const policy = 'launch-policy/' + slug
  const original = await call(path, input)
  assert.equal((await call(policy)).paused, false)
  const pause = { version: 0, paused: true, reason: 'Wait for audit' }
  await assert.rejects(call(policy, pause, 8), /Administrator/)
  await call(policy, pause)
  await assert.rejects(call(policy, pause), /changed/)
  assert.equal((await call(path, input)).id, original.id)
  await finish(original.steps[0].record)
  const next = { ...input, token: 'launch-0002' }
  await assert.rejects(call(path, next), /paused/)
  assert.equal((await call('runs?app=' + slug)).length, 1)
  await call(policy, { version: 1, paused: false, reason: 'Audit complete' })
  assert.notEqual((await call(path, next)).id, original.id)
})
