import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { database } from '../server/storage.ts'
import type { Store } from '../server/storage.ts'
import { seed } from '../server/seed.ts'
import { dispatch } from '../server/router.ts'
import { Platform } from '../server/platform.ts'
import { base } from '../shared/catalog.ts'
import { people, day, hour } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'
import { metrics, impact } from '../shared/logic.ts'

let db: Store
before(async () => {
  db = await database('memory://')
  await db.transaction((q) => seed(q, false))
})
after(async () => db.close())
const call = (path: string, data?: unknown, person = 0, method = data ? 'POST' : 'GET') =>
  dispatch(db, people[person], new URL('/api/' + path, 'http://localhost'), method, data)
const create = (table: string, data: object = {}, person = 0): Promise<Item> =>
  call('records/' + table, { title: 'Test ' + table, ...data }, person)
const patch = (r: Item, change: object, person = 0): Promise<Item> =>
  call('records/' + r.id, { version: r.version, ...change }, person, 'PATCH')
const read = (r: Item, person = 0): Promise<Item> => call('records/' + r.id, undefined, person)
const children = (r: Item): Promise<Item[]> => call('records?parent=' + r.id)
test('Table metadata is unique, connected and well formed', () => {
  assert.equal(new Set(base.map((s) => s.key)).size, base.length)
  assert.equal(new Set(base.map((s) => s.prefix)).size, base.length)
  for (const s of base) {
    assert.equal(s.states.length, new Set(s.states).size)
    if (s.gate) assert.ok(s.states.slice(0, -1).includes(s.gate))
    assert.equal(new Set(s.fields.map((f) => f.label)).size, s.fields.length)
    for (const key of [...s.links, ...s.fields.map((f) => f.ref).filter(Boolean)])
      assert.ok(
        base.find((s) => s.key === key),
        String(key),
      )
  }
})
test('All built-in tables can create, retrieve and update records', async () => {
  let req = '',
    item = ''
  for (const s of base) {
    const fields = Object.fromEntries(
      s.fields
        .filter((f) => f.required)
        .map((f) => [
          f.label,
          ({ Start: '2030-01-01T09:00', End: '2030-01-01T10:00' } as Record<string, string>)[f.label] ||
            'Test',
        ]),
    )
    if (s.key === 'supplier_update') {
      const underReview = await patch(await create('supplier'), { to: 'Review' })
      const supplier = await patch(underReview, { decision: 'Approved' })
      Object.assign(fields, { Supplier: supplier.id, Country: 'Canada' })
    }
    const r = await create(s.key, {
      fields,
      parent: s.key === 'request_item' ? req : s.key === 'catalog_task' ? item : '',
    })
    if (s.key === 'request') req = r.id
    if (s.key === 'request_item') item = (await patch(r, { decision: 'Approved' })).id
    assert.equal((await read(r)).table, s.key)
    const updated = await patch(await read(r), { patch: { priority: 2 } })
    assert.equal(updated.priority, 2)
  }
})
test('Incident prioritization, version conflicts, holds, resolution and reopening', async () => {
  let r = await create('incident', { fields: { Impact: 'Enterprise', Urgency: 'Immediate' } })
  assert.equal(r.priority, 1)
  assert.equal(r.due - r.created, 4 * hour)
  await assert.rejects(patch(r, { to: 'Closed' }), /Invalid transition/)
  const old = r
  r = await patch(r, { to: 'In progress' })
  await assert.rejects(patch(old, { note: 'Stale' }), /Refresh/)
  await assert.rejects(patch(r, { to: 'On hold' }), /reason/)
  r = await patch(r, { to: 'On hold', note: 'Caller away' })
  assert.ok(r.paused)
  r = await patch(r, { to: 'In progress' })
  assert.equal(r.paused, 0)
  assert.ok(r.due >= old.due)
  await assert.rejects(patch(r, { to: 'Resolved' }), /notes/)
  r = await patch(r, { to: 'Resolved', note: 'Service restored' })
  assert.equal(r.resolution, 'Service restored')
  r = await patch(r, { to: 'In progress' })
  assert.equal(r.resolution, '')
})
test('A change requires a window, approval and role checks', async () => {
  let r = await create('change')
  r = await patch(r, { to: 'Assess' })
  await assert.rejects(patch(r, { to: 'Authorize' }), /window/)
  r = await patch(r, {
    patch: {
      fields: {
        Start: '2027-01-01T09:00',
        End: '2027-01-01T10:00',
        'Implementation plan': 'deploy',
        'Backout plan': 'revert',
      },
    },
  })
  r = await patch(r, { to: 'Authorize' })
  await assert.rejects(patch(r, { to: 'Scheduled' }), /transition/)
  await assert.rejects(patch(r, { decision: 'Approved' }, 2), /Approval role/)
  r = await patch(r, { decision: 'Approved' }, 1)
  assert.equal(r.state, 'Scheduled')
  await assert.rejects(patch(r, { patch: { title: 'Misleading edit' } }), /locked/)
})
test('Employee request → approval → fulfillment task → automatic closure', async () => {
  const r = await call(
    'orders',
    { name: 'Laptop refresh', option: 'ThinkPad X1', quantity: 2, details: 'Engineering' },
    8,
  )
  assert.equal(r.fields.Cost, '2598')
  const [child] = await children(r)
  assert.equal(child.approval, 'Pending')
  await assert.rejects(patch(child, { decision: 'Approved' }, 8))
  await assert.rejects(patch(child, { decision: 'Rejected' }), /reason/)
  await patch(child, { decision: 'Approved' })
  assert.equal((await read(r)).state, 'In fulfillment')
  const [task] = await children(child)
  assert.equal(task.requester, people[8].name)
  const doing = await patch(task, { to: 'In progress' })
  await patch(doing, { to: 'Completed' })
  assert.equal((await read(r, 8)).state, 'Fulfilled')
  assert.equal((await read(child)).state, 'Fulfilled')
})
test('Rejected orders never produce fulfillment tasks', async () => {
  const r = await call(
    'orders',
    { name: 'Software license', option: 'Figma', quantity: 1, details: '' },
    8,
  )
  const [child] = await children(r)
  await patch(child, { decision: 'Rejected', note: 'Already provisioned' })
  assert.equal((await read(r)).state, 'Rejected')
  assert.equal((await children(child)).length, 0)
})
test('HR visibility, restricted work notes, read-only history and public comments', async () => {
  let r = await create('hr_case', { requester: people[8].name })
  await assert.rejects(read(r, 2), /unavailable/)
  r = await patch(r, { note: 'Private assessment', internal: true }, 4)
  const journal = await call('records/' + r.id + '/history', undefined, 8)
  assert.equal(journal.versions.length, 0)
  assert.ok(!JSON.stringify(journal).includes('Private assessment'))
  await assert.rejects(patch(r, { patch: { owner: people[8].name } }, 8), /comments/)
  await patch(r, { note: 'Follow up' }, 8)
  assert.equal((await read(r)).version, 3)
})
test('Attachments round trip through PostgreSQL with record permissions', async () => {
  const r = await create('hr_case')
  const key = await call('records/' + r.id + '/files', { name: 'receipt.txt', data: btoa('hello') })
  await assert.rejects(call('files/' + key.id, undefined, 2))
  const file = await call('files/' + key.id)
  assert.equal(new TextDecoder().decode(file.file), 'hello')
})
test('Onboarding activities and project children gate completion', async () => {
  const r = await create('journey', { fields: { Employee: 'Morgan', Event: 'Onboarding' } })
  assert.equal((await children(r)).length, 3)
  const started = await patch(r, { to: 'In progress' })
  await assert.rejects(patch(started, { to: 'Completed' }), /child/)
})
test('A reservation cannot overlap another booking for the same room', async () => {
  const fields = { Space: 'Laguna', Start: '2030-01-12T08:00', End: '2030-01-12T09:00' }
  await create('reservation', { fields })
  await assert.rejects(create('reservation', { fields }), /already booked/)
  await create('reservation', { fields: { ...fields, Space: 'Marin' } })
})
test('Reconciliation deduplicates serials and applies precedence per field', async () => {
  const one = await call('reconcile', {
    serial: 'XS',
    title: 'Device',
    source: 'Discovery',
    fields: { Location: 'NY' },
  })
  const two = await call('reconcile', {
    serial: 'XS',
    title: 'Rename',
    source: 'Manual',
    fields: { Location: 'CA', Class: 'Server' },
  })
  assert.equal(one.record.id, two.record.id)
  assert.equal(two.record.fields.Location, 'NY')
  assert.equal(two.record.fields.Class, 'Server')
  assert.deepEqual(two.ignored, ['Location', 'Title'])
  await db.transaction((q) =>
    q('UPDATE galactique_sources SET stamp=$1 WHERE record=$2', [Date.now() - 8 * day, one.record.id]),
  )
  const fresh = await call('reconcile', {
    serial: 'XS',
    title: 'Renamed',
    source: 'Inventory',
    fields: { Location: 'CA' },
  })
  assert.equal(fresh.record.fields.Location, 'CA')
  const app = await create('ci', { related: [fresh.record.id] })
  const service = await create('service', { fields: { 'Root item': app.id } })
  assert.deepEqual(impact([fresh.record, app, service], fresh.record.id), [
    { id: app.id, depth: 1 },
    { id: service.id, depth: 2 },
  ])
})
test('Failed batch and import roll back even their first successful change', async () => {
  const r = await create('incident')
  await assert.rejects(
    call('batch', [
      { id: r.id, version: 1, patch: { priority: 1 } },
      { id: 'bogus', version: 1, patch: { priority: 1 } },
    ]),
  )
  assert.equal((await read(r)).version, 1)
  await assert.rejects(
    call('import', [
      { table: 'case', data: { title: 'Should rollback' } },
      { table: 'incident', data: { title: '' } },
    ]),
  )
  assert.equal((await call('records?q=rollback')).length, 0)
})
test('New apps inherit fields, approval gates, rules and scheduled escalation', async () => {
  const spec = {
    key: 'loans',
    prefix: 'LOANS',
    label: 'Equipment loans',
    group: 'Operations',
    states: ['New', 'Review', 'Approved', 'Completed'],
    gate: 'Review',
    fields: [{ label: 'Tool', type: 'text', required: true }],
    sla: 12,
  }
  await assert.rejects(call('tables', spec, 8), /Administrator/)
  await call('tables', spec)
  await assert.rejects(create('loans'), /Required/)
  const flow = {
    name: 'Route loan',
    table: 'loans',
    when: 'created',
    condition: 'Tool',
    equals: 'Drill',
    active: true,
    actions: [
      { kind: 'route', value: 'Infrastructure' },
      { kind: 'create', value: 'task' },
    ],
  }
  await call('flows', flow)
  const r = await create('loans', { fields: { Tool: 'Drill' } })
  assert.equal(r.due - r.created, 12 * hour)
  assert.equal(r.group, 'Infrastructure')
  assert.equal((await children(r)).length, 1)
  const review = await patch(r, { to: 'Review' })
  assert.equal(review.approval, 'Pending')
  await call('flows', {
    ...flow,
    name: 'Loan breach',
    when: 'breached',
    actions: [{ kind: 'notify', value: 'Overdue' }],
  })
  await db.transaction(async (q) => {
    await q("UPDATE galactique_records SET doc=jsonb_set(doc,'{due}','100') WHERE id=$1", [r.id])
    const app = await new Platform(q, people[0]).load()
    await app.tick()
    await app.tick()
    const j = await app.history(r.id)
    assert.equal(j.events.filter((e) => e.kind === 'Notification').length, 1)
  })
})
test('Knowledge remains unpublished until reviewed', async () => {
  let r = await create('knowledge', { description: 'Runbook', fields: { Audience: 'Everyone' } })
  await assert.rejects(read(r, 8))
  r = await patch(r, { to: 'Review' })
  r = await patch(r, { decision: 'Approved' })
  assert.equal((await read(r, 8)).state, 'Published')
})
test('Pricing, cloud budgets, risk scoring and license metrics', () => {
  assert.equal(
    metrics({ table: 'quote', fields: { Quantity: '2', 'Unit price': '500', 'Discount (%)': '10' } })
      .Total,
    '$900.00',
  )
  assert.equal(metrics({ table: 'cloud', fields: { Budget: '550', Spend: '450' } }).Remaining, '$100.00')
  assert.equal(metrics({ table: 'risk', fields: { Likelihood: '3', Impact: '5' } })['Risk score'], '15')
  assert.equal(
    metrics({ table: 'license', fields: { 'Purchased seats': '10', 'Assigned seats': '12' } })[
      'Available seats'
    ],
    '-2',
  )
})
test('Disk workspace reopens with sample history, unique IDs and user edits', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'galactique-db-'))
  let disk = await database(dir)
  try {
    await disk.transaction((q) => seed(q, true))
    const newId = await disk.transaction(async (q) => {
      const app = await new Platform(q, people[0]).load()
      await app.collect('true') // explicit fixture audit
      const active = app.items.filter((r) => !r.ended && r.table === 'incident')
      assert.equal(active.length, new Set(active.map((r) => r.title)).size)
      assert.ok(app.items.length > 900)
      assert.equal(new Set(app.items.map((r) => r.table)).size, base.length)
      for (const r of app.items) app.validate(app.schema(r.table), r)
      const ids = app.items.map((r) => r.id)
      const r = await app.create('incident', { title: 'Disk', priority: 1 })
      assert.equal(r.group, 'Infrastructure')
      assert.ok(!ids.includes(r.id))
      return r.id
    })
    await disk.close()
    disk = await database(dir)
    await disk.transaction((q) => seed(q, true))
    const doc = await dispatch(
      disk,
      people[0],
      new URL('http://localhost/api/records/' + newId),
      'GET',
      null,
    )
    assert.equal(doc.title, 'Disk')
  } finally {
    await disk.close()
    await rm(dir, { recursive: true, force: true })
  }
})
test('Events group by source and message key and open only one critical incident', async () => {
  const fields = { Source: 'test', 'Message key': 'region:network' }
  const first = await create('event', { fields })
  const second = await create('event', { fields, priority: 1 })
  const third = await create('event', { fields, priority: 1 })
  assert.equal(third.fields.Occurrences, '3')
  assert.equal(first.id, second.id)
  assert.equal((await children(first)).length, 1)
})
test('Quote approval, acceptance, parent opportunity and order conversion', async () => {
  const opp = await create('opportunity')
  let quote = await create('quote', {
    parent: opp.id,
    fields: { Product: 'Support', Quantity: '2', 'Unit price': '500', 'Discount (%)': '10' },
  })
  await assert.rejects(create('order', { parent: quote.id }), /Accept/)
  quote = await patch(quote, { to: 'Review' })
  quote = await patch(quote, { decision: 'Approved' })
  quote = await patch(quote, { to: 'Sent' })
  quote = await patch(quote, { to: 'Accepted' })
  assert.equal((await read(opp)).state, 'Won')
  const order = await create('order', { parent: quote.id })
  assert.equal(order.fields.Amount, '900')
  await assert.rejects(create('order', { parent: quote.id }), /already exists/)
})
test('Invoice review requires agreement with a received PO and prevents duplicate payments', async () => {
  const po = await create('purchase', {
    fields: { Product: 'Screen', Quantity: '2', 'Unit price': '150' },
  })
  const review = await patch(po, { to: 'Review' })
  const ordered = await patch(review, { decision: 'Approved' })
  const start = () => create('invoice', { fields: { 'Purchase order': po.id, Amount: '275' } })
  let invoice = await patch(await start(), { to: 'Matching' })
  await assert.rejects(patch(invoice, { to: 'Review' }), /receipt/)
  await patch(ordered, { to: 'Received' })
  await assert.rejects(patch(invoice, { to: 'Review' }), /total/)
  invoice = await patch(invoice, { patch: { fields: { Amount: '300' } } })
  invoice = await patch(invoice, { to: 'Review' })
  assert.equal((await patch(invoice, { decision: 'Approved' })).state, 'Paid')
  const duplicate = await patch(await start(), { to: 'Matching' })
  const matches = await patch(duplicate, { patch: { fields: { Amount: '300' } } })
  await assert.rejects(patch(matches, { to: 'Review' }), /already/)
})
test('Failed controls automatically create a remediation issue', async () => {
  let r = await create('control', { fields: { 'Test result': 'Fail', Evidence: 'Missing review' } })
  r = await patch(r, { to: 'Attest' })
  r = await patch(r, { to: 'Review' })
  r = await patch(r, { decision: 'Approved' })
  assert.equal((await children(r))[0].table, 'issue')
})
test('F02 · A reviewed sourcing request links to its purchase and contract', async () => {
  const request = await create('sourcing', { fields: { Category: 'Shipping', Budget: '800' } })
  const review = await patch(request, { to: 'Review' })
  assert.equal(review.approval, 'Pending')
  const approved = await patch(review, { decision: 'Approved' })
  for (const table of ['purchase', 'contract']) await create(table, { parent: approved.id })
  assert.deepEqual((await children(approved)).map((c) => c.table).sort(), ['contract', 'purchase'])
})
test('G03 · A supplier assessment retains the questionnaire and score after review', async () => {
  const fields = {
    Supplier: (await create('supplier')).id,
    Questionnaire: 'Packaging verified',
    Score: '81',
  }
  const review = await patch(await create('vendor', { fields }), { to: 'Review' })
  await patch(review, { decision: 'Approved' })
  const saved = await read(review)
  assert.equal(saved.state, 'Approved')
  for (const [key, value] of Object.entries(fields)) assert.equal(saved.fields[key], value)
})
test('G05 · Only authorized staff can read the incident and linked response task', async () => {
  const incident = await patch(await create('security'), { to: 'Analysis' }, 6)
  const task = await create(
    'security_task',
    { parent: incident.id, fields: { Evidence: 'Shift log' } },
    6,
  )
  assert.equal((await read(task, 6)).fields.Evidence, 'Shift log')
  for (const row of [incident, task]) await assert.rejects(read(row, 2), /unavailable/)
})
test('G06 · Contract review gates signing and keeps legal terms private', async () => {
  const matter = await create('legal')
  const contract = await create('contract', { parent: matter.id, fields: { Terms: 'Two deliveries' } })
  const review = await patch(contract, { to: 'Review' })
  await assert.rejects(patch(review, { to: 'Signing' }))
  await patch(review, { decision: 'Approved' })
  const signed = await read(review, 9)
  assert.equal(signed.state, 'Signing')
  assert.equal(signed.fields.Terms, 'Two deliveries')
  await assert.rejects(read(review, 2), /unavailable/)
})
test('Dispatch requires an assignment and checks overlapping visits', async () => {
  const first = await create('visit')
  await assert.rejects(patch(first, { to: 'Assigned' }), /assignee/)
  const data = {
    owner: people[10].name,
    fields: { Location: 'Warehouse', Start: '2028-02-01T08:00', End: '2028-02-01T09:00' },
  }
  const ready = await patch(first, { patch: data })
  await patch(ready, { to: 'Assigned' })
  await assert.rejects(create('visit', data), /booked/)
})
test('Configuration packages install dependencies in order and roll back conflicts', async () => {
  const common = { group: 'Service Desk', states: ['Open', 'Completed'], fields: [] }
  const rates = { ...common, key: 'rates', label: 'Rates', prefix: 'RATE' }
  const bids = {
    ...common,
    key: 'bids',
    label: 'Bids',
    prefix: 'BID',
    fields: [{ label: 'Rate', type: 'reference', ref: 'rates' }],
  }
  const rule = {
    name: 'Route bids',
    table: 'bids',
    when: 'created',
    active: true,
    condition: '',
    equals: '',
    actions: [{ kind: 'route', value: 'Sales' }],
  }
  await assert.rejects(call('package', { tables: [bids], flows: [] }), /Missing/)
  await assert.rejects(
    call('package', { tables: [bids, rates], flows: [{ ...rule, table: 'unknown' }] }),
    /Unknown/,
  )
  await call('package', { tables: [bids, rates], flows: [rule] })
  const r = await create('rates')
  const bid = await create('bids', { fields: { Rate: r.id } })
  assert.equal(bid.group, 'Sales')
  await assert.rejects(call('package', { tables: [bids, rates], flows: [rule] }), /already exists/)
})
test('Transition report ignores intervening notes and hides confidential paths', async () => {
  const a = await create('legal')
  const b = await patch(a, { note: 'Work in progress', internal: true })
  const c = await patch(b, { to: 'Triage' })
  const report = await call('transitions?days=30&table=legal')
  const edge = report.find((e: any) => e.records.includes(c.id))
  assert.equal(edge.from, 'Submitted')
  assert.equal(edge.to, 'Triage')
  assert.equal(edge.duration, c.updated - a.updated)
  assert.deepEqual(await call('transitions?days=30&table=legal', undefined, 2), [])
})
test('Decision tables select a route and can create a named follow-up', async () => {
  const actions = [
    {
      kind: 'decide',
      value: 'Channel',
      rows: [
        { equals: 'Email', group: 'Sales', priority: '2' },
        { equals: 'Phone', group: 'Operations', priority: '1' },
      ],
    },
    { kind: 'create', value: 'task', title: 'Follow up on {id}' },
  ]
  await call('flows', {
    name: 'Case routing',
    when: 'created',
    condition: '',
    equals: '',
    active: true,
    table: 'case',
    actions,
  })
  const r = await create('case', { fields: { Channel: 'Email' } })
  assert.equal(r.group, 'Sales')
  assert.equal(r.priority, 2)
  assert.equal((await children(r))[0].title, 'Follow up on ' + r.id)
  const fallback = await create('case', { fields: { Channel: 'Portal' } })
  assert.equal(fallback.group, 'Customer Care')
})
test('Snapshot review detects missing inventory, rejects stale and tampered proposals and preserves stronger discovery data', async () => {
  const item = { serial: 'GW-99', title: 'Gateway', fields: { Location: 'Seattle' } }
  const second = { serial: 'GW-98', title: 'Spare' }
  const feed = { source: 'Inventory', feed: 'west', items: [item, second] }
  await assert.rejects(call('inventory', feed, 8), /Administrator/)
  await assert.rejects(call('inventory', { ...feed, items: [item, item] }), /Duplicate/)
  const preview = await call('inventory', feed)
  assert.equal(preview.rows.length, 2)
  assert.equal((await call('query?table=ci&field=Serial+number&value=GW-99')).total, 0)
  await assert.rejects(call('inventory', { ...feed, items: [item], confirm: preview.hash }), /changed/)
  await call('inventory', { ...feed, confirm: preview.hash })
  await assert.rejects(call('inventory', { ...feed, confirm: preview.hash }), /changed/)
  const later = { ...feed, items: [item] }
  const before = await call('inventory', later)
  assert.deepEqual(before.missing, ['GW-98'])
  const { record } = await call('reconcile', {
    ...item,
    source: 'Discovery',
    fields: { Location: 'Boston' },
  })
  await assert.rejects(call('inventory', { ...later, confirm: before.hash }), /changed/)
  const fresh = await call('inventory', later)
  assert.ok(fresh.rows[0].ignored.includes('Location'))
  await call('inventory', { ...later, confirm: fresh.hash })
  assert.equal((await read(record)).fields.Location, 'Boston')
  assert.equal((await call('query?table=ci&field=Serial+number&value=GW-98')).total, 1)
})

