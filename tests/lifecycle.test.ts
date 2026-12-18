import { guideExamples } from '../server/guide-examples.ts'
import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { base, catalog } from '../shared/catalog.ts'
import { people } from '../shared/model.ts'
import type { Item, Draft } from '../shared/model.ts'
import { builtins } from '../shared/apps.ts'
import type { Run } from '../shared/apps.ts'
import { database } from '../server/storage.ts'
import type { Store } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'

let db: Store
before(async () => {
  db = await database('memory://')
})
after(async () => db.close())
const api = (path: string, data?: unknown, method = data ? 'POST' : 'GET') =>
  dispatch(db, people[0], new URL('/api/' + path, 'http://localhost'), method, data)
const get = (id: string): Promise<Item> => api('records/' + id)
const edit = (item: Item, data: unknown): Promise<Item> =>
  api('records/' + item.id, { version: item.version, ...(data as object) }, 'PATCH')
const create = (model: string, draft: Partial<Draft> = {}): Promise<Item> =>
  api('records/' + model, { title: 'Lifecycle ' + model, description: 'Test delivery plan', ...draft })
const window = { Start: '2030-02-01T08:00', End: '2030-02-01T09:00' }
const fields: Record<string, Record<string, string>> = {
  pipeline: guideExamples().find(([key]) => key === 'pipeline')![2],
  promotion: guideExamples().find(([key]) => key === 'promotion')![2],
  change: {
    ...window,
    'Implementation plan': 'Apply revised settings',
    'Backout plan': 'Restore previous version',
  },
  reservation: { Space: 'Conference A', ...window },
  outage: { Start: '2020-01-01T00:00' },
  asset: { 'Assigned to': 'Sam Taylor' },
  journey: { Employee: 'Sam Taylor' },
  risk: { Likelihood: '3', Impact: '4' },
  control: { Evidence: 'Audit log', 'Test result': 'Pass' },
  quote: { Product: 'Display', Quantity: '2', 'Unit price': '150' },
  purchase: { Product: 'Display', Quantity: '2', 'Unit price': '150' },
  work_order: { Location: 'South', ...window },
  visit: { Location: 'North', ...window },
}
function fixture(model: string) {
  return {
    fields: fields[model] || {},
    ...(['work_order', 'visit'].includes(model) ? { owner: 'Daniel Kim' } : {}),
  }
}
// Drive the documented happy path via public commands, independently of the
// engine's next() implementation. Assert each saved state and approval gate.
async function progress(row: Item, target?: string) {
  const model = base.find((s) => s.key === row.table)!
  const goal = target || model.states.at(-1)
  for (
    let index = model.states.indexOf(row.state) + 1;
    index < model.states.length && row.state !== goal;
    index++
  ) {
    const to = model.states[index]
    const before = row.version
    if (row.state === model.gate) assert.equal(row.approval, 'Pending')
    row = await edit(
      row,
      row.approval === 'Pending' ? { decision: 'Approved' } : { to, note: 'Verified outcome' },
    )
    assert.equal(row.state, to, model.key)
    assert.equal(row.version, before + 1)
  }
  assert.equal(row.state, goal)
  if (!target) assert.ok(row.ended, model.key + ' did not finish')
  return row
}
for (const model of base.filter((x) => !['request', 'request_item', 'catalog_task'].includes(x.key))) {
  test('Lifecycle • ' + model.label, async () => {
    const data: Partial<Draft> = fixture(model.key)
    if (model.key === 'supplier_update') {
      const supplier = await progress(await create('supplier'), 'Active')
      data.fields = { Supplier: supplier.id, Contact: 'New Contact' }
    }
    if (model.key === 'invoice') {
      const order = await progress(await create('purchase', fixture('purchase')), 'Received')
      data.fields = { 'Purchase order': order.id, Amount: '300' }
    }
    const sample = guideExamples().find(([key]) => key === model.key)
    if (sample) {
      data.fields = { ...sample[2] }
      for (const [key, value] of Object.entries(data.fields!)) {
        if (value.startsWith('@')) data.fields![key] = (await create(value.slice(1))).id
      }
      const blank = await create(model.key)
      await assert.rejects(edit(blank, { to: model.states[1] }), /Complete before/)
    }
    if (['care', 'retail'].includes(model.key)) data.owner = people[0].name
    if (model.key === 'dispute_appeal') {
      const original = await progress(
        await create('dispute', {
          fields: {
            ...guideExamples().find(([k]) => k === 'dispute')![2],
            'Transaction reference': 'TX-appeal',
          },
        }),
      )
      data.fields!['Original dispute'] = original.id
    }
    const item = await create(model.key, data)
    assert.equal(item.state, model.states[0])
    if (model.key === 'journey') {
      const tasks: Item[] = await api('records?parent=' + item.id)
      assert.equal(tasks.length, 3)
      for (const child of tasks) await progress(child)
    }
    const end = await progress(item)
    const history = await api('records/' + end.id + '/history')
    assert.equal(history.versions.length, end.version)
    assert.equal(history.versions[0].state, model.states.at(-1))
  })
}
for (const service of catalog) {
  test('Fulfillment • ' + service.name, async () => {
    const request = await api('orders', {
      name: service.name,
      quantity: 2,
      option: service.options.at(-1),
      details: 'For the new office',
    })
    const [item] = await api('records?parent=' + request.id)
    assert.equal(item.table, 'request_item')
    assert.equal(item.approval, 'Pending')
    await edit(item, { decision: 'Approved' })
    const [task] = await api('records?parent=' + item.id)
    assert.equal(task.table, 'catalog_task')
    await progress(task)
    for (const id of [request.id, item.id]) assert.equal((await get(id)).state, 'Fulfilled')
  })
}
for (const app of builtins) {
  test('Publish and run • ' + app.name, async () => {
    const revision = app.revision + 1
    await api('apps', { ...app, revision })
    if (!app.steps.length) return
    let run: Run = await api('apps/' + app.slug + '/start', {
      name: 'Acceptance',
      revision,
      token: crypto.randomUUID(),
    })
    for (let i = 0; i < app.steps.length; i++) {
      const step = run.steps[i]
      assert.equal(step.state, 'Active', step.title)
      let item = await get(step.record!)
      if (step.link !== undefined) assert.ok(item.related.includes(run.steps[step.link].record!))
      if (item.table === 'invoice') {
        assert.equal(item.fields.Amount, '300')
        assert.equal(item.fields['Purchase order'], run.steps[1].record)
      }
      if (fields[item.table]) item = await edit(item, { patch: fixture(item.table) })
      await progress(item, step.completeAt)
      run = await api('runs/' + run.id)
      assert.equal(run.steps[i].state, 'Completed')
    }
    assert.equal(run.state, 'Completed')
  })
}
