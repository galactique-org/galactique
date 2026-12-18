import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connection } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { restricted } from './restricted.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import type { Ledger } from '../shared/ledger.ts'
import type { ExpenseView } from '../shared/expenses.ts'

test('Charge reconciliation, split foreign receipts, corrections and payment proof are scoped and replay safe', async (t) => {
  const db = await connection('memory://')
  t.after(() => db.close())
  t.mock.method(Date, 'now', () => Date.parse('2027-02-12T09:00Z'))
  const binding = { tenant: 'practice', issuer: 'https://example.invalid', audience: 'practice' }
  await migrateManaged(db, binding)
  const owner = 'owner',
    manager = 'manager',
    employee = 'employee',
    zoe = 'finance',
    other = 'other'
  await provision(
    db,
    binding,
    [owner, manager, employee, zoe, other].map((account) => ({
      subject: account,
      account,
      ...(account === zoe ? { models: ['invoice'] } : {}),
      role: account === owner ? 'admin' : account === zoe ? 'approver' : 'employee',
      group: account === zoe ? 'Finance' : 'Operations',
    })),
  )
  const runtime = await restricted(db)
  const call = (subject: string, body?: object, path = 'expenses') =>
    dispatch(
      runtime,
      { ...binding, subject, request: crypto.randomUUID() },
      new URL('/api/' + path, 'https://example.invalid'),
      body ? 'POST' : 'GET',
      body,
    )
  const base = { book: 'WEST', period: '2027-02' }
  const book = base.book
  const state = async (): Promise<Ledger> => call(zoe, undefined, 'ledger?book=' + book)
  const data = async (s = employee): Promise<ExpenseView> => call(s)
  await call(
    owner,
    { ...base, action: 'create', controller: zoe, title: 'Company', currency: 'USD' },
    'ledger',
  )
  await call(
    owner,
    { action: 'position', code: 'SC1', team: 'Sales', title: 'Account manager', manager },
    'staffing',
  )
  const { id: worker } = await call(
    owner,
    { action: 'hire', account: employee, seat: 'SC1', since: '2026-10-01' },
    'staffing',
  )
  const receipt = {
    date: '2027-02-07',
    merchant: 'Rail',
    total: '100',
    unit: 'EUR',
    converted: '111.11',
  }
  const charge = { action: 'charge', book, worker, reference: 'CARD-1', receipt }
  await call(owner, charge)
  await assert.rejects(call(owner, charge), /already entered/)
  assert.equal((await data()).charges.length, 1)
  assert.equal((await data(other)).charges.length, 0)
  const id = crypto.randomUUID()
  const submit = {
    action: 'submit',
    id,
    book,
    version: 0,
    charge: 'CARD-1',
    receipt,
    personal: '30',
    purpose: 'Travel',
    bytes: btoa('Fake train ticket'),
  }
  await assert.rejects(call(employee, { ...submit, receipt: { ...receipt, total: '90' } }), /differs/)
  await call(employee, submit)
  await assert.rejects(call(employee, { ...submit, id: crypto.randomUUID() }), /already submitted/)
  const path = 'expenses?receipt=' + id
  await assert.rejects(call(other, undefined, path), /unavailable/)
  assert.equal(atob((await call(manager, undefined, path)).bytes), 'Fake train ticket')
  const decision = { action: 'review', id, version: 1, approve: false, reason: 'List destinations' }
  await assert.rejects(call(employee, decision), /manager/)
  await call(manager, decision)
  await call(employee, {
    ...submit,
    version: 2,
    personal: '20',
    purpose: 'Rail to Dock 2',
    bytes: undefined,
  })
  await assert.rejects(call(manager, decision), /changed/)
  await call(manager, { ...decision, version: 3, approve: true })
  const post = { action: 'post', id, version: 4 }
  await call(owner, post)
  await assert.rejects(call(owner, post), /changed/)
  const card = (await state()).entries[0]
  assert.deepEqual(
    card.lines.map((l) => [l.account, l.amount]),
    [
      ['6000', '88.89'],
      ['1150', '22.22'],
      ['2000', '111.11'],
    ],
  )
  const decide = (journal: string, approved = true) =>
    call(zoe, { ...base, action: 'decide', approved, id: journal, reason: 'Verified receipt' }, 'ledger')
  await decide(card.id)
  assert.equal((await data()).claims[0].status, 'Posted')
  const personal = { ...submit, id: crypto.randomUUID(), charge: undefined }
  await assert.rejects(call(employee, personal), /Receipt already/)
  await call(employee, { ...personal, bytes: btoa('Separate receipt') })
  await call(manager, { ...decision, id: personal.id, approve: true })
  const paid = { ...post, id: personal.id, version: 2, proof: 'PAY-1' }
  await call(owner, paid)
  const personalJournal = (await state()).entries.find((e) => e.id !== card.id)!
  assert.deepEqual(
    personalJournal.lines.map((l) => l.amount),
    ['77.78', '77.78'],
  )
  await decide(personalJournal.id, false)
  const resubmit = { ...personal, version: 4, bytes: undefined }
  await call(employee, resubmit)
  await call(manager, { ...decision, id: personal.id, version: 5, approve: true })
  await call(owner, { ...paid, version: 6 })
  const replacement = (await state()).entries.find((e) => !e.decision)!
  await decide(replacement.id)
  const duplicate = crypto.randomUUID()
  await call(employee, { ...personal, id: duplicate, bytes: btoa('Different ticket') })
  await call(manager, { ...decision, id: duplicate, approve: true })
  await assert.rejects(call(owner, { ...paid, id: duplicate }), /already used/)
  const reversal = await call(
    owner,
    {
      action: 'reverse',
      ...base,
      reference: 'CORRECT',
      memo: 'Returned payment',
      original: replacement.id,
    },
    'ledger',
  )
  await decide(reversal.id)
  assert.equal((await data()).claims.find((c) => c.id === personal.id)?.status, 'Returned')
  assert.equal((await state()).totals.accounts.find((l) => l.account === '1000')?.balance, '0')
})
