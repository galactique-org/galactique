import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { database } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { historyExample, headerFor } from '../shared/staging.ts'
import type { HistoryPage } from '../shared/staging.ts'
import type { Handoff, Side, Delta } from '../shared/handoff.ts'
import { people } from '../shared/model.ts'

// Synthetic data only. Exercise the same package validation, commands and checkpoints
// used by the browser, with a new disposable store and no connection parameters.
const [size = '2000', ...rest] = process.argv.slice(2)
const count = Number(size)
if (rest.length || !Number.isSafeInteger(count) || count < 1 || count > 2000)
  throw Error('Supply one incident count from 1 through 2000.')
const bundle = await historyExample()
const template = bundle.pages[0]
bundle.pages = []
for (let offset = 0; offset < count; offset += 100) {
  const page: HistoryPage = { page: bundle.pages.length + 1, result: [], history: [] }
  for (let i = offset; i < Math.min(offset + 100, count); i++) {
    const record = structuredClone(template.result[0])
    const id = 'case-' + i
    Object.assign(record.record, {
      sys_id: id,
      number: 'INC' + (100000 + i),
      parent_incident: i ? 'case-' + Math.floor((i - 1) / 2) : '',
    })
    const history = structuredClone(template.history[0])
    history.incident = id
    history.notes[0].id = id + '-public'
    history.notes[1].id = id + '-internal'
    history.files[0].id = id + '-file'
    page.result.push(record)
    page.history.push(history)
  }
  bundle.pages.push(page)
}
bundle.manifest.expectedPages = bundle.pages.length
bundle.manifest.expectedRows = count
const db = await database('memory://')
try {
  const call = (path: string, body?: object) =>
    dispatch(
      db,
      people[0],
      new URL('/api/' + path, 'https://example.invalid'),
      body ? 'POST' : 'GET',
      body,
    )
  const start = performance.now()
  const { id: run } = await call('staging', { action: 'begin', header: await headerFor(bundle) })
  for (const page of bundle.pages) await call('staging', { action: 'page', id: run, page })
  const status = await call('staging', { action: 'verify', id: run })
  assert.equal(status.status, 'Verified', JSON.stringify(status.issues))
  const send = (body: object) => call('handoff', { ...body, run })
  const read = async (): Promise<Handoff> => call('handoff?run=' + run)
  await send({ action: 'open' })
  const initial = await read()
  assert.equal(initial.rows.length, count)
  assert.equal(initial.matched, true)
  const opened = performance.now()
  async function pass(writer: Side, epoch: number) {
    const offset = epoch === 1 ? 0 : count
    for (let skip = 0; skip < count; skip += 100) {
      const events: Delta[] = []
      for (let i = skip; i < Math.min(count, skip + 100); i++) {
        events.push({
          writer,
          epoch,
          sequence: offset + i + 1,
          external: 'case-' + i,
          token: writer + '-' + i,
          change: { kind: 'Edit', revision: epoch === 1 ? '3' : '4', title: writer + ' revision ' + i },
        })
      }
      const payload = { action: 'send', format: 'galactique-deltas-1', events }
      await send(payload)
      await send(payload)
    }
    const pending = await read()
    assert.equal(pending.head, offset + count)
    assert.equal(pending.delivered, offset)
    assert.equal(pending.matched, false)
    await assert.rejects(send({ action: 'switch', epoch, checkpoint: pending.checkpoint }), /Deliver/)
    for (let i = 0; i < count; i += 100) {
      const body = { action: 'sync', epoch, through: offset + Math.min(count, i + 100) }
      await send(body)
      await send(body)
    }
    const view = await read()
    assert.equal(view.matched, true)
    assert.equal(view.head, view.delivered)
    assert.equal(view.digests.Source, view.digests.Target)
    await send({ action: 'switch', epoch, checkpoint: view.checkpoint })
  }
  await pass('Source', 1)
  const switched = performance.now()
  await pass('Target', 2)
  const final = await read()
  const returned = performance.now()
  assert.equal(final.writer, 'Source')
  assert.equal(final.epoch, 3)
  assert.equal(final.rows.length, count)
  assert.equal(final.matched, true)
  for (const [index, row] of final.rows.entries()) {
    assert.equal(row.external, initial.rows[index].external)
    assert.equal(row.local, initial.rows[index].local)
    assert.equal(row.revision, '5')
    assert.equal(row.title, 'Target revision ' + row.external.slice(5))
  }
  await db.transaction(async (q) => {
    for (const table of ['galactique_deltas', 'galactique_delta_acks'])
      assert.equal(Number((await q('SELECT count(*) AS n FROM ' + table))[0].n), 2 * count)
    for (const table of [
      'galactique_records',
      'galactique_stream',
      'galactique_events',
      'galactique_deliveries',
      'galactique_jobs',
      'galactique_files',
      'galactique_runs',
    ])
      assert.equal((await q('SELECT 1 FROM ' + table + ' LIMIT 1')).length, 0)
  })
  console.log(
    JSON.stringify(
      {
        engine: 'PGlite in memory',
        mode: 'sequential synthetic rehearsal',
        incidents: count,
        pages: bundle.pages.length,
        events: final.head,
        receipts: final.delivered,
        retriedEvents: 2 * count,
        writer: final.writer,
        epoch: final.epoch,
        digests: final.digests,
        elapsedMs: {
          stageAndInitialize: Math.round(opened - start),
          replayAndSwitch: Math.round(switched - opened),
          replayAndReturn: Math.round(returned - switched),
        },
        operationalEvents: 0,
        cutoverApproved: false,
      },
      null,
      2,
    ),
  )
} finally {
  await db.close()
}
