import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { guideBlocker, guideMetrics, guides } from '../shared/guides.ts'
import { guideExamples } from '../server/guide-examples.ts'
import { base } from '../shared/catalog.ts'
import { people } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'
import { dispatch } from '../server/router.ts'
import { database } from '../server/storage.ts'
import type { Store } from '../server/storage.ts'

let db: Store
before(async () => {
  db = await database('memory://')
})
after(async () => db.close())
const api = (path: string, data?: unknown, method = data ? 'POST' : 'GET', actor = people[0]) =>
  dispatch(db, actor, new URL('/api/' + path, 'http://localhost'), method, data)
const patch = (r: Item, body: object) => api('records/' + r.id, { version: r.version, ...body }, 'PATCH')
const change = (r: Item, to: string) => patch(r, { to })
const example = (key: string) => guideExamples().find(([k]) => k === key)![2]
const create = (key: string, fields: Item['fields'] = {}) =>
  api('records/' + key, { title: 'Demo ' + key, fields })

const cases: Record<string, [Item['fields'], RegExp]> = {
  dispute: [{ Credit: '150' }, /credit/i],
  dispute_appeal: [{ Decision: 'Uphold' }, /credit/i],
  ai_review: [{ Decision: 'Allow' }, /target/i],
  regulation: [{ 'Implemented on': '2031-04-24' }, /Delay response/i],
  care: [{ Finished: '2031-04-15T18:00' }, /Service recovery/i],
  manufacturing: [{ 'Repaired serial': 'OTHER' }, /serial/i],
  ot: [{ Verification: 'Fail' }, /verification/i],
  retail: [{ 'Recheck passes': '0' }, /recheck/i],
  exposure: [{ 'Exception through': '2032-05-01' }, /90 days/i],
  telecom: [{ 'Measured capacity (Mbps)': '500' }, /capacity/i],
  evidence: [{ 'Assets verified': '62' }, /population/],
  authorization: [{ 'Recheck date': '2000-01-01' }, /recheck/],
  disruption: [{ 'Recovery improvement': '' }, /Recovery improvement/],
  assessment: [{ 'First score (%)': '20' }, /Corrective action/],
  classification: [{ Disposition: 'Hold' }, /Hold reason/],
  perimeter: [{ Disposition: 'Remove' }, /Change reference/],
  image_finding: [{ 'Replacement digest': 'sha256:' + 'a'.repeat(64) }, /different/],
  intelligence: [{ Relevance: 'Affected' }, /Escalate/],
  promotion: [{ 'Checks passed': '33' }, /every check/],
  pipeline: [{ Failures: '1' }, /failures/],
  automation: [{ 'Trial runs': '1' }, /successful trial runs/],
  translation: [{ 'Translated text': 'Pedido enviado' }, /placeholder/],
  intake_design: [{ 'Completion hours': '49' }, /target/],
  experience: [{ 'Retest (s)': '28' }, /Follow-up reference/],
  rack: [{ Height: '50' }, /fit/],
  cloud_move: [{ 'Current monthly cost': '0' }, /baseline/],
  plant: [{ 'Commissioning check': 'Fail' }, /commissioning/],
  circuit_test: [{ 'Measured Mbps': '14', 'Escalation reference': 'Support' }, /Escalate/],
  store_plan: [{ Budget: '1000' }, /funding/],
  product_offer: [{ 'Unit price': '12' }, /margin/],
  agreement: [{ 'Committed units': '1.5' }, /whole/],
  partner: [{ Conflict: 'Unresolved' }, /conflict/],
  outreach: [{ 'First outcome': 'Stop' }, /stop request/],
  connectivity: [{ 'Available Mbps': '100' }, /available capacity/],
  allocation_pool: [{ 'Seats reclaimed': '10' }, /allocation/],
  product_issue: [{ Retest: 'Fail' }, /Verify/],
  growth: [{ 'Target (%)': '50' }, /higher/],
}
for (const [key, g] of Object.entries(guides))
  test('Decision rules • ' + g.label, () => {
    const s = base.find((x) => x.key === key)!
    const [changes, reason] = cases[key]
    const f = example(key)
    for (const [name, format] of g.stages) {
      for (const field of format.split(';').filter(Boolean))
        assert.ok(s.fields.some((x) => x.label === field.split(':')[0]))
      assert.equal(guideBlocker(key, name, f), '')
    }
    assert.match(guideBlocker(key, s.states.at(-1)!, { ...f, ...changes }), reason)
  })
