import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connection } from '../server/storage.ts'
import { restricted } from './restricted.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { dispatch } from '../server/router.ts'
import { minor } from '../shared/ledger.ts'

test('Restricted ledger rejects imbalance, duplicates, self-review and stale close. Reversals preserve closed history.', async (t) => {
  const db = await connection('memory://')
  t.after(() => db.close())
  const binding = { tenant: 'practice', issuer: 'https://example.invalid', audience: 'practice' }
  await migrateManaged(db, binding)
  await provision(db, binding, [
    { account: 'owner', subject: 'owner', group: 'Operations', role: 'admin' },
    { account: 'other', subject: 'other', group: 'Finance', role: 'admin' },
    {
      account: 'reviewer',
      subject: 'reviewer',
      group: 'Finance',
      role: 'approver',
      models: ['invoice'],
    },
  ])
  const runtime = await restricted(db)
  const call = (subject: string, body?: object, path = 'ledger') =>
    dispatch(
      runtime,
      { ...binding, subject, request: crypto.randomUUID() },
      new URL('/api/' + path, 'https://example.invalid'),
      body ? 'POST' : 'GET',
      body,
    )
  const base = { book: 'A1', period: '2027-01' }
  const create = { ...base, action: 'create', title: 'Test', currency: 'KWD', controller: 'reviewer' }
  await assert.rejects(call('owner', { ...create, controller: 'owner' }), /independent/)
  await call('owner', create)
  const read = (period = '') => call('reviewer', undefined, 'ledger?book=A1&period=' + period)
  await assert.rejects(call('other', undefined, 'ledger?book=A1'), /unavailable/)
  const entry = {
    ...base,
    action: 'submit',
    memo: 'Equipment bill',
    reference: 'AP-001',
    lines: [
      { account: '1500', side: 'Debit', amount: '999999999999999.999' },
      { account: '2000', side: 'Credit', amount: '999999999999999.999' },
    ],
  }
  const invalid = structuredClone(entry)
  invalid.lines[1].amount = '999999999999999.998'
  await assert.rejects(call('owner', invalid), /balance/)
  const first = await call('owner', entry)
  assert.deepEqual(await call('owner', entry), first)
  await assert.rejects(call('owner', invalid), /already used/)
  const review = { ...base, action: 'decide', id: first.id, approved: true, reason: 'Reviewed' }
  const close = { ...base, action: 'close', signature: (await read()).signature }
  await assert.rejects(call('reviewer', close), /pending/)
  await assert.rejects(call('owner', review), /designated/)
  await call('reviewer', review)
  await assert.rejects(call('reviewer', review), /undecided/)
  await assert.rejects(call('reviewer', close), /changed/)
  const before = await read()
  assert.equal(before.totals.credit, '999999999999999999')
  await call('reviewer', { ...close, signature: before.signature })
  await assert.rejects(call('owner', { ...entry, reference: 'AP-002' }), /open period/)
  const reverse = {
    book: 'A1',
    period: '2027-02',
    action: 'reverse',
    original: first.id,
    reference: 'RV-001',
    memo: 'Invoice withdrawn',
  }
  const next = await call('owner', reverse)
  await assert.rejects(call('owner', { ...reverse, reference: 'RV-002' }), /reversal/)
  await call('reviewer', { ...review, period: reverse.period, id: next.id })
  const now = await read()
  assert.equal(now.entries[0].lines[0].side, 'Credit')
  assert.ok(now.totals.accounts.every((a: { balance: string }) => a.balance === '0'))
  assert.equal((await read(base.period)).signature, before.signature)
  assert.equal((await read(base.period)).entries[0].reversedBy, next.id)
  await assert.rejects(call('owner', { ...reverse, reference: 'RV-003' }), /reversal/)
  await assert.rejects(
    runtime.transaction(async (q) => q('UPDATE galactique_journals SET reference=$1', ['tampered'])),
    /permission denied/,
  )
  assert.throws(() => minor('1.1', 'JPY'), /decimal/)
  assert.throws(() => minor('1.111', 'USD'), /decimal/)
})
