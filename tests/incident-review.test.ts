import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { incidentExample } from '../shared/incident-example.ts'
import {
  maxReviewBytes,
  parseExtract,
  readMappings,
  reviewIncidents,
} from '../shared/incident-review.ts'
import type { Extract } from '../shared/incident-review.ts'

const parse = (input: unknown) => parseExtract(JSON.stringify(input))
function clean(): Extract {
  return parseExtract(
    readFileSync(new URL('../docs/enterprise/incident-corrected.json', import.meta.url), 'utf8'),
  )
}
const codes = (input: Extract) => reviewIncidents(parse(input)).actions.map((a) => a.code)

test('Preflight checks every page without mutating the source or disclosing record text', () => {
  const input = incidentExample()
  input.pages[0].result[0].record.short_description = 'Private source material'
  const before = JSON.stringify(input)
  const report = reviewIncidents(input)
  assert.equal(report.status, 'Blocked')
  assert.equal(report.findings.length, 8)
  assert.equal(report.summary.blockedRows, 3)
  assert.equal(report.summary.internalNotes, 3)
  assert.equal(report.summary.attachments, 3)
  assert.equal(report.findings.find((f) => f.code === 'parent')!.id, 'case-103')
  assert.equal(report.findings.find((f) => f.code === 'drift')!.id, 'case-102')
  assert.equal(report.codes.find((c) => c.value === 'printer')!.count, 2)
  assert.doesNotMatch(JSON.stringify(report), /Private source material|staff-3|case-404/)
  assert.equal(JSON.stringify(input), before)
  const corrected = reviewIncidents(clean())
  assert.equal(corrected.status, 'Checks passed')
  assert.equal(corrected.cutoverApproved, false)
  assert.equal(corrected.clocks.length, 3)
  assert.deepEqual(corrected.actions, [])
})

test('Missing pages, changed revisions, exact duplicates and reused display numbers block review', () => {
  const a = clean()
  a.pages.pop()
  assert.ok(codes(a).includes('scope'))
  const b = clean()
  b.pages[1].page = 1
  assert.deepEqual(codes(b), ['scope'])
  const c = clean(),
    copy = structuredClone(c.pages[0].result[0])
  c.pages[1].result.push(copy)
  assert.ok(codes(c).includes('duplicate'))
  copy.record.sys_mod_count = '4'
  assert.ok(codes(c).includes('conflict'))
  copy.record.sys_mod_count = '3'
  copy.record.short_description = 'New title'
  assert.ok(codes(c).includes('conflict'))
  copy.record.sys_id = 'case-104'
  assert.ok(codes(c).includes('number'))
  copy.record.sys_mod_count = 'invalid'
  assert.ok(codes(c).includes('identifier'))
})

test('An unresolved parent chain, cyclic link or ambiguous identity cannot silently pass', () => {
  const input = clean()
  const first = input.pages[0].result[0].record
  first.parent_incident = 'case-103'
  assert.equal(reviewIncidents(input).findings.filter((f) => f.code === 'parent').length, 3)
  first.parent_incident = 'nonexistent'
  assert.equal(reviewIncidents(input).findings.filter((f) => f.code === 'parent').length, 3)
  first.parent_incident = ''
  input.manifest.people.push({ source: 'other-caller', account: 'caller' })
  assert.equal(reviewIncidents(input).summary.blockedRows, 3)
  input.manifest.people.pop()
  input.manifest.people.push({ source: 'staff-1', account: 'other' })
  assert.deepEqual(codes(input), ['identity'])
})

test('Custom fields and unsupported rules are attributed without executing or revealing their content', () => {
  const input = clean()
  input.manifest.automations = ['flow-9']
  const r = input.pages[0].result[1].record
  r.u_private_note = 'do not expose'
  delete r.number
  const report = reviewIncidents(parse(input))
  assert.ok(report.findings.some((f) => f.id === 'flow-9' && f.code === 'automation'))
  assert.ok(
    report.findings.some(
      (f) => f.id === 'case-102' && f.code === 'unsupported' && f.field === 'u_private_note',
    ),
  )
  assert.equal(report.inventory.find((c) => c.field === 'number')!.present, 2)
  assert.doesNotMatch(JSON.stringify(report), /do not expose/)
  assert.equal(report.summary.blockedRows, 1)
})

test('Choice mappings use the source instance and actual destination options', () => {
  const input = clean()
  const file = JSON.stringify({
    format: 'galactique-incident-mapping-1',
    source: input.manifest.source,
    choices: input.manifest.choices,
  })
  assert.throws(() => readMappings(file, 'other-source'), /mapping file/)
  assert.throws(() => readMappings('bad', 'other-source'), /mapping file/)
  input.manifest.choices.category.printer = 'Not an option'
  assert.deepEqual(codes(input), ['choice'])
  const reviewed = readMappings(file, input.manifest.source)
  assert.deepEqual(reviewIncidents(input, reviewed).findings, [])
  input.manifest.choices.priority['2'] = '5'
  assert.equal(reviewIncidents(input).actions[0].count, 5)
})

