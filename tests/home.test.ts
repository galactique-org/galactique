import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { homepage, featureGuide, tour } from '../site/render.ts'
import { sections, productUrl } from '../docs/product/render.ts'

const read = (name: string) => readFileSync(new URL('../site/' + name, import.meta.url), 'utf8')

test('Marketing pages reflect the current tour, product catalog and access paths', () => {
  const home = read('index.html'),
    guide = read('features.html')
  assert.ok(
    home === homepage() && guide === featureGuide(),
    'Regenerate the marketing pages with npm run docs',
  )
  assert.equal(new Set(tour.map((t) => t.id)).size, tour.length)
  assert.doesNotMatch(
    home,
    /demo roles|Harbor|demo\.(sam|james|maya)|Impersonate user|INC1010173|Dock 4/i,
  )
  assert.match(home, /demo needs no key/i)
  assert.match(home, /5 live AI turns in total/)
  assert.match(home, /25 AI turns/)
  assert.match(home, /75 provider requests/)
  assert.match(home, /per UTC month/)
  assert.match(home, /Independent beta\. Unaffiliated with ServiceNow/)
  assert.match(home, /https:\/\/beta\.galactique\.org\/access/)
  assert.match(home, /https:\/\/beta\.galactique\.org\/workspace/)
  const links = Array.from(guide.matchAll(/<article data-edition=[^]*?<a href="([^"]+)"/g), (m) =>
    m[1].replaceAll('&amp;', '&'),
  )
  assert.deepEqual(
    links,
    sections.flatMap((s) => [...s.features, ...s.library].map(productUrl)),
  )
  for (const page of [home, guide]) {
    assert.match(page, /Sign in with key/)
    const ids = Array.from(page.matchAll(/\sid="([^"]+)"/g), (m) => m[1])
    assert.equal(new Set(ids).size, ids.length)
    for (const [, anchor] of page.matchAll(/(?:href="#|aria-controls=")([\w-]+)"/g))
      assert.ok(ids.includes(anchor), anchor)
    for (const [, name] of page.matchAll(/(?:src|href)="\/([\w-]+\.(?:css|js|png|svg|html))"/g)) {
      assert.ok(readFileSync(new URL('../site/' + name, import.meta.url)).length > 0, name)
    }
    assert.doesNotMatch(page, /<style|<script(?! src="\/home.js" defer)|\s(?:style|on\w+)="/i)
  }
  for (const [, id] of home.matchAll(/data-open="([^"]+)"/g))
    assert.ok(
      tour.some((t) => t.id === id),
      id,
    )
})
