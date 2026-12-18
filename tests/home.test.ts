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
  assert.match(home, /No sign-in needed\. Reload to reset the demo/i)
  for (const page of [home, guide])
    assert.doesNotMatch(page, /beta\.galactique\.org\/(workspace|internal)|admin\.galactique\.org/i)
  assert.doesNotMatch(home, /AI trial|Sign in with key|\/workspace|provider requests/)
  assert.match(home, /Dedicated hosting/)
  assert.match(home, /no per-seat fee/)
  assert.match(home, /Independent beta\. Unaffiliated with ServiceNow/)
  assert.ok(home.includes('https://beta.galactique.org/request'))
  const links = Array.from(guide.matchAll(/<article data-edition=[^]*?<a href="([^"]+)"/g), (m) =>
    m[1].replaceAll('&amp;', '&'),
  )
  assert.deepEqual(
    links,
    sections.flatMap((s) => [...s.features, ...s.library].map(productUrl)),
  )
  for (const page of [home, guide]) {
    assert.match(page, /Request an instance/)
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
