import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import type { Store } from '../server/tables.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { grants, assertRuntime } from '../server/postgres.ts'
import { agent } from '../server/agent.ts'
import { dispatch } from '../server/router.ts'
import { digest, secret } from '../server/access.ts'
import { work } from '../server/customer.ts'

const asStore = (db: PGlite, runtime = false): Store => ({
  close: () => db.close(),
  transaction: (fn) =>
    db.transaction(async (tx) => {
      if (runtime) await tx.query('SET LOCAL ROLE galactique_runtime')
      return fn(async (sql, args) => (await tx.query(sql, args)).rows as any)
    }),
})
const binding = {
  origin: 'https://cloud.example',
  issuer: 'https://cloud.example',
  tenant: 'north',
  audience: 'service',
}
const actor = { ...binding, subject: 'principal', request: crypto.randomUUID() }
const url = (path: string) => new URL('/api/' + path, binding.origin)
test('Customer runtime cannot mutate grants or logs and recovery retains committed work, identities and chats', async () => {
  const db = new PGlite(),
    owner = asStore(db),
    runtime = asStore(db, true)
  await migrateManaged(owner, binding)
  await provision(owner, binding, [
    {
      subject: actor.subject,
      account: 'supervisor',
      group: 'Operations',
      role: 'admin',
      digest: digest(secret()),
    },
  ])
  await grants(owner, digest(secret()))
  await assert.rejects(assertRuntime(owner))
  await assertRuntime(runtime)
  for (const sql of [
    'DELETE FROM galactique_audit',
    "UPDATE galactique_principals SET role='admin'",
    'CREATE TABLE galactique_injected(txt text)',
    'UPDATE galactique_versions SET version=0',
  ])
    await assert.rejects(
      runtime.transaction((q) => q(sql)),
      /permission denied/,
    )
  await work(runtime, binding)
  const t: any = await agent(runtime, actor, url('agent'), 'POST', {
    prompt: 'Report an issue with backup software',
  })
  const applied: any = await agent(runtime, actor, url('agent/' + t.id), 'POST', {
    action: 'apply',
    version: t.version,
  })
  const id = applied.messages[0].results[0].record
  const raw = await db.dumpDataDir()
  await db.close()
  const recovered = await PGlite.create({ loadDataDir: raw })
  try {
    const mirror = asStore(recovered, true)
    await assertRuntime(mirror)
    const item = await dispatch(mirror, actor, url('records/' + id), 'GET', null)
    assert.match(item.title, /backup software/)
    const saved: any = await agent(mirror, actor, url('agent/' + t.id), 'GET', null)
    assert.deepEqual(saved, applied)
    await assert.rejects(
      agent(mirror, actor, url('agent/' + t.id), 'POST', { action: 'apply', version: 1 }),
      /already handled/,
    )
    assert.ok(
      Number(
        (await recovered.query<{ n: string }>('SELECT count(*) AS n FROM galactique_audit')).rows[0].n,
      ) > 0,
    )
  } finally {
    await recovered.close()
  }
})