test('C07 · Only active, unexpired partner registrations allow a linked opportunity', async () => {
  const fields: Item['fields'] = { ...example('partner'), Account: (await create('account')).id }
  for (const until of [fields['Valid until'], '2001-01-01']) {
    const row = await create('partner', { ...fields, 'Valid until': until })
    const lead = () => api('records/opportunity', { title: 'Kits', parent: row.id })
    const review = await change(await change(row, 'Submitted'), 'Review')
    await assert.rejects(lead(), /unexpired/)
    await patch(review, { decision: 'Approved' })
    if (until === '2001-01-01') await assert.rejects(lead(), /unexpired/)
    else assert.equal((await lead()).parent, row.id)
  }
})
test('C08 · A declined permission or a stop request prevents proceeding with scheduled outreach', async () => {
  const fields = { ...example('outreach'), Account: (await create('account')).id }
  const denied = await create('outreach', { ...fields, Permission: 'Declined' })
  await assert.rejects(change(denied, 'Scheduled'), /permission/)
  const stopped = await create('outreach', { ...fields, 'First outcome': 'Stop' })
  const planned = await change(stopped, 'Scheduled')
  await assert.rejects(change(planned, 'Contacted'), /stop request/)
})
test('Scorecard, cloud savings, bandwidth contract and trial metrics use the entered values', () => {
  assert.deepEqual(guideMetrics('assessment', example('assessment')), {
    'Weighted score': '82%',
    Outcome: 'Pass',
  })
  assert.equal(guideMetrics('cloud_move', example('cloud_move'))['First year savings'], '$1,200.00')
  assert.equal(guideMetrics('connectivity', example('connectivity'))['Contract value'], '$12,250.00')
  assert.equal(guideMetrics('automation', example('automation'))['Break-even'], '2.0 months')
})
test('Rack reservation checks overlap, identity, edit conflicts and release on retirement', async () => {
  const ci = (await create('ci')).id
  const other = (await create('ci')).id
  const rack = (id: string, unit: string) =>
    create('rack', { ...example('rack'), 'Configuration item': id, 'First unit': unit })
  const planned = await change(await rack(ci, '10'), 'Planned')
  const duplicate = await rack(ci, '30')
  await assert.rejects(change(duplicate, 'Planned'), /already allocated/)
  const draft = await rack(other, '11')
  await assert.rejects(change(draft, 'Planned'), /overlap/)
  const adjacent = await change(
    await patch(draft, { patch: { fields: { 'First unit': '12' } } }),
    'Planned',
  )
  await assert.rejects(patch(adjacent, { patch: { fields: { 'First unit': '11' } } }), /overlap/)
  await change(await change(planned, 'Installed'), 'Retired')
  await change(duplicate, 'Planned')
})
test('SKU reservation prevents duplicate publication and requires an approved source for quotes', async () => {
  const first = await change(await create('product_offer', example('product_offer')), 'Review')
  const second = await create('product_offer', { ...example('product_offer'), SKU: ' care-10 ' })
  await assert.rejects(change(second, 'Review'), /SKU already/)
  const quote = () => api('records/quote', { title: 'From catalog', parent: first.id })
  await assert.rejects(quote(), /approve/i)
  const approved = await patch(first, { decision: 'Approved' })
  await quote()
  await change(approved, 'Retired')
  await assert.rejects(quote(), /approve/i)
  await change(second, 'Review')
})
test('A failed service test can close only with an escalation reference and result', async () => {
  const fields = { ...example('circuit_test'), 'Latency (ms)': '50' }
  const row = await change(await change(await create('circuit_test', fields), 'Scheduled'), 'Measured')
  await assert.rejects(change(row, 'Closed'), /Escalation reference/)
  await assert.rejects(patch(row, { patch: { fields: { 'Test location': '' } } }), /Test location/)
  const fixed = await patch(row, {
    patch: { fields: { Disposition: 'Escalate', 'Escalation reference': 'Incident 62' } },
  })
  const end = await change(fixed, 'Closed')
  assert.ok(end.ended)
  await assert.rejects(change(row, 'Closed'), /Refresh/)
})
test('Private guided reviews require the right duty and group', async () => {
  const actor = people.find((p) => p.name === 'Chris Baker')!
  const record = await api('records/assessment', { title: 'Internal assessment' }, 'POST', actor)
  for (const viewer of [people[8], { ...actor, group: 'Operations' }, people[15]]) {
    await assert.rejects(api('records/' + record.id, undefined, 'GET', viewer), /unavailable/i)
    await assert.rejects(api('records/assessment', { title: 'No grant' }, 'POST', viewer))
  }
})

