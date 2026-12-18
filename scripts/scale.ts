import { database } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { people } from '../shared/model.ts'
import type { Store } from '../server/storage.ts'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = await database('memory://')
const accesses: { read: number; queries: number } = { read: 0, queries: 0 }
const traced: Store = {
  ...db,
  transaction: (fn) =>
    db.transaction((q) =>
      fn(async (sql, args) => {
        const out = await q(sql, args)
        accesses.queries++
        if (/FROM galactique_records/i.test(sql))
          accesses.read += out.filter((r) => (r as { doc?: { table?: string } }).doc?.table).length
        return out as any
      }),
    ),
}
const call = (path: string, body?: unknown) =>
  dispatch(traced, people[0], new URL('/api/' + path, 'http://localhost'), body ? 'PATCH' : 'GET', body)
const observations: object[] = []
const trials = 20
async function measure(size: number, name: string, path: string, edit = false) {
  const times: number[] = []
  let result: any,
    loadedDocuments = 0,
    queries = 0,
    bytes = 0
  for (let i = 0; i < trials; i++) {
    accesses.read = accesses.queries = 0
    const t = performance.now()
    result = await call(path, edit ? { version: i + 1, patch: { title: 'Saved ' + i } } : undefined)
    times.push(performance.now() - t)
    loadedDocuments = Math.max(loadedDocuments, accesses.read)
    queries = Math.max(queries, accesses.queries)
    bytes = Math.max(bytes, Buffer.byteLength(JSON.stringify(result)))
  }
  times.sort((a, b) => a - b)
  const percentile = (p: number) => Math.round(times[Math.ceil(p * trials) - 1] * 10) / 10
  const observation = {
    size,
    name,
    trials,
    p50ms: percentile(0.5),
    p95ms: percentile(0.95),
    bytes,
    loadedDocuments,
    queries,
  }
  observations.push(observation)
  console.log(JSON.stringify(observation))
  assert.ok(loadedDocuments <= 20)
  return result
}
const now = Date.now()
const template = {
  table: 'incident',
  requester: 'Sam Taylor',
  owner: 'Alex Morgan',
  group: 'Service Desk',
  state: 'New',
  version: 1,
  priority: 3,
  description: '',
  approval: '',
  parent: '',
  related: [],
  fields: {},
  ended: 0,
  paused: 0,
  resolution: '',
  due: now + 999999,
}
try {
  let prev = 0
  for (const n of [1000, 50000]) {
    await db.transaction(async (q) => {
      await q(
        `INSERT INTO galactique_records(id,doc)
 SELECT 'B'||i,$1::jsonb || jsonb_build_object('id','B'||i,'title','Order desk '||i,'created',$2::bigint-i,'updated',$2::bigint-i)
 FROM generate_series($3::int,$4::int) i`,
        [JSON.stringify(template), now, prev + 1, n],
      )
      await q('ANALYZE galactique_records')
    })
    prev = n
    assert.equal((await measure(n, 'workspace', 'workspace')).counts.incident.total, n)
    assert.equal((await measure(n, 'queue', 'query?table=incident&limit=15')).total, n)
    assert.equal(
      (await measure(n, 'last page', 'query?table=incident&limit=15&offset=' + (n - 15))).rows.length,
      15,
    )
    assert.equal((await measure(n, 'search', 'records?q=B' + n))[0].id, 'B' + n)
    assert.equal((await measure(n, 'metrics', 'metrics?days=30')).totals.open, n)
    assert.equal((await measure(n, 'edit', 'records/B' + n, true)).version, trials + 1)
  }
  writeFileSync('docs/measurements.json', JSON.stringify(observations, null, 2) + '\n')
} finally {
  await db.close()
}
