import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const site = 'https://beta.galactique.org/'
const live = process.argv.includes('--live')
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  const failures = []
  page.on('pageerror', (err) => failures.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text().slice(0, 240))
  })
  await page.route('**/*', async (route) => {
    if (route.request().url() !== site || route.request().method() !== 'GET') {
      failures.push(route.request().url().slice(0, 90))
      return route.abort()
    }
    if (live) return route.continue()
    const html = readFileSync('dist/harbor.html', 'utf8')
    const hashes = [...html.matchAll(/<script type="module">([\s\S]+?)<\/script>/g)]
      .map((m) => "'sha256-" + createHash('sha256').update(m[1]).digest('base64') + "'")
      .join(' ')
    return route.fulfill({
      contentType: 'text/html',
      headers: {
        'Content-Security-Policy':
          "sandbox allow-scripts allow-downloads allow-forms; default-src 'none'; script-src 'wasm-unsafe-eval' " +
          hashes +
          "; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
      },
      body: html,
    })
  })
  page.setDefaultTimeout(12000)
  const response = await page.goto(site)
  assert.match(
    response.headers()['content-security-policy'],
    /sandbox allow-scripts allow-downloads allow-forms;/,
  )
  assert.match(response.headers()['content-security-policy'], /form-action 'none'/)
  assert.match(response.headers()['content-security-policy'], /connect-src 'none'/)
  assert.equal(await page.evaluate(() => self.origin), 'null')
  const admin = page.getByRole('region', { name: 'Public demo' })
  await admin.waitFor().catch(async (err) => {
    console.log(failures, (await page.locator('body').innerText()).slice(0, 200))
    throw err
  })
  assert.equal(
    await page
      .locator('a[href*="/workspace"],a[href*="/internal"],input[type=email],input[type=password]')
      .count(),
    0,
  )
  // Public recordings stay separate from the visitor's drafts, Agent threads and mutable data.
  const player = page.getByRole('dialog', { name: 'Recorded AI demos' })
  const control = (name) => player.getByRole('button', { name, exact: true })
  const watch = admin.getByRole('button', { name: 'Watch AI demos' })
  const viewport = page.viewportSize()
  await page.evaluate(() => {
    const original = window.harbor
    window.demoWrites = []
    window.harbor = (path, method, body) => {
      if (method !== 'GET') window.demoWrites.push([path, method])
      return original(path, method, body)
    }
  })
  await watch.click()
  await control('Pause').click()
  assert.ok(await control('Resume').isVisible())
  assert.equal(await player.getByText('Prepare laptops', { exact: true }).count(), 0)
  await control('Resume').click()
  await player.getByText('Run final walkthrough').waitFor()
  await control('Replay').click()
  await control('Show answer').click()
  await player.getByText(/Proposed workflow · Unpublished/).waitFor()
  await control('Next demo').click()
  await control('Show answer').click()
  await player.getByText(/The decision is still yours/).waitFor()
  await page.setViewportSize({ width: 375, height: 740 })
  await control('Licenses').click()
  await control('Show answer').click()
  await player.getByText(/18 seats are unassigned/).waitFor()
  // Compare the recording with the fresh seed so that drift breaks the demo check.
  const seats = await page.evaluate(async () => {
    const example = window.agentRecordings.find((r) => r.id === 'licenses')
    return Promise.all(
      example.findings.map(async (f) => {
        const { title, fields } = await window.harbor('records/' + f.record, 'GET')
        return [title, fields['Assigned seats'] + ' of ' + fields['Purchased seats'] + ' assigned']
      }),
    )
  })
  for (const [title, value] of seats) {
    await player.getByText(title, { exact: true }).waitFor()
    await player.getByText(value, { exact: true }).waitFor()
  }
  await control('Customer reply').click()
  await control('Show answer').click()
  await player.getByText(/keep the invitation link private/).waitFor()
  assert.equal(await player.getByRole('button', { name: /apply|confirm|send|publish/i }).count(), 0)
  assert.ok(
    await player.evaluate((el) =>
      [el, ...el.querySelectorAll('div')].every((d) => d.scrollWidth <= d.clientWidth + 1),
    ),
  )
  await page.keyboard.press('Escape')
  await player.waitFor({ state: 'hidden' })
  await page.setViewportSize(viewport)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(site + '#agent?replay=1')
  await player.getByText('Prepare laptops', { exact: true }).waitFor()
  assert.equal(page.url(), site + '#agent')
  await control('Close').click()
  const draft = page.getByRole('textbox', { name: 'Message agent' })
  await draft.fill('My local draft')
  await page.getByRole('button', { name: 'Play recorded AI examples' }).click()
  await control('Customer reply').click()
  await player.getByText(/Unsent draft/).waitFor()
  await control('Close').click()
  assert.equal(await draft.inputValue(), 'My local draft')
  assert.deepEqual(await page.evaluate(() => window.demoWrites), [])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(site + '#overview')
  const count = () =>
    page.evaluate(async () => (await window.harbor('query?table=incident', 'GET')).total)
  const before = await count()
  await page.evaluate(async () =>
    window.harbor('records/incident', 'POST', {
      title: 'Temporary demo incident',
      description: 'Only in this tab',
      fields: { Category: 'Network' },
    }),
  )
  assert.equal(await count(), before + 1)
  await admin.getByRole('button', { name: 'Impersonate user' }).click()
  await page.getByText('31 accounts', { exact: true }).waitFor()
  await page.getByRole('button', { name: /demo\.sam\b/ }).click()
  const banner = page.getByRole('region', { name: 'Impersonation' })
  await banner.getByText('demo.sam', { exact: true }).waitFor()
  assert.equal(
    await page.getByRole('button', { name: /Watch AI demos|Play recorded AI examples/ }).count(),
    0,
  )
  assert.equal(await page.getByRole('link', { name: 'Users', exact: true }).count(), 0)
  await banner.getByRole('button', { name: 'Return to admin' }).click()
  await admin.waitFor()
  assert.equal(await count(), before + 1)
  await page.reload()
  await admin.waitFor()
  assert.equal(await count(), before)
  if (!live && process.argv.includes('--coverage'))
    await (await import('./demo-coverage.mjs')).demoCoverage(page)
  else if (!live) {
    await (await import('./team-browser.mjs')).teamScenarios(page)
    await (await import('./mail-browser.ts')).sampleMailbox(page)
    await (await import('./automations-browser.ts')).automationScenario(page)
  }
  assert.deepEqual(failures, [])
  console.log(
    'Public demo is sandboxed. Recorded AI, admin, role switching, private edit, reset and zero external requests passed.',
  )
} finally {
  await browser.close()
}