test('Source replacement enforces current audiences, removal, stale imports and attribution', async () => {
  const doc = {
    id: 'a',
    title: 'Runbook',
    link: 'https://example.org/source',
    audience: 'Service Desk',
    body: 'renewal',
  }
  const snapshot = { source: 'Approved articles', version: 0, pages: [doc] }
  await assert.rejects(call('library', snapshot, 2), /Administrator/)
  await assert.rejects(call('library', { ...snapshot, pages: [{ ...doc, link: 'javascript:bad' }] }))
  await call('library', snapshot)
  assert.deepEqual((await call('library?q=renewal', undefined, 2)).pages, [doc])
  assert.equal((await call('library', undefined, 8)).pages.length, 0)
  await assert.rejects(call('library', snapshot), /Refresh/)
  await call('library', { ...snapshot, version: 1, pages: [{ ...doc, audience: 'Finance' }] })
  assert.equal((await call('library', undefined, 2)).pages.length, 0)
  assert.equal((await call('library', undefined, 7)).source, snapshot.source)
  await call('library', { ...snapshot, version: 2, pages: [] })
  assert.equal((await call('library', undefined, 7)).source, '')
})

import { seal, unseal } from '../shared/sealed.ts'
test('Protected note and file require a current key and owner, including after recovery and rotation', async () => {
  const r = await create('incident')
  const path = 'protected/' + r.id
  const content = { note: 'example content', file: { name: 'sample.txt', bytes: 'YWJj' } }
  const first = await seal(r.id, 1, content)
  assert.equal((await call(path)).version, 0)
  await call(path, { doc: first.doc })
  await assert.rejects(call(path, undefined, 2), /creator/)
  const data = await call(path)
  assert.ok(!JSON.stringify(data).includes('sample.txt'))
  assert.deepEqual((await unseal(r.id, data, first.key)).content, content)
  await assert.rejects(unseal('other', data, first.key))
  await assert.rejects(unseal(r.id, { ...data, payload: '1234' + data.payload.slice(4) }, first.key))
  const recovered = await unseal(r.id, data, first.backup)
  const next = await seal(r.id, 2, recovered.content)
  await assert.rejects(call(path, { doc: next.doc }), /Unlock/)
  await call(path, { doc: next.doc, previous: recovered.token })
  await assert.rejects(call(path, { doc: next.doc, previous: recovered.token }), /Refresh/)
  const current = await call(path)
  await assert.rejects(unseal(r.id, current, first.key))
  await assert.rejects(unseal(r.id, current, first.backup))
  assert.deepEqual((await unseal(r.id, current, next.key)).content, content)
})

