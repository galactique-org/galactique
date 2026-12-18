import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connection } from '../server/storage.ts'
import { migrateManaged, provision, runtimeVersion } from '../server/directory.ts'
import { restricted } from './restricted.ts'
import { dispatch } from '../server/router.ts'
import { practiceCompany } from '../server/practice.ts'

test('The prior managed binding and attachment layout upgrade in place. Repeating the migration retains evidence.', async (t) => {
  const db = await connection('memory://')
  t.after(() => db.close())
  const binding = { tenant: 'practice', issuer: 'https://example.invalid', audience: 'practice' }
  await db.transaction(async (q) => {
    await q(
      'CREATE TABLE galactique_deployment(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),tenant text NOT NULL,issuer text NOT NULL,audience text NOT NULL,version text NOT NULL)',
    )
    await q("INSERT INTO galactique_deployment VALUES(true,$1,$2,$3,'managed-2')", [
      binding.tenant,
      binding.issuer,
      binding.audience,
    ])
    await q(
      'CREATE TABLE galactique_files(id text PRIMARY KEY,record text NOT NULL,name text NOT NULL,body bytea NOT NULL)',
    )
    await q('INSERT INTO galactique_files VALUES($1,$2,$3,$4)', [
      'old',
      'INC1',
      'legacy.txt',
      Buffer.from('test'),
    ])
  })
  await assert.rejects(migrateManaged(db, { ...binding, tenant: 'wrong' }), /binding/)
  await migrateManaged(db, binding)
  await provision(db, binding, [
    { account: 'admin', subject: 'admin', group: 'Operations', role: 'admin' },
  ])
  const runtime = await restricted(db)
  const admin = (path: string, body?: object) =>
    dispatch(
      runtime,
      { ...binding, subject: 'admin', request: crypto.randomUUID() },
      new URL('/api/' + path, 'https://example.invalid'),
      body ? 'POST' : 'GET',
      body,
    )
  await admin('service-calendar', {
    version: 0,
    calendar: { zone: 'UTC', startHour: 9, endHour: 17, holidays: [] },
  })
  await db.transaction(async (q) => {
    await q("UPDATE galactique_deployment SET version='managed-3'")
  })
  await migrateManaged(db, binding)
  await runtime.transaction(async (q) => {
    assert.equal((await q('SELECT version FROM galactique_deployment'))[0].version, runtimeVersion)
    const [file] = await q<{ internal: boolean; body: Uint8Array }>('SELECT * FROM galactique_files')
    assert.equal(file.internal, false)
    assert.equal(Buffer.from(file.body).toString(), 'test')
    await q('SELECT * FROM galactique_quotas')
    const evidence = [
      'galactique_company_actions',
      'galactique_company_links',
      'galactique_company_files',
      'galactique_authority',
      'galactique_deltas',
      'galactique_delta_acks',
      'galactique_hiring_history',
      'galactique_time_history',
      'galactique_time_changes',
      'galactique_time_batches',
      'galactique_time_exports',
      'galactique_expense_proofs',
      'galactique_expense_history',
      'galactique_expense_postings',
      'galactique_expense_refs',
      'galactique_journals',
      'galactique_decisions',
      'galactique_closes',
    ]
    const unexpected = await q(
      "SELECT tab FROM unnest($1::text[]) AS t(tab) WHERE NOT has_table_privilege(current_user,tab,'SELECT') OR NOT has_table_privilege(current_user,tab,'INSERT') OR has_table_privilege(current_user,tab,'UPDATE,DELETE,TRUNCATE')",
      [evidence],
    )
    assert.deepEqual(unexpected, [], 'Evidence must be readable and append-only for the runtime')
  })
  const action = (action: string, version: number, values: Record<string, string>) =>
    admin('company', {
      kind: 'channels',
      code: 'SHARED',
      version,
      action,
      values,
      token: crypto.randomUUID(),
    })
  await action('start', 0, { name: 'Shift notes', days: '7' })
  await action('post', 1, {
    type: 'Message',
    id: 'SHIFT',
    title: 'Shift handover',
    text: 'Fictional shift',
    audience: 'Team',
    bytes: btoa('Evidence'),
  })
  await db.transaction((q) => q("UPDATE galactique_deployment SET version='managed-4'"))
  await migrateManaged(db, binding)
  const path = 'company?kind=channels&code=SHARED'
  const detail = (await admin(path)).detail
  assert.equal(detail.version, 2)
  assert.equal(atob((await admin(path + '&file=' + detail.rows[0].file)).bytes), 'Evidence')
  await assert.rejects(
    runtime.transaction((q) => q("UPDATE galactique_company_actions SET action='erase'")),
    /permission/,
  )
  assert.equal((await admin('service-calendar')).version, 1)
  assert.deepEqual(await admin('ledger'), [])
  assert.deepEqual(await admin('staging'), [])
  assert.deepEqual((await admin('hiring')).roles, [])
  assert.deepEqual((await admin('timekeeping')).batches, [])
  assert.deepEqual((await admin('staffing')).workers, [])
})

test('A populated practice company starts once across repeated launches', async (t) => {
  const { database } = await import('../server/storage.ts')
  const db = await database('memory://')
  t.after(() => db.close())
  await practiceCompany(db)
  await practiceCompany(db)
  await db.transaction(async (q) => {
    assert.equal((await q('SELECT * FROM galactique_company_cases')).length, 3)
    for (const table of [
      'galactique_transfers',
      'galactique_requisitions',
      'galactique_charges',
      'galactique_expense_access',
      'galactique_timecards',
      'galactique_worker_skills',
      'galactique_workers',
      'galactique_absences',
      'galactique_forecasts',
      'galactique_journals',
      'galactique_conversions',
      'galactique_stage',
    ])
      assert.equal((await q('SELECT * FROM ' + table)).length, 1, table)
  })
})