test('Clock counts a Friday and Tuesday across DST, an excluded Monday and a one-hour hold', () => {
  const input = clean()
  const first = input.pages[0].result[0]
  assert.equal(reviewIncidents(input).clocks[0].calculated, 120)
  input.manifest.asOf = '2026-03-10T20:00:00Z'
  assert.equal(reviewIncidents(input).clocks[0].calculated, 0)
  input.manifest.calendar.holidays = []
  assert.equal(reviewIncidents(input).clocks[0].calculated, -480)
  first.clock!.holds.push({ start: '2026-03-10T10:30:00-07:00', end: null })
  first.record.state = '3'
  input.manifest.choices.state['3'] = 'On hold'
  first.record.hold_reason = 'Waiting'
  assert.ok(codes(input).includes('clock'))
  first.clock!.holds[1].start = '2026-03-10T11:00:00-07:00'
  assert.equal(reviewIncidents(input).clocks[0].calculated, -360)
  input.manifest.calendar.zone = 'invalid-zone'
  assert.ok(codes(input).includes('calendar'))
})

test('Missing proofs and reversed dates fail closed. A resolved incident stops at resolution', () => {
  const input = clean()
  for (const entry of input.pages.flatMap((p) => p.result)) {
    Object.assign(entry.record, { resolved_at: '2026-03-10T11:00:00-07:00', close_notes: 'Fixed' })
  }
  input.manifest.fields.push('resolved_at', 'close_notes')
  input.manifest.choices.state['2'] = 'Resolved'
  input.manifest.asOf = '2026-03-10T20:00:00Z'
  assert.deepEqual(codes(input), [])
  const first = input.pages[0].result[0]
  first.record.resolved_at = '2026-03-06T12:00:00-08:00'
  delete first.journal
  delete first.attachments
  delete first.clock
  assert.deepEqual(codes(input), ['journal', 'files', 'lifecycle', 'clock'])
})

test('Malformed input and out-of-range pages give bounded errors without payload values', () => {
  assert.throws(() => parseExtract('x'.repeat(maxReviewBytes + 1)), /4 MiB/)
  assert.throws(() => parseExtract('{"secret"'), /^Error: Invalid JSON\./)
  const input = clean()
  input.pages[1].page = 21
  assert.throws(() => parse(input), /page entry 2/)
  const bad = clean()
  Object.assign(bad.pages[0].result[0], { journal_text: 'hidden' })
  assert.throws(
    () => parse(bad),
    (e) => e instanceof Error && !e.message.includes('hidden') && e.message.includes('row 1'),
  )
})

test('CLI distinguishes failed checks, invalid input and a clean snapshot', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'galactique-assess-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'input.json')
  const run = (arg: string) =>
    spawnSync(process.execPath, ['scripts/assess-incidents.ts', arg], { encoding: 'utf8' })
  const fixture = run('--example')
  assert.equal(fixture.status, 0)
  await writeFile(path, fixture.stdout)
  const blocked = run(path)
  assert.equal(blocked.status, 1)
  assert.equal(JSON.parse(blocked.stdout).findings.length, 8)
  const map = join(dir, 'choices.json'),
    { source, choices } = clean().manifest
  await writeFile(map, JSON.stringify({ format: 'galactique-incident-mapping-1', source, choices }))
  const revised = spawnSync(process.execPath, ['scripts/assess-incidents.ts', path, map], {
    encoding: 'utf8',
  })
  assert.equal(revised.status, 1)
  assert.equal(JSON.parse(revised.stdout).findings.length, 5)
  await writeFile(path, 'private text')
  const error = run(path)
  assert.equal(error.status, 2)
  assert.doesNotMatch(error.stdout + error.stderr, /private text|input.json/)
  await writeFile(path, JSON.stringify(clean()))
  assert.equal(run(path).status, 0)
})

test('A 2,000-incident forward chain resolves across all 20 pages and a cycle blocks every dependent', () => {
  const input = clean(),
    first = input.pages[0].result[0]
  input.manifest.expectedRows = 2000
  input.manifest.expectedPages = 20
  input.pages = Array.from({ length: 20 }, (_, i) => ({
    page: i + 1,
    result: Array.from({ length: 100 }, (_, j) => {
      const n = i * 100 + j
      return {
        ...first,
        record: {
          ...first.record,
          sys_id: 'case-' + n,
          number: 'INC' + n,
          parent_incident: n < 1999 ? 'case-' + (n + 1) : '',
        },
      }
    }),
  }))
  const report = reviewIncidents(parse(input))
  assert.equal(report.clocks.length, 2000)
  assert.equal(report.findings.length, 0)
  input.pages[19].result[99].record.parent_incident = 'case-1998'
  assert.equal(reviewIncidents(parse(input)).summary.blockedRows, 2000)
})
