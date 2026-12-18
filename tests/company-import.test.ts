import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseSheet } from '../shared/company-import.ts'
import { setup, alex, sam, ada } from './company-fixture.ts'
test('CSV validates quoting, embedded newlines, Unicode, duplicate headers and row boundaries', () => {
  assert.deepEqual(parseSheet('\ufeffName,Notes\r\n"Ö""Hall","First, second\nthird"\r\n'), {
    headers: ['Name', 'Notes'],
    rows: [['Ö"Hall', 'First, second\nthird']],
  })
  for (const input of ['A,A\n1,2', 'A,B\n1', 'A\n"closed"x', 'A\n"unclosed', 'A\n' + '1\n'.repeat(101)])
    assert.throws(() => parseSheet(input))
})
test('Company preview rolls back successes and reservations, changed sheets cannot partially apply, retries preserve later decisions', async (t) => {
  const { call, db, desk } = await setup(t)
  const path = 'company/import'
  const item = (code: string, operator: string) => ({
    code,
    values: { title: 'Repair kits', operator, target: '5' },
  })
  const sheet = { kind: 'production', source: 'external', rows: [item('KIT', ada), item('KIT-2', sam)] }
  const count = async () =>
    db.transaction(async (q) => (await q('SELECT * FROM galactique_company_actions')).length)
  await assert.rejects(call(sam, path, sheet), /Administrator/)
  const blocked = await call(alex, path, {
    ...sheet,
    rows: [item('ONE', sam), item('one', sam), item('TWO', 'Missing')],
  })
  assert.deepEqual(
    blocked.rows.map((r: { status: string }) => r.status),
    ['New', 'Blocked', 'Blocked'],
  )
  assert.equal(blocked.signature, undefined)
  const { signature } = await call(alex, path, sheet)
  assert.equal(await count(), 0)
  await assert.rejects(
    call(alex, path, { ...sheet, signature, rows: [item('KIT', sam), item('KIT-2', sam)] }),
    /changed/,
  )
  assert.equal(await count(), 0)
  await call(alex, path, { ...sheet, signature })
  assert.equal(await count(), 2)
  const kit = desk('production', 'KIT')
  await kit.action(alex, 'part', { part: 'WOOD', per: '2' }, 1)
  const retry = await call(alex, path, { ...sheet, signature })
  assert.equal(retry.rows[0].status, 'Matched')
  assert.equal(await count(), 3)
  assert.equal((await kit.read(ada)).status, 'Shortage')
  const collision = await call(alex, path, { ...sheet, rows: [item('KIT', sam)] })
  assert.equal(collision.rows[0].status, 'Blocked')
  assert.equal((await call(alex, path, { ...sheet, source: 'another' })).signature, undefined)
})
test('Conflicting worker references are caught before commit and cannot strand a reservation', async (t) => {
  const { call, hire, book, desk } = await setup(t)
  await book()
  await hire()
  const values = { book: 'WEST', account: sam, start: '2027-04', hourly: '20' }
  const rows = ['FIRST', 'SECOND'].map((code) => ({ code, values }))
  const report = await call(alex, 'company/import', { source: 'HR', kind: 'pay', rows })
  assert.match(report.rows[1].reason, /already used/)
  await desk('pay').action(alex, 'start', values)
})
