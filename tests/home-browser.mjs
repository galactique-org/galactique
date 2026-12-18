import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { tour } from '../site/render.ts'
import { sections } from '../docs/product/render.ts'
import { productOrigin } from '../shared/brand.ts'

const live = process.argv.includes('--live')
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
const policy =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
const expected = sections.flatMap((s) => [...s.features, ...s.library]).length
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 110))
  })
  await page.route('**/*', (route) => {
    const request = route.request(),
      url = new URL(request.url())
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    if (
      url.origin !== productOrigin ||
      request.method() !== 'GET' ||
      !/^[\w-]+\.(?:html|js|css|png|svg)$/.test(name)
    ) {
      errors.push('Unexpected request: ' + url.pathname)
      return route.abort()
    }
    if (live) return route.continue()
    return route.fulfill({
      path: fileURLToPath(new URL('../site/' + name, import.meta.url)),
      headers: { 'Content-Security-Policy': policy },
    })
  })
  const checkWidth = async () =>
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Horizontal overflow',
    )
  const button = (name) => page.getByRole('button', { name, exact: true })
  const checkImage = async (selector) =>
    page.locator(selector).evaluate(async (img) => {
      await img.decode()
      if (!img.naturalWidth) throw Error('Missing image')
    })
  for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 850 })
    const result = await page.goto(productOrigin + '/')
    assert.equal(result.status(), 200)
    assert.match(result.headers()['content-security-policy'], /default-src 'none'/)
    await checkImage('.visual img')
    await checkWidth()
    const instanceRequest = page.getByRole('link', { name: 'Request an instance', exact: true })
    assert.equal(await instanceRequest.getAttribute('href'), 'https://beta.galactique.org/request')
    const demo = page.getByRole('link', { name: 'Try the live demo' })
    assert.equal(await demo.getAttribute('href'), 'https://beta.galactique.org/')
    assert.equal(await page.locator('.hero .primary').getAttribute('href'), '/features.html')
    if (width === 390) {
      await button('Menu').click()
      assert.ok(await page.locator('#nav').isVisible())
      await page.keyboard.press('Escape')
      assert.ok(await page.locator('#nav').isHidden())
      await button('Menu').click()
    }
    await page.getByRole('link', { name: 'Product tour' }).click()
    for (const t of tour) {
      const active = page.locator('#tour-' + t.id)
      await page.locator('#view-' + t.id).click()
      assert.equal(await page.locator('.panel:visible').count(), 1)
      assert.equal(
        await active.locator('a').getAttribute('href'),
        'https://beta.galactique.org/#' + t.route,
      )
      await checkImage('#tour-' + t.id + ' img')
      await checkWidth()
    }
    await button('Next example').click()
    assert.ok(await page.locator('#tour-team').isVisible())
    await button('Previous example').click()
    assert.ok(await page.locator('#tour-agent').isVisible())
    assert.equal(
      await page.getByRole('link', { name: 'Watch recorded AI demos' }).getAttribute('href'),
      'https://beta.galactique.org/#agent?replay=1',
    )
    await page.locator('[data-open="budget"]').click()
    await button('Enlarge Sheets example').click()
    await checkImage('dialog[open] img')
    await page.keyboard.press('Escape')
    await page.reload()
    await page.locator('#view-budget').focus()
    await page.keyboard.press('ArrowLeft')
    assert.ok(await page.locator('#tour-pages').isVisible())
    const caps = page.locator('.caps p')
    assert.ok(await caps.isHidden())
    await page.locator('.caps summary').click()
    assert.ok(await caps.isVisible())
    await page.getByRole('link', { name: 'Explore all features' }).click()
    const rows = page.locator('.rows article:visible')
    await page.waitForURL(productOrigin + '/features.html')
    assert.equal(await instanceRequest.getAttribute('href'), 'https://beta.galactique.org/request')
    await checkWidth()
    assert.equal(await rows.count(), expected)
    await page.fill('#query', 'T02')
    assert.equal(await rows.count(), 1)
    assert.match(await rows.innerText(), /backlog/)
    await page.selectOption('#edition', 'managed')
    assert.ok(await page.locator('#empty').isVisible())
    await button('Reset').click()
    await page.selectOption('#area', 'team')
    await page.selectOption('#edition', 'demo')
    assert.equal(await rows.count(), sections.find((s) => s.id === 'team').features.length)
    await button('Reset').click()
    await page.fill('#query', 'Request a company instance')
    assert.equal(
      await page.locator('.rows article:visible a[href="https://beta.galactique.org/request"]').count(),
      1,
    )
    await checkWidth()
    await button('Reset').click()
    assert.equal(await rows.count(), expected)
    console.log(
      width + 'px · ' + tour.length + ' tour screens and ' + expected + ' catalog entries verified',
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