test('Delegated task procedure binds approval, actor, timeout, rollback and all task versions', async () => {
  const a = await create('task', { owner: people[2].name }),
    b = await create('task', { owner: people[2].name })
  const draft = { action: 'propose', tasks: [a.id, b.id], to: people[3].name }
  const action = (p: { id: string; revision: number }, action: string, person = 0) =>
    call('procedures', { id: p.id, revision: p.revision, action }, person)
  await assert.rejects(call('procedures', draft, 8), /access/)
  await assert.rejects(call('procedures', { ...draft, tasks: Array(11).fill(a.id) }))
  const plan = await call('procedures', draft)
  await assert.rejects(action(plan, 'approve'), /independent/)
  await assert.rejects(action(plan, 'run'), /approved/)
  const accepted = await action(plan, 'approve', 1)
  await assert.rejects(action(accepted, 'run', 1), /proposer/)
  const applied = await action(accepted, 'run')
  assert.equal((await read(a)).owner, draft.to)
  await assert.rejects(action(accepted, 'run'), /Refresh/)
  const reverted = await action(applied, 'undo')
  assert.equal((await read(b)).owner, b.owner)
  assert.equal(reverted.history.length, 4)
  const another = await action(await call('procedures', draft), 'approve', 1)
  await patch(await read(b), { note: 'another change' })
  await assert.rejects(action(another, 'run'), /Task changed/)
  assert.equal((await read(a)).owner, a.owner)
  const stale = await call('procedures', draft)
  await db.transaction((q) =>
    q("UPDATE galactique_config SET doc=jsonb_set(doc,'{expires}','0'::jsonb) WHERE id=$1", [
      'procedure:' + stale.id,
    ]),
  )
  await assert.rejects(action(stale, 'approve', 1), /expired/)
})
