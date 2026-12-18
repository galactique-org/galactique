import assert from 'node:assert/strict'
import { test } from 'node:test'
import { practiceCompany } from '../server/practice.ts'
import { database } from '../server/storage.ts'
import { people } from '../shared/model.ts'
import { dispatch } from '../server/router.ts'
import { agent } from '../server/agent.ts'
import type { Brain } from '../server/agent.ts'
import { monthIndex, shiftMonth, decimal, seatPrice } from '../shared/receivables.ts'
import { minor } from '../shared/ledger.ts'
import { splitReceipt } from '../shared/expenses.ts'

test('Transferring the worker also reroutes open hours and proof access, invalidating the local time preview', async (t) => {
  const db = await database('memory://')
  t.after(() => db.close())
  t.mock.method(Date, 'now', () => Date.parse('2027-04-01T12:00Z'))
  await practiceCompany(db)
  const person = (name: string) => people.find((p) => p.name === name)!
  const jordan = 'Jordan Cole',
    maya = 'Maya Chen',
    owen = 'Owen Reed',
    admin = 'Alex Morgan'
  const url = (path: string) => new URL('/api/' + path, 'https://example.invalid')
  const call = (actor: string, path: string, body?: object) =>
    dispatch(db, person(actor), url(path), body ? 'POST' : 'GET', body)
  const brain: Brain = {
    model: 'unused',
    respond: async () => {
      throw Error('This command must stay local')
    },
  }
  const ask = (actor: string, prompt: string): Promise<any> =>
    agent(db, person(actor), url('agent'), 'POST', { prompt }, brain)
  const preview = await ask(jordan, 'Submit time 2027-03-30 09:00 to 11:00 UTC break 0 Training')
  assert.match(preview.messages[0].answer, /Maya Chen/)
  const summary = await ask(jordan, 'Show my expenses')
  assert.match(summary.messages[0].answer, /1 unmatched/)
  const {
    account: _,
    currency: __,
    reference,
    book,
    ...receipt
  } = (await call(jordan, 'expenses')).charges[0]
  const id = crypto.randomUUID(),
    proof = 'expenses?receipt=' + id
  await call(jordan, 'expenses', {
    id,
    action: 'submit',
    version: 0,
    book,
    charge: reference,
    receipt,
    personal: '20',
    bytes: btoa('Rail'),
    purpose: 'Training',
  })
  assert.equal(atob((await call(maya, proof)).bytes), 'Rail')
  await assert.rejects(call(owen, proof), /unavailable/)
  const card = (await call(maya, 'timekeeping')).cards[0]
  const transfer = (await call(admin, 'staffing')).moves[0]
  for (const [actor, version] of [
    [maya, 1],
    [owen, 2],
    [admin, 3],
  ] as const)
    await call(actor, 'staffing', {
      action: version === 3 ? 'apply' : 'approve',
      id: transfer.id,
      version,
    })
  await assert.rejects(
    agent(db, person(jordan), url('agent/' + preview.id), 'POST', {
      action: 'apply',
      version: preview.version,
    }),
    /Assignment changed/,
  )
  assert.equal((await call(maya, 'timekeeping')).cards.length, 0)
  await assert.rejects(call(maya, proof), /unavailable/)
  assert.equal(atob((await call(owen, proof)).bytes), 'Rail')
  const review = {
    action: 'decide',
    id: card.id,
    version: card.version,
    approve: true,
    reason: 'Verified',
  }
  await assert.rejects(call(maya, 'timekeeping', review), /unavailable/)
  await call(owen, 'timekeeping', review)
  assert.equal((await call(admin, 'timekeeping?period=2027-03')).changes[0].delta, 450)
  const fresh = await ask(jordan, 'Submit time 2027-03-30 09:00 to 11:00 UTC break 0 Training')
  assert.match(fresh.messages[0].answer, /Owen Reed/)
  const headcount = await ask(maya, 'Show hiring pipeline')
  assert.match(headcount.messages[0].answer, /1 headcount/)
  const { id: run } = (await call(admin, 'staging'))[0]
  await call(admin, 'handoff', { action: 'open', run })
  const prompt = 'Review incident cutover'
  assert.match((await ask(admin, prompt)).messages[0].answer, /writer Source at epoch 1/)
  assert.doesNotMatch((await ask(jordan, prompt)).messages[0].answer, /synthetic-west/)
})

test('Calendar arithmetic and whole minor-unit allocations cross year boundaries at each supported precision', () => {
  for (const month of ['2026-01', '2027-12', '2028-02', '2099-12']) {
    for (const duration of [1, 2, 12, 13, 120]) {
      const until = shiftMonth(month, duration)
      assert.equal(monthIndex(until) - monthIndex(month), duration)
      assert.equal(shiftMonth(until, -duration), month)
    }
  }
  for (const unit of ['USD', 'JPY', 'KWD', 'GBP', 'EUR'] as const) {
    for (const amount of [1n, 17n, 19079n, 999999999999999n]) {
      const value = decimal(amount, unit)
      assert.equal(minor(value, unit), amount)
      assert.equal(seatPrice(value, unit, 2, 3), amount * 6n)
      const s = splitReceipt(
        { unit: 'USD', total: '100', converted: value, merchant: 'Rail', date: '2027-03-21' },
        '20',
        unit === 'USD' ? 'EUR' : unit,
      )
      assert.equal(BigInt(s.net) + BigInt(s.personal), amount)
    }
  }
})