test('Claims prevent duplicate recovery and an appeal can only use the outstanding balance', async () => {
  const d = await change(await create('dispute', example('dispute')), 'Investigate')
  const another = await create('dispute', { ...example('dispute'), 'Transaction reference': 'tx-215' })
  await assert.rejects(change(another, 'Investigate'), /already exists/)
  const appeal = await create('dispute_appeal', {
    ...example('dispute_appeal'),
    'Original dispute': d.id,
    'Additional credit': '120',
  })
  await assert.rejects(change(appeal, 'Investigate'), /completed/)
  await patch(await change(d, 'Review'), { decision: 'Approved' })
  await assert.rejects(change(appeal, 'Investigate'), /balance/)
  const fixed = await patch(appeal, { patch: { fields: { 'Additional credit': '100' } } })
  await change(fixed, 'Investigate')
  const unauthorized = { ...people[5], duties: ['disputes' as const] }
  await assert.rejects(api('records/' + d.id, undefined, 'GET', unauthorized))
})
test('A dealer cannot submit the same component failure twice. An unrelated component is accepted.', async () => {
  const first = example('manufacturing')
  await change(await create('manufacturing', first), 'Inspection')
  await assert.rejects(change(await create('manufacturing', first), 'Inspection'), /already exists/)
  await change(await create('manufacturing', { ...first, Component: 'Second component' }), 'Inspection')
  await assert.rejects(
    change(await create('manufacturing', { ...first, 'Failure date': '2032-01-01' }), 'Inspection'),
    /warranty period/,
  )
})
test('Room scheduling checks assignment and overlapping visits, including changes after dispatch', async () => {
  const f = example('care')
  const a = await create('care', f)
  await assert.rejects(change(a, 'Assigned'), /eligible owner/)
  const assigned = await patch(a, { patch: { owner: people[0].name } })
  await change(assigned, 'Assigned')
  const b = await patch(await create('care', f), { patch: { owner: people[0].name } })
  await assert.rejects(change(b, 'Assigned'), /scheduled/)
  const c = await change(await patch(b, { patch: { fields: { Room: '303' } } }), 'Assigned')
  await assert.rejects(patch(c, { patch: { fields: { Room: f.Room } } }), /scheduled/)
})
test('Plant windows block conflicts by either equipment or production line and allow adjacent bookings', async () => {
  const f = { ...example('ot'), Asset: (await create('equipment')).id }
  const g = { ...f, Asset: (await create('equipment')).id }
  await change(await create('ot', f), 'Triaged')
  await assert.rejects(change(await create('ot', g), 'Triaged'), /overlaps/)
  await assert.rejects(change(await create('ot', { ...f, Plant: 'West' }), 'Triaged'), /overlaps/)
  await change(
    await create('ot', { ...f, Window: '2031-04-15T13:00', 'Window end': '2031-04-15T14:00' }),
    'Triaged',
  )
})
test('Exposure duplicates are rejected and an interrupted activation must have a restored outage', async () => {
  const duplicate = { ...example('exposure'), 'Configuration item': (await create('ci')).id }
  await change(await create('exposure', duplicate), 'Assess')
  await assert.rejects(change(await create('exposure', duplicate), 'Assess'), /already exists/)
  const t = await create('telecom', {
    ...example('telecom'),
    Account: (await create('account')).id,
    Interruption: 'Restored',
    Outage: (await create('outage')).id,
    'Restoration evidence': 'Retested',
  })
  await assert.rejects(
    change(await change(await change(t, 'Design'), 'Provision'), 'Activate'),
    /restoration/,
  )
})
