import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { agent } from '../server/agent.ts'
import { people } from '../shared/model.ts'
import type { Item, Person } from '../shared/model.ts'
import type { Thread } from '../shared/agent.ts'
import { dispatch } from '../server/router.ts'
import { database } from '../server/storage.ts'
import type { Store } from '../server/storage.ts'
import { predict } from '../server/work-analysis.ts'
let db: Store
const [admin] = people
const url = (p: string) => new URL('/api/' + p, 'http://localhost')
const get = (p: string, who = admin) => dispatch(db, who, url(p), 'GET', null)
const create = (table: string, title: string, data: object = {}) =>
  dispatch(db, admin, url('records/' + table), 'POST', { title, ...data })
const next = (r: Item, to: string) =>
  dispatch(db, admin, url('records/' + r.id), 'PATCH', {
    version: r.version,
    to,
    note: 'Replaced faulty part',
  })
const ask = async (prompt: string, who: Person = admin) =>
  ((await agent(db, who, url('agent'), 'POST', { prompt, local: true })) as Thread).messages[0]
before(async () => {
  db = await database('memory://')
})
after(async () => db.close())
test('Account history connects cases and delivery through permitted paths only', async () => {
  const account = await create('account', 'West customer')
  const order = await create('telecom', 'Branch circuit', {
    fields: { Account: account.id, Site: 'Lake', Circuit: 'TEST-C' },
  })
  const service = await create('case', 'Broadband outage', { fields: { Account: account.id } })
  const incident = await create('incident', 'Network alarm', { related: [service.id] })
  await create('legal', 'Privileged advice', { related: [service.id] })
  const user = people.find((u) => u.name === 'Reese Patel')!
  const report = await get('connections/' + account.id, user)
  assert.deepEqual(report.links.map((x: any) => x.id).sort(), [incident.id, service.id].sort())
  assert.equal(report.links.find((x: any) => x.id === incident.id).via, service.id)
  const owner = await get('connections/' + account.id)
  assert.match(owner.links.find((x: any) => x.id === order.id).detail, /TEST-C/)
  const q = await ask('Customer overview ' + account.id, user)
  assert.match(q.answer, /Network alarm/)
  assert.doesNotMatch(JSON.stringify(q), /Privileged advice|Branch circuit/)
  await assert.rejects(get('connections/' + account.id, people[8]))
})
test('Similarity suggestions require agreement, cite recent examples and never reassign', async () => {
  const row = await create('case', 'Missing adapter delivery')
  const finished: Item[] = []
  for (const group of ['Sales', 'Sales', 'Customer Care']) {
    let r = await create('case', 'Missing adapter delivery', { group })
    for (const state of ['Open', 'Solution proposed', 'Closed']) r = await next(r, state)
    finished.push(r)
  }
  assert.equal(predict(row, [finished[0]]).routing, undefined)
  assert.equal(predict(row, finished.slice(1)).routing, undefined)
  const suggestion = await ask('Who should handle ' + row.id + '?')
  assert.match(suggestion.answer, /Sales handled 2 of 3/)
  assert.equal(suggestion.sources.length, 4)
  assert.equal((await get('records/' + row.id)).version, 1)
  const repeats = await ask('What should we automate?')
  assert.match(repeats.answer, /3 completions/)
  assert.equal(repeats.sources.length, 1)
})
test('Natural queries reproduce filtered lists, breakdowns and contract terms', async () => {
  const q = await ask('How many open incidents do we have?')
  assert.match(q.answer, /1 matching records/)
  assert.equal(q.sources.length, 1)
  const report = await ask('Break down incidents by group over the last 30 days')
  assert.match(report.answer, /Service Desk · 1 open of 1/)
  const contract = await create('contract', 'Subscription', {
    fields: { Counterparty: 'Example', End: '2028-01-31', Terms: 'Renew with written notice.' },
  })
  const text = await ask('When does ' + contract.id + ' expire?')
  assert.match(text.answer, /2028-01-31/)
  assert.match(text.answer, /written notice/)
  await assert.rejects(ask('When does ' + contract.id + ' expire?', people[8]))
})
test('Alert spikes count independent event records and exposure summaries require staff rights', async () => {
  for (let i = 0; i < 3; i++)
    await create('event', 'Alert ' + i, { fields: { Source: 'Storage', 'Message key': 'Test-' + i } })
  const report = await get('analysis/bursts')
  assert.equal(report.total, 1)
  assert.equal(report.rows[0].count, 3)
  const item = await create('exposure', 'Review advisory', {
    fields: { 'Due date': '2024-03-01', Score: '9' },
  })
  const risks = await get('analysis/risk')
  assert.equal(risks.rows[0].id, item.id)
  assert.match(risks.rows[0].detail, /Past target/)
  for (const p of ['risk', 'bursts', 'repeats'])
    await assert.rejects(get('analysis/' + p, people[8]), /No eligible/)
})
test('Redacted alert patterns group changing hosts without echoing message data', async () => {
  for (const [i, name] of ['alpha-private', 'beta-private', 'gamma-private'].entries())
    await create('event', 'Connection timeout: ' + name + ' 12345', {
      fields: { Source: 'Ops', 'Message key': 'abc-' + i },
    })
  const a = await get('analysis/patterns')
  assert.equal(a.rows[0].title, 'connection timeout …')
  assert.equal(a.rows[0].count, 3)
  assert.doesNotMatch(JSON.stringify(a), /private|12345/)
  await assert.rejects(get('analysis/patterns', people[8]), /No eligible/)
})
test('Dashboard reads have fixed projections, enforce row limits and refresh after a change', async () => {
  const r = await create('incident', 'Private issue', { priority: 1 })
  const path = 'analytics/incident?by=priority&limit=1'
  const before = await get(path)
  assert.ok((await get('analytics')).tables.some((s: any) => s.name === 'incident'))
  assert.equal(before.rows.length, 1)
  assert.doesNotMatch(JSON.stringify(before), /Private issue/)
  const totals = () =>
    get('analytics/incident?by=team').then((a) => a.rows.reduce((n: number, v: any) => n + v.open, 0))
  const total = await totals()
  await next(await next(await next(r, 'In progress'), 'Resolved'), 'Closed')
  assert.equal(await totals(), total - 1)
  await assert.rejects(get(path + '&q=private'))
  await assert.rejects(get('analytics/incident?by=description'))
  await assert.rejects(get(path, people[8]), /Staff/)
  await assert.rejects(
    get(
      'analytics/incident',
      people.find((p) => p.name === 'Alexis Grant'),
    ),
    /unavailable/,
  )
})
