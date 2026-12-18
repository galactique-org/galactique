import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { areas, examples, prompts } from '../docs/product/catalog.ts'
import { sections, website, reference } from '../docs/product/render.ts'
import { guides } from '../shared/guides.ts'
import { base } from '../shared/catalog.ts'
import { builtins } from '../shared/apps.ts'
import { workforce } from '../server/company/workforce.ts'
import { payroll } from '../server/company/payroll.ts'
import { finance } from '../server/company/finance.ts'
import { programs } from '../server/company/programs.ts'
import { collaboration } from '../server/company/collaboration.ts'

const local = (file: string) => new URL('../docs/' + file, import.meta.url)
const read = (file: string) => readFileSync(local(file), 'utf8')
const tasks = areas.flatMap((a) => a.features)

test('feature guide maps the register, library, apps and Company forms', () => {
  const register = read('enterprise/WORKFLOWS.md')
  const ids = Array.from(register.matchAll(/^### ([A-Z]\d{2}) · /gm), (m) => m[1])
  assert.deepEqual(tasks.flatMap((f) => f.outcomes).sort(), ids.sort())
  assert.equal(
    register.match(/^Wave \d · Partial · /gm)?.length,
    ids.length,
    'Review partial coverage claims',
  )
  assert.deepEqual(
    sections.flatMap((a) => a.library.map((f) => f.route)).sort(),
    Object.keys(guides)
      .map((k) => 'guides/' + k)
      .sort(),
  )
  assert.deepEqual(
    sections.at(-1)?.features.map((f) => f.name),
    builtins.map((a) => a.name),
  )
  const forms = [...workforce, ...payroll, ...finance, ...programs, ...collaboration]
  const links = tasks.filter((f) => f.route.startsWith('company?kind='))
  assert.deepEqual(
    [...new Set(links.map((f) => f.route))].sort(),
    forms.map((f) => 'company?kind=' + f.key).sort(),
  )
  for (const f of links) {
    assert.equal(f.edition, 'preview')
    assert.equal(
      f.start,
      'Company workspace → ' + forms.find((form) => f.route === 'company?kind=' + form.key)?.title,
    )
  }
  for (const f of tasks.filter((f) => f.route.startsWith('table/'))) {
    assert(
      base.some((model) => f.route === 'table/' + model.key),
      f.name,
    )
  }
})

test('Team space, demo and hosting workflows are discoverable from the role guide', () => {
  const guide = read('WORKFLOWS.md')
  const rows = Array.from(guide.matchAll(/^\| ([A-Z]\d{2}) · (.+)$/gm), (m) => m[1])
  assert.equal(rows.length, new Set(rows).size)
  const team = tasks.filter((f) => f.route.startsWith('team?'))
  assert.deepEqual([...new Set(team.map((f) => f.route))].sort(), [
    'team?kind=channels',
    'team?kind=channels&view=board',
    'team?kind=channels&view=pages',
    'team?kind=channels&view=reports',
    'team?kind=channels&view=sheet',
    'team?kind=mail',
    'team?kind=mail&view=calendar',
  ])
  for (const f of team) {
    assert.ok(f.outcomes.length, f.name)
    for (const id of f.outcomes) assert.ok(rows.includes(id), 'Add a walkthrough for ' + id)
  }
  for (const id of ['P10', 'P11', 'P12']) assert.ok(rows.includes(id), id)
  for (const id of rows)
    assert.ok(
      tasks.some((f) => f.outcomes.includes(id)),
      id,
    )
  for (const route of ['/request', 'hosting']) {
    assert.equal(tasks.find((f) => f.route === route)?.edition, 'managed', route)
  }
})

test('feature editions are current, self-contained and have valid destinations', () => {
  const html = website(),
    md = reference()
  assert(read('product/index.html') === html, 'Refresh the searchable guide with npm run features')
  assert(read('FEATURES.md') === md, 'Refresh Markdown with npm run features')
  for (const guide of [html, md]) {
    assert.match(guide, /Galactique is an open-source platform/)
    assert.doesNotMatch(guide, /ServiceTomorrow|servicenowbeta\.com/i)
  }
  assert(!/\bsrc="(?!data:image\/png;base64,)/.test(html), 'Guide assets must load offline')
  const links = [...html.matchAll(/\bhref="(?!#)([^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&'))
  assert.deepEqual(
    links,
    sections
      .flatMap((s) => [...s.features, ...s.library])
      .map((f) => {
        if (f.route === '/request') return 'https://beta.galactique.org/request'
        if (f.edition === 'managed')
          return (
            'https://github.com/galactique-org/galactique/blob/main/docs/' +
            (f.route === 'hosting' ? 'HOSTING.md' : 'DEPLOYMENT.md#people-and-permissions')
          )
        return 'https://beta.galactique.org/#' + f.route
      }),
  )
  for (const url of links) assert.ok(md.includes('](' + url + ')'), url)
  assert.equal(html.match(/class="prompt"/g)?.length, Object.keys(prompts).length)
  const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (m) => m[1])
  assert.equal(new Set(ids).size, ids.length)
  for (const [, anchor] of html.matchAll(/href="#([\w-]+)"/g)) assert(ids.includes(anchor), anchor)
  for (const [, url] of md.matchAll(/\]\(([^)]+)\)/g)) {
    if (!url.startsWith('https:') && !url.startsWith('#') && !url.includes('Galactique.html'))
      assert(existsSync(local(url.split('#')[0])), url)
  }
  for (const name of Object.keys(prompts))
    assert.equal(tasks.filter((task) => task.name === name).length, 1, name)
  for (const example of examples) assert(areas.some((a) => a.id === example.area))
})
