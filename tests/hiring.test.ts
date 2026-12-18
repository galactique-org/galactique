import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connection } from '../server/storage.ts'
import { restricted } from './restricted.ts'
import { provision, migrateManaged } from '../server/directory.ts'
import { dispatch } from '../server/router.ts'
import { headcount } from '../shared/hiring.ts'
import type { Vacancy } from '../shared/hiring.ts'

test('Approved headcount, scoped applications, revised offer and one effective hire with onboarding', async (t) => {
  const db = await connection('memory://')
  t.after(() => db.close())
  let now = Date.parse('2027-04-12T12:00:00Z')
  t.mock.method(Date, 'now', () => now)
  const binding = { tenant: 'practice', issuer: 'https://example.invalid', audience: 'practice' }
  await migrateManaged(db, binding)
  const roster = [
    { account: 'operator', role: 'admin', group: 'Operations' },
    { account: 'hr', group: 'People Ops', role: 'agent', duties: ['people_ops'] },
    ...['manager', 'candidate', 'another', 'observer'].map((account) => ({
      account,
      group: 'Operations',
      role: 'employee',
    })),
  ].map((r) => ({ ...r, subject: r.account }))
  await provision(db, binding, roster)
  const runtime = await restricted(db)
  const call = (subject: string, body?: object, path = 'hiring') =>
    dispatch(
      runtime,
      { ...binding, subject, request: crypto.randomUUID() },
      new URL('/api/' + path, 'https://example.invalid'),
      body ? 'POST' : 'GET',
      body,
    )
  const roles = async (subject = 'hr'): Promise<Vacancy[]> => (await call(subject)).roles
  const job = {
    action: 'propose',
    manager: 'manager',
    code: 'SA1',
    team: 'Sales',
    title: 'Sales rep',
    description: 'Customer growth',
    budget: '120000',
    planned: '2027-04-01',
  }
  await assert.rejects(call('observer', job), /People operations/)
  for (const code of ['SA1', 'SA2']) {
    await call('hr', { ...job, code })
    await assert.rejects(call('hr', { action: 'approve', code, version: 1 }), /independent/)
    await assert.rejects(call('candidate', { action: 'apply', code, statement: 'Early' }), /unavailable/)
    await call('manager', { action: 'approve', code, version: 1 })
    await call('candidate', { action: 'apply', code, statement: 'Experience' })
  }
  const code = job.code
  await assert.rejects(
    call(
      'hr',
      { action: 'position', code, title: 'Test', team: 'Sales', manager: 'manager' },
      'staffing',
    ),
    /reserved/,
  )
  await call('candidate', { action: 'withdraw', code: 'SA2', revision: 1 })
  await call('another', { action: 'apply', code, statement: 'Private statement' })
  const role = async (actor: string) => (await roles(actor)).find((r) => r.code === code)!
  assert.equal((await role('candidate')).applications.length, 1)
  assert.equal((await role('candidate')).budget, undefined)
  assert.equal((await role('observer')).applications.length, 0)
  const progress = (action: string, version: number, extra: object = {}, actor = 'manager') =>
    call(actor, { code, version, action, account: 'candidate', ...extra })
  await progress('screen', 4)
  await progress('interview', 5, { date: '2027-04-12' })
  const terms = { salary: '110000', start: '2027-04-13' }
  await assert.rejects(progress('offer', 6, terms), /People operations/)
  await assert.rejects(progress('offer', 6, { ...terms, salary: '130000' }, 'hr'), /ceiling/)
  await progress('offer', 6, terms, 'hr')
  await progress('offer', 7, { ...terms, salary: '113000' }, 'hr')
  await assert.rejects(call('candidate', { action: 'accept', code, revision: 4 }), /changed/)
  assert.equal((await role('candidate')).applications[0].offers.length, 2)
  assert.ok(!JSON.stringify(await roles('another')).includes('113000'))
  await call('candidate', { action: 'accept', code, revision: 5 })
  await assert.rejects(
    call('hr', { action: 'hire', account: 'candidate', seat: 'OTHER', since: '2027-04-01' }, 'staffing'),
    /accepted offer/,
  )
  const start = { action: 'start', code, version: 9 }
  await assert.rejects(call('hr', start), /date has not arrived/)
  now += 86400000
  const filled = await call('hr', start)
  assert.deepEqual(await call('hr', start), filled)
  assert.equal((await call('candidate', undefined, 'staffing')).workers[0].id, filled.worker)
  assert.equal((await call('hr', undefined, 'query?table=hr_task&parent=' + filled.journey)).total, 3)
  await assert.rejects(call('observer', undefined, 'records/' + filled.journey), /unavailable/)
  const entryId = crypto.randomUUID()
  await call(
    'candidate',
    {
      action: 'submit',
      id: entryId,
      block: { start: '2027-04-13T09:00', end: '2027-04-13T10:00', pause: 0, note: 'Onboarding' },
    },
    'timekeeping',
  )
  await call(
    'manager',
    { action: 'decide', id: entryId, version: 1, approve: true, reason: 'Confirmed orientation' },
    'timekeeping',
  )
  const { signature } = await call('hr', undefined, 'timekeeping?period=2027-04')
  const batch = await call('hr', { action: 'batch', signature, period: '2027-04' }, 'timekeeping')
  assert.equal(batch.changes[0].delta, 60)
  assert.equal(batch.changes[0].account, 'candidate')
  const report = headcount(await roles(), 2027)
  assert.equal(report.filled, 1)
  assert.equal(report.open, 1)
  assert.equal(report.planned, 240000n)
  assert.equal(report.committed, 113000n)
  assert.equal((await role('another')).applications[0].status, 'Closed')
  assert.equal(
    (await roles('candidate')).find((r) => r.code === 'SA2')!.applications[0].status,
    'Withdrawn',
  )
  await db.transaction(async (q) =>
    assert.equal((await q("SELECT 1 FROM galactique_hiring_history WHERE code='SA1'")).length, 10),
  )
})
