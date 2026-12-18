import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { register } from '../docs/enterprise/render.ts'

test('The offline workflow register matches the reviewed scope and local evidence', () => {
  const html = register()
  const saved = readFileSync(new URL('../docs/enterprise/index.html', import.meta.url), 'utf8')
  assert.ok(html === saved, 'Run npm run enterprise after changing the source register or template')
  const json = html.match(/<script type="application\/json" id="data">([\s\S]+?)<\/script>/)?.[1]
  assert.ok(json)
  const { entries, pilot, sources } = JSON.parse(json)
  const source = readFileSync(new URL('../docs/enterprise/WORKFLOWS.md', import.meta.url), 'utf8')
  const references = [...source.matchAll(/\]\((https:\/\/[^)]+)\)/g)].map((match) => match[1])
  assert.equal(sources, new Set(references).size)
  assert.deepEqual(
    entries.flatMap((row: { refs: { href: string }[] }) => row.refs.map((ref) => ref.href)),
    references,
  )
  const foundations = entries.filter((row: { wave: number }) => row.wave === 0)
  assert.ok(foundations.length && foundations.every((row: { id: string }) => pilot.includes(row.id)))
  assert.equal(new Set(pilot).size, pilot.length)
})
