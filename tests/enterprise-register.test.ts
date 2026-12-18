import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { register, workflowEntries } from '../docs/enterprise/render.ts'
import { coverage } from '../docs/inventory.ts'
import { acceptance } from '../docs/scope.ts'

const read = (file: string) => readFileSync(new URL('../docs/' + file, import.meta.url), 'utf8')

test('The offline workflow register matches the reviewed scope and local evidence', () => {
  const html = register()
  assert.ok(
    html === read('enterprise/index.html'),
    'Run npm run enterprise after changing the source register or template',
  )
  const json = html.match(/<script type="application\/json" id="data">([\s\S]+?)<\/script>/)?.[1]
  assert.ok(json)
  const { entries, pilot } = JSON.parse(json)
  const reviewed = workflowEntries()
  assert.ok(reviewed.length >= 97, 'Check for removed outcomes before changing the register baseline')
  assert.deepEqual(entries, reviewed)
  assert.doesNotMatch(html, /https?:\/\//i)
  assert.match(html, /id="area"/)
  for (const row of reviewed) {
    assert.equal(row.evidence.href, '../../' + row.evidence.label)
    assert.ok(read('enterprise/' + row.evidence.href).trim().length > 0, row.id)
  }
  const foundations = reviewed.filter((row) => row.wave === 0)
  assert.ok(foundations.length && foundations.every((row) => pilot.includes(row.id)))
  assert.equal(new Set(pilot).size, pilot.length)
})

test('The coverage ledger reflects every project workflow and open acceptance check', () => {
  const md = coverage()
  assert.ok(
    md === read('COVERAGE.md'),
    'Run npm run inventory after changing a requirement, model or guide',
  )
  assert.deepEqual(
    Array.from(md.matchAll(/^([A-Z]\d{2}) \| /gm), (m) => m[1]),
    workflowEntries().map((row) => row.id),
  )
  for (const [name, current, next, file] of acceptance) {
    assert.ok(
      md.includes([name, current, next, '[' + file + '](../tests/' + file + ')'].join(' | ')),
      name,
    )
  }
})

test('Product scope and planning links stay local to Galactique or point to public standards', () => {
  for (const file of [
    'REFERENCES.md',
    'COVERAGE.md',
    'PARTICIPATION.md',
    'WORKFLOWS.md',
    'enterprise/README.md',
    'enterprise/MIGRATION.md',
    'enterprise/ROADMAP.md',
    'enterprise/WORKFLOWS.md',
  ]) {
    for (const [address] of read(file).matchAll(/https?:\/\/[^\s)>"\x60]+/gi)) {
      const url = new URL(address)
      assert.ok(
        [
          'https://galactique.org',
          'https://beta.galactique.org',
          'https://pages.nist.gov',
          'https://www.rfc-editor.org',
        ].includes(url.origin),
        file + ' · ' + url.hostname,
      )
    }
  }
})
