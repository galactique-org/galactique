import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { people } from '../shared/model.ts'
import type { Ledger } from '../shared/ledger.ts'
import { agent } from '../server/agent.ts'

async function prepare(t: import('node:test').TestContext) {
  const db = await database('memory://')
  t.after(() => db.close())
  const admin = people[0],
    reviewer = people.find((p) => p.name === 'Zoe Brooks')!
  const call = (body?: object, actor = admin, path = 'ledger', method = body ? 'POST' : 'GET') =>
    dispatch(db, actor, new URL('/api/' + path, 'https://example.invalid'), method, body)
  const accountFor = async (title: string) => {
    const r = await call({ title }, admin, 'records/account')
    const a = await call({ version: r.version, to: 'Active' }, admin, 'records/' + r.id, 'PATCH')
    return { id: a.id, version: a.version }
  }
  const account = await accountFor('Harbor'),
    other = await accountFor('Valley')
  const base = { book: 'USD', period: '2027-01' }
  await call({
    ...base,
    action: 'create',
    title: 'Sales book',
    currency: 'USD',
    controller: reviewer.name,
  })
  const view = async (period = ''): Promise<Ledger> =>
    call(undefined, reviewer, 'ledger?book=USD&period=' + period)
  const bill = (reference: string, document: object) =>
    call({ ...base, action: 'bill', reference, memo: 'Approved schedule', document })
  const approve = async (row: Promise<{ id: string }>) => {
    const { id } = await row
    await call({ ...base, action: 'decide', id, approved: true, reason: 'Matched evidence' }, reviewer)
    return id
  }
  return { db, call, reviewer, account, other, base, view, bill, approve }
}

