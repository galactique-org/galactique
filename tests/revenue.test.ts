import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { people } from '../shared/model.ts'
import { fingerprint } from '../shared/staging.ts'
import { changes, bySeller } from '../shared/revenue.ts'
import type { Conversion } from '../shared/revenue.ts'

test('Conversion connects one contact to two accounts and preserves a reproducible monthly forecast', async (t) => {
  const db = await database('memory://')
  t.after(() => db.close())
  const seller = people.find((p) => p.name === 'Jordan Cole')!
  const call = (url: string, body?: object, user = seller, method = body ? 'POST' : 'GET') =>
    dispatch(db, user, new URL('/api/' + url, 'https://example.invalid'), method, body)
  await assert.rejects(call('revenue', undefined, people[8]), /Sales access/)
  async function lead(company: string): Promise<Conversion> {
    let item = await call('records/lead', {
      title: 'Renewal',
      fields: { Company: company, Contact: 'Sam', Email: 'Sam@example.org' },
    })
    const initial = { action: 'convert', id: item.id, version: item.version }
    await assert.rejects(call('revenue', initial), /qualified lead/)
    for (const to of ['Contacted', 'Qualified'])
      item = await call('records/' + item.id, { version: item.version, to }, seller, 'PATCH')
    return { action: 'convert', id: item.id, version: item.version }
  }
  const first = await lead('North')
  first.deal = { title: 'Renewal', amount: '100.01', probability: 50, close: '2027-01-31' }
  const saved = await call('revenue', first)
  assert.deepEqual(await call('revenue', first), saved)
  assert.equal((await call('records/' + first.id)).state, 'Closed')
  await assert.rejects(call('revenue', { ...first, deal: undefined }), /different conversion/)
  const second = await lead('South')
  await assert.rejects(call('revenue', second), /existing contact/)
  await call('revenue', { ...second, contact: saved.contact })
  const third = { ...(await lead('NORTH')), contact: saved.contact }
  await assert.rejects(call('revenue', third), /already exists/)
  const { contacts, accounts } = await call('revenue')
  assert.equal(contacts.length, 1)
  assert.equal(contacts[0].accounts.length, 2)
  const account = accounts.find((a: { id: string }) => a.id === saved.account)
  await call('revenue', { ...third, account: { id: account.id, version: account.version } })
  assert.equal((await call('revenue')).receipts.length, 3)
  await call('records/opportunity', { title: 'Missing close' })
  const query = 'revenue?month=2027-01'
  const quota = { action: 'quota', month: '2027-01', seller: seller.name, amount: '1000', revision: 0 }
  await assert.rejects(call('revenue', quota), /Administrator/)
  await call('revenue', quota, people[0])
  await assert.rejects(call('revenue', quota, people[0]), /Target changed/)
  const { forecast } = await call(query)
  assert.equal(forecast.weighted, '5001')
  assert.equal(forecast.omissions.length, 1)
  const capture = {
    action: 'capture',
    month: forecast.month,
    label: 'Baseline',
    signature: await fingerprint(forecast),
  }
  const { id } = await call('revenue', capture)
  const deal = await call('records/' + saved.deal)
  assert.equal(deal.fields.Account, saved.account)
  assert.equal(deal.owner, seller.name)
  await call('records/' + deal.id, { version: deal.version, to: 'Lost' }, seller, 'PATCH')
  await assert.rejects(call('revenue', capture), /Pipeline changed/)
  const after = (await call(query)).forecast
  assert.equal(after.lost, '10001')
  assert.equal(after.weighted, '0')
  const before = (await call('revenue?capture=' + id)).forecast
  assert.deepEqual(before, forecast)
  assert.equal(bySeller(before)[0].weighted, 5001n)
  assert.equal(bySeller(before)[0].target, 100000n)
  assert.equal(bySeller(after)[0].weighted, 0n)
  assert.equal(changes(before, after)[0].delta, '-5001')
})
