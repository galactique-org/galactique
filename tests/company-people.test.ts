import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup, alex, maya, hr, zoe, sam, other, ada } from './company-fixture.ts'
test('Contractor identity reservation, restricted performance history and private successor slate', async (t) => {
  const { call, desk, hire } = await setup(t)
  await call(hr, 'staffing', {
    action: 'position',
    code: 'C1',
    team: 'Operations',
    title: 'Specialist',
    manager: maya,
  })
  const c = desk('conversion')
  const token = crypto.randomUUID()
  const values = { account: sam, vendor: 'Supply', contract: 'V1', seat: 'C1', day: '2027-04-30' }
  const withdrawn = desk('conversion', 'PREV')
  await withdrawn.action(hr, 'start', { ...values, contract: 'V0' })
  await assert.rejects(
    call(hr, 'staffing', { action: 'hire', account: ada, seat: 'C1', since: values.day }),
    /reserved/,
  )
  await withdrawn.action(maya, 'cancel', { reason: 'Wrong engagement ID' })
  const saved = await c.action(hr, 'start', values, 0, token)
  assert.deepEqual(await c.action(hr, 'start', values, 0, token), saved)
  await assert.rejects(c.action(hr, 'start', { ...values, vendor: 'Changed' }, 0, token), /Request ID/)
  await assert.rejects(c.action(sam, 'approve'), /unavailable/)
  assert.equal((await call(maya, 'company/inbox')).items[0].label, 'Approve conversion')
  assert.deepEqual((await call(other, 'company/inbox')).items, [])
  await c.action(maya, 'approve')
  assert.deepEqual((await call(maya, 'company/inbox')).items, [])
  await assert.rejects(
    call(hr, 'staffing', { action: 'hire', account: sam, seat: 'C1', since: values.day }),
    /conversion/,
  )
  await assert.rejects(c.action(hr, 'hire'), /unavailable/)
  await c.action(alex, 'end', { proof: 'REVOKED' })
  await c.action(hr, 'hire')
  assert.equal((await call(sam, 'staffing')).workers.length, 1)
  await assert.rejects(c.action(hr, 'hire'), /unavailable/)
  await hire(ada, 'OPS2')
  const talent = desk('talent')
  await talent.action(hr, 'start', { account: sam, period: 'FY27' })
  await talent.action(maya, 'assess', { rating: 'Meets', reason: 'Initial rating' })
  await talent.action(hr, 'nominate', { account: ada, readiness: 'Developing' })
  assert.doesNotMatch(JSON.stringify(await talent.read(maya)), /Ada Young/)
  await assert.rejects(talent.read(sam), /unavailable/)
  await talent.action(hr, 'calibrate', { rating: 'Exceeds', reason: 'Evidence' })
  await talent.action(hr, 'release')
  assert.equal((await talent.read(sam)).rows.length, 1)
  assert.equal((await talent.read(hr)).rows.length, 3)
  await assert.rejects(talent.read(ada), /unavailable/)
  await assert.rejects(talent.read('Jules Rivera'), /portal/)
})
test('Elections, compensation, approved time and pay reconciliation feed corrections and linked reversals', async (t) => {
  const { hire, book, time, call, desk, decide, ledger } = await setup(t)
  await hire()
  await book()
  await time()
  const benefits = desk('benefits')
  await benefits.action(hr, 'start', {
    account: sam,
    since: '2027-04-01',
    plan: 'Transport',
    single: '10',
    family: '20',
  })
  await benefits.action(sam, 'elect', {
    event: 'Newly eligible',
    date: '2027-04-01',
    level: 'Individual',
  })
  await benefits.action(hr, 'ack', { decision: 'Accepted', proof: 'A1' })
  await benefits.action(sam, 'elect', {
    event: 'Marriage',
    date: '2027-04-10',
    level: 'Family',
    dependent: 'Spouse',
  })
  await benefits.action(hr, 'ack', { decision: 'Accepted', proof: 'A2' })
  assert.equal((await benefits.read(sam)).facts['Monthly input'], '$20.00')
  await benefits.action(hr, 'reverse', { proof: 'A3' })
  await assert.rejects(benefits.read(other), /unavailable/)
  const awards = desk('awards')
  await awards.action(hr, 'start', {
    title: 'April',
    start: '2027-04-01',
    end: '2027-04-30',
    budget: '100',
    limit: '10',
    reviewer: zoe,
  })
  await assert.rejects(awards.action(hr, 'line', { account: sam, merit: '100', bonus: '10' }), /budget/)
  await awards.action(hr, 'line', { account: sam, merit: '40', bonus: '10' })
  await awards.action(hr, 'submit')
  await assert.rejects(awards.action(hr, 'decide'), /unavailable/)
  await assert.rejects(awards.action(zoe, 'decide', { decision: 'Approve', reason: 'OK' }), /Exception/)
  await awards.action(zoe, 'decide', {
    decision: 'Approve',
    reason: 'Confirmed',
    exception: 'At threshold plus award',
  })
  await assert.rejects(awards.read(sam), /unavailable/)
  await awards.action(hr, 'publish')
  assert.equal((await awards.read(sam)).facts.Statement, '$50.00')
  const run = desk('pay')
  const period = '2027-04'
  await run.action(alex, 'start', { account: sam, book: 'WEST', start: period, hourly: '25' })
  const calc = (expected: string) =>
    run.action(alex, 'calculate', {
      period,
      expected,
      gross: expected === '240' ? '240' : '200',
      bonus: '10',
      deduction: '10',
    })
  await run.action(alex, 'calculate', {
    period,
    expected: '200',
    gross: '200',
    bonus: '11',
    deduction: '11',
  })
  assert.equal((await run.read(alex)).status, 'Hold')
  await run.action(alex, 'void')
  await calc('199')
  assert.equal((await run.read(alex)).status, 'Hold')
  await assert.rejects(run.action(alex, 'journal'), /unavailable/)
  await run.action(alex, 'void')
  await calc('200')
  await run.action(alex, 'journal')
  const statement = await decide()
  assert.equal(statement.lines[0].amount, '210.00')
  await run.action(zoe, 'settle', { direction: 'Pay', amount: '200', proof: 'P1' })
  await assert.rejects(calc('200'), /No remaining/)
  await run.action(alex, 'rate', { start: period, hourly: '30', reason: 'Retroactive increase' })
  assert.match(JSON.stringify(await run.read(alex)), /Recheck settled months/)
  await calc('240')
  await run.action(alex, 'journal')
  const correction = await decide()
  assert.equal(correction.lines[0].amount, '40.00')
  await assert.rejects(
    run.action(zoe, 'settle', { direction: 'Pay', amount: '40', proof: 'P1' }),
    /already used/,
  )
  await run.action(zoe, 'settle', { direction: 'Pay', amount: '40', proof: 'P2' })
  assert.equal((await run.read(sam)).facts['Net in 2027'], '$240.00')
  await call(alex, 'ledger', {
    action: 'reverse',
    period,
    book: 'WEST',
    original: correction.id,
    reference: 'REV',
    memo: 'Correction reversed',
  })
  await decide()
  await run.action(zoe, 'reverse', { proof: 'P3' })
  assert.equal((await run.read(sam)).facts['Net in 2027'], '$200.00')
  assert.equal((await ledger()).totals.accounts.find((l) => l.account === '1000')?.balance, '-20000')
})