test('Invoice to collection and earnings reconciles split cash, credits, reversals and locked history', async (t) => {
  const { db, call, reviewer, account, other, base, view, bill, approve } = await prepare(t)
  const template = {
    kind: 'Invoice',
    amount: '100.01',
    start: '2027-01',
    months: 3,
    account,
    due: '2027-01-20',
  }
  await assert.rejects(bill('bad', { ...template, amount: '1.005' }), /decimal/)
  await assert.rejects(bill('bad', { ...template, account: { ...account, version: 1 } }), /Refresh/)
  const one = await approve(bill('inv1', template))
  const two = await approve(bill('inv2', { ...template, amount: '60', months: 1 }))
  const third = await approve(bill('inv3', { ...template, account: other, amount: '30.00', months: 1 }))
  assert.equal((await bill('INV1', template)).id, one)
  await assert.rejects(bill('INV1', { ...template, months: 2 }), /already used/)
  const receipt = await approve(bill('cash', { kind: 'Receipt', amount: '110', account }))
  const apply = (...allocations: { invoice: string; amount: string }[]) => ({
    kind: 'Apply',
    receipt,
    allocations,
  })
  const split = { invoice: one, amount: '75' }
  await assert.rejects(bill('split', apply(split, split)), /once/)
  await assert.rejects(bill('split', apply({ invoice: third, amount: '1' })), /customers differ/)
  await assert.rejects(bill('split', apply(split, { invoice: two, amount: '40' })), /available cash/)
  const allocation = await bill('split', apply(split, { invoice: two, amount: '30' }))
  await assert.rejects(bill('again', apply(split)), /awaits review/)
  await approve(Promise.resolve(allocation))
  const credit = { kind: 'Credit', invoice: one, amount: '10.00' }
  await assert.rejects(bill('credit', { ...credit, amount: '26' }), /exceeds/)
  await approve(bill('credit', credit))
  const earn = { kind: 'Earn', invoice: one, amount: '30.00' }
  await assert.rejects(bill('bad', { ...earn, amount: '30.01' }), /exact eligible/)
  await approve(bill('earn', earn))
  const reverse = (reference: string, original: string) =>
    call({ ...base, action: 'reverse', reference, memo: 'Return', original })
  await assert.rejects(reverse('bad', receipt), /Reverse the linked/)
  await assert.rejects(reverse('bad', one), /Reverse the linked/)
  const jan = await view(),
    s = jan.receivables
  assert.equal(s.open, '7501')
  assert.equal(s.overdue, '7501')
  assert.equal(s.available, '500')
  assert.equal(s.deferred, '15001')
  assert.equal(s.reconciled, true)
  const answer = await agent(db, reviewer, new URL('https://example.invalid/api/agent'), 'POST', {
    prompt: 'Show receivables for USD',
  })
  assert.ok('messages' in answer && answer.messages[0].answer.includes('75.01'))
  await call({ ...base, action: 'close', signature: jan.signature }, reviewer)
  base.period = '2027-02'
  await approve(reverse('undo-split', allocation.id))
  await approve(reverse('undo-cash', receipt))
  const feb = (await view()).receivables
  assert.equal(feb.available, '0')
  assert.equal(feb.open, '18001')
  assert.equal(feb.invoices.find((i) => i.id === one)?.ready, '3000')
  assert.equal(feb.reconciled, true)
  assert.deepEqual((await view('2027-01')).receivables, s)
  await approve(bill('earn2', earn))
  await call({ ...base, action: 'close', signature: (await view()).signature }, reviewer)
  base.period = '2027-03'
  await approve(bill('earn3', { ...earn, amount: '30.01' }))
  const march = await view()
  assert.equal(march.receivables.invoices.find((i) => i.id === one)?.deferred, '0')
  await call({ ...base, action: 'close', signature: march.signature }, reviewer)
  assert.equal((await view('2027-03')).receivables.reconciled, true)
})
test('Contract seats expand to the same end month, credit unused months and renew remaining units once', async (t) => {
  const { db, call, reviewer, account, other, base, view, bill, approve } = await prepare(t)
  const terms = { action: 'New', agreement: 'Terms 101', product: 'Employee', seats: 10, rate: '10.00' }
  const initial = {
    kind: 'Invoice',
    terms,
    account,
    amount: '300.00',
    start: base.period,
    months: 3,
    due: '2027-01-31',
  }
  await assert.rejects(bill('CONTRACT', { ...initial, amount: '150' }), /seat price/)
  const root = await approve(bill('CONTRACT', initial))
  const earn = { kind: 'Earn', invoice: root, amount: '100' }
  await approve(bill('JAN-EARN', earn))
  const jan = await view()
  await call({ ...base, action: 'close', signature: jan.signature }, reviewer)
  base.period = '2027-02'
  const add = {
    ...initial,
    start: base.period,
    months: 2,
    due: '2027-02-28',
    amount: '60',
    terms: { ...terms, action: 'Expand', previous: root, seats: 3, agreement: 'Terms 102' },
  }
  await assert.rejects(bill('EXPAND', { ...add, account: other }), /Customer and product/)
  await assert.rejects(bill('EXPAND', { ...add, months: 3, amount: '90' }), /remaining full months/)
  await approve(bill('EXPAND', add))
  const reduction = {
    kind: 'Credit',
    invoice: root,
    amount: '40',
    reduction: { seats: 2, effective: base.period, agreement: 'Terms 103' },
  }
  await assert.rejects(bill('MANUAL', { kind: 'Credit', invoice: root, amount: '40' }), /seat reduction/)
  const credit = await approve(bill('RETURN', reduction))
  const revised = (await view()).receivables
  const line = revised.invoices.find((i) => i.id === root)!
  assert.equal(line.plan?.remaining, 8)
  assert.equal(line.ready, '8000')
  assert.equal(line.deferred, '16000')
  assert.equal(revised.ready, '11000')
  assert.equal(revised.reconciled, true)
  const renewal = {
    ...add,
    amount: '192',
    start: '2027-04',
    terms: { ...add.terms, action: 'Renew', seats: 8, rate: '12' },
  }
  await assert.rejects(
    bill('RENEW', { ...renewal, terms: { ...renewal.terms, seats: 10 }, amount: '240' }),
    /remaining seats/,
  )
  const planned = await bill('RENEW', renewal)
  await assert.rejects(bill('DUP', renewal), /awaits review/)
  await approve(Promise.resolve(planned))
  await assert.rejects(bill('DUP', renewal), /already renewed/)
  await assert.rejects(
    call({ ...base, action: 'reverse', original: credit, reference: 'CREDIT-REV', memo: 'Correction' }),
    /Reverse the renewal/,
  )
  const current = (await view()).receivables
  assert.equal(current.invoices.find((i) => i.id === root)?.plan?.renewed, 'RENEW')
  assert.equal(current.ready, '11000')
  assert.equal(current.open, '51200')
  assert.deepEqual((await view('2027-01')).receivables, jan.receivables)
  const answer = await agent(db, reviewer, new URL('https://example.invalid/api/agent'), 'POST', {
    prompt: 'Show subscriptions for USD',
  })
  assert.ok('messages' in answer && answer.messages[0].answer.includes('2 eligible'))
})

test('A pending manual reversal cannot leave the new customer accounting controls out of balance', async (t) => {
  const { call, base, approve, bill, account } = await prepare(t)
  const pair = (ref: string, debit: string, credit: string) =>
    approve(
      call({
        ...base,
        action: 'submit',
        reference: ref,
        memo: 'Setup',
        lines: [
          { account: debit, side: 'Debit', amount: '1' },
          { account: credit, side: 'Credit', amount: '1' },
        ],
      }),
    )
  const first = await pair('A', '1100', '1000')
  await pair('B', '1000', '1100')
  const reverse = { ...base, action: 'reverse', original: first, reference: 'REV-A', memo: 'Check' }
  const pending = await call(reverse)
  const receipt = { kind: 'Receipt', amount: '20', account }
  await assert.rejects(bill('HOLD', receipt), /control account/)
  await call(
    { ...base, action: 'decide', id: pending.id, approved: false, reason: 'Keep setup balanced' },
    people.find((p) => p.name === 'Zoe Brooks'),
  )
  await approve(bill('CASH', receipt))
  await assert.rejects(call({ ...reverse, reference: 'REV-B' }), /manual reversal/)
})
