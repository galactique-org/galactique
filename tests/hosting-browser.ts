import type { Page } from 'playwright'
import { fixture } from './managed-browser.ts'
import assert from 'node:assert/strict'

export async function hostingBrowser(page: Page) {
  const app = await fixture(true)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(6000)
  const click = (name: string | RegExp) => page.getByRole('button', { name, exact: true }).click()
  const fits = async () =>
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  try {
    await page.route('**/*', async (route) => {
      const req = route.request()
      const result = await app.send({
        url: req.url(),
        method: req.method(),
        headers: await req.allHeaders(),
        body: req.postData(),
      })
      return route.fulfill(result)
    })
    await page.setViewportSize({ width: 390, height: 850 })
    await page.goto('https://beta.galactique.org/request')
    await page.getByLabel('Company name').fill('North Works')
    await page.getByLabel('Work email').fill('owner@example.org')
    const address = page.getByLabel('Preferred address')
    await address.fill('admin')
    assert.equal(await page.getByRole('button', { name: 'Submit request' }).isEnabled(), false)
    await address.fill('North-Works')
    await page.getByRole('textbox', { name: /What would/ }).fill('Manage our team requests')
    await fits()
    await click('Submit request')
    await page.getByRole('heading', { name: 'Request received' }).waitFor()
    await page.goto('https://admin.galactique.org/')
    await page.getByLabel('Owner key').fill('test-admin')
    await click('Sign in')
    await page.getByText('North Works', { exact: true }).waitFor()
    assert.ok(
      await page
        .locator('.ownerPage')
        .evaluate(
          (el) =>
            el.querySelector('header')!.getBoundingClientRect().bottom <=
            el.querySelector('h1')!.getBoundingClientRect().top,
        ),
    )
    await click('Review approval')
    const accept = page.getByRole('checkbox')
    await page.getByText(/Estimated base cost/).waitFor()
    await fits()
    await click('Confirm approve')
    assert.ok(await accept.isVisible())
    await accept.check()
    await click('Confirm approve')
    await page.getByText(/queued · Provision/i).waitFor()
    await fits()
    await page.setViewportSize({ width: 1360, height: 850 })
    await click('Costs')
    await click('Record costs')
    await page.getByLabel('Infrastructure').fill('7.20')
    await page.getByLabel('AI provider').fill('1.20')
    await click('Confirm cost')
    await page.getByText(/\$8.40 recorded/).waitFor()
    await click('Audit')
    await page.getByText(/approve provision/).waitFor()
    await click('Sign out')
    await page.getByLabel('Owner key').waitFor()
    assert.deepEqual(errors, [])
    console.log(
      'Private fixture passed company request, owner approval, queued deployment, costs, audit and sign-out.',
    )
  } finally {
    await page.close()
    await app.close()
  }
}
