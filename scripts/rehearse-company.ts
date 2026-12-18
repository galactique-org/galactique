import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { dispatch } from '../server/router.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { restricted } from '../tests/restricted.ts'
import type { Store } from '../server/tables.ts'
import { fingerprint } from '../shared/staging.ts'
import type { ImportReview } from '../shared/company-import.ts'
import { parseSheet } from '../shared/company-import.ts'

// This rehearsal only uses synthetic subjects in isolated in-memory databases.
const binding = { tenant: 'rehearsal', issuer: 'https://example.invalid', audience: 'practice' }
const requests = (store: Store) => (subject: string, path: string, body?: object) =>
  dispatch(
    store,
    { ...binding, subject, request: crypto.randomUUID() },
    new URL('/api/' + path, 'https://example.invalid'),
    body ? 'POST' : 'GET',
    body,
  )
const open = (db: PGlite): Store => ({
  close: () => db.close(),
  transaction: (fn) =>
    db.transaction((tx) =>
      fn(async <T>(sql: string, args?: unknown[]) => (await tx.query<T>(sql, args)).rows),
    ),
})
const bytes = readFileSync(new URL('../docs/enterprise/mail-example.json', import.meta.url))
const example = parseSheet(
  readFileSync(new URL('../docs/enterprise/orders-example.csv', import.meta.url), 'utf8'),
)
assert.deepEqual(example.headers.slice(0, 4), ['Legacy order', 'title', 'operator', 'target'])
const pages = Array.from({ length: 10 }, (_, page) => ({
  source: 'LEGACY',
  kind: 'production',
  rows: Array.from({ length: 100 }, (_, line) => {
    const [id, title, , target] = example.rows[line % example.rows.length]
    return { code: [id, page, line].join('-'), values: { title, operator: 'operator', target } }
  }),
}))
const signatures: string[] = []
async function checkState(db: Store) {
  const call = requests(db)
  const path = 'company?kind=mail&code=MAIL'
  const file = (await call('reader', path)).detail.rows.find((r: { file?: string }) => r.file).file
  const attachment = await call('reader', path + '&file=' + file)
  assert.equal(atob(attachment.bytes), 'Kits 5\n')
  await assert.rejects(call('outsider', path + '&file=' + file), /unavailable/)
  const work = await call('operator', 'company?kind=production')
  assert.equal(work.items.length, 100)
  assert.equal(work.more, true)
  assert.equal((await call('outsider', 'company?kind=production')).items.length, 0)
  const record = await call('operator', 'company?kind=production&code=' + pages[0].rows[0].code)
  assert.equal(record.detail.status, 'Shortage')
  const rows = await db.transaction((q) =>
    q<{ kind: string; code: string; version: number; doc: object; hash: string }>(
      'SELECT c.kind,c.code,c.version,c.doc,a.hash FROM galactique_company_cases c JOIN galactique_company_actions a USING(kind,code,version) ORDER BY c.kind,c.code',
    ),
  )
  assert.equal(rows.length, 1001)
  for (const r of rows) assert.equal(r.hash, await fingerprint(r.doc))
  const history = await db.transaction((q) =>
    q('SELECT * FROM galactique_company_actions ORDER BY kind,code,version'),
  )
  assert.equal(history.length, 1005)
  const references = await db.transaction((q) =>
    q('SELECT * FROM galactique_company_links ORDER BY scope,source'),
  )
  assert.equal(references.length, 1)
  const summary = {
    cases: rows.length,
    receipts: history.length,
    uniqueReferences: references.length,
    attachment: file,
    integrity: await fingerprint({ rows, history, references }),
  }
  return summary
}
const source = new PGlite()
const db = open(source)
let snapshot: Blob, before: Awaited<ReturnType<typeof checkState>>
try {
  await migrateManaged(db, binding)
  await provision(
    db,
    binding,
    ['owner', 'operator', 'reader', 'outsider'].map((account) => ({
      subject: account,
      account,
      role: account === 'owner' ? 'admin' : 'employee',
      group: 'Operations',
    })),
  )
  const runtime = await restricted(db),
    call = requests(runtime)
  for (const page of pages) {
    const preview: ImportReview = await call('owner', 'company/import', page)
    assert.ok(preview.signature)
    assert.ok(preview.rows.every((r) => r.status === 'New'))
    const committed: ImportReview = await call('owner', 'company/import', {
      ...page,
      signature: preview.signature,
    })
    assert.equal(committed.signature, preview.signature)
    signatures.push(preview.signature)
  }
  const action = (
    kind: string,
    code: string,
    version: number,
    action: string,
    values: Record<string, string>,
  ) => call('owner', 'company', { kind, code, version, action, values, token: crypto.randomUUID() })
  const first = pages[0].rows[0].code
  await action('production', first, 1, 'part', { part: 'CARTON', per: '2' })
  await action('production', first, 2, 'receive', { part: 'CARTON', lot: 'P1', count: '1' })
  await action('mail', 'MAIL', 0, 'start', { name: 'Shared', days: '36500' })
  await action('mail', 'MAIL', 1, 'import', { manifest: bytes.toString('base64') })
  await action('mail', 'MAIL', 2, 'delegate', { name: 'reader', role: 'Reader' })
  before = await checkState(runtime)
  snapshot = await source.dumpDataDir('gzip')
} finally {
  await db.close()
}
const restored = open(new PGlite({ loadDataDir: snapshot }))
try {
  await migrateManaged(restored, binding)
  const runtime = await restricted(restored),
    call = requests(runtime)
  const after = await checkState(runtime)
  assert.deepEqual(after, before)
  let retried = 0
  for (const [index, page] of pages.entries()) {
    const replay: ImportReview = await call('owner', 'company/import', {
      ...page,
      signature: signatures[index],
    })
    assert.equal(replay.signature, signatures[index])
    assert.ok(replay.rows.every((r) => r.status === 'Matched'))
    retried += replay.rows.length
  }
  const final = await checkState(runtime)
  assert.deepEqual(final, before)
  console.log(
    JSON.stringify(
      {
        engine: 'PGlite in memory with restricted runtime role',
        mode: 'synthetic sequential import, compressed snapshot, fresh restore, replay',
        orders: 1000,
        pages: pages.length,
        retried,
        before,
        after,
        final,
        productionApproved: false,
      },
      null,
      2,
    ),
  )
} finally {
  await restored.close()
}
