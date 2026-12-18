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
    const old = await app.send({
      method: 'GET',
      url: 'https://beta.galactique.org/workspace',
      headers: {},
    })
    assert.equal(old.status, 302)
    assert.equal(old.headers.Location, '/#overview')
    const internal = await app.send({
      method: 'GET',
      url: 'https://beta.galactique.org/internal',
      headers: {},
    })
    assert.equal(internal.status, 200)
    assert.equal(internal.headers['X-Robots-Tag'], 'noindex, nofollow')
    const staffLink = page.getByRole('link', { name: 'Internal testing' })
    await page.goto('https://beta.galactique.org/request')
    assert.equal(await staffLink.count(), 0)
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
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('WebAuthn.enable')
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    })
    const token = await app.invitation()
    const addressField = page.getByLabel('Email address')
    const login = async (email: string, create = false) => {
      await addressField.fill(email)
      await click(create ? 'Create passkey' : 'Continue with passkey')
    }
    await page.goto('https://admin.galactique.org/#enroll=' + token)
    assert.equal(await staffLink.count(), 0)
    await login('wrong@example.org', true)
    await page.getByRole('alert').waitFor()
    assert.equal(page.url(), 'https://admin.galactique.org/')
    await login('owner@example.org', true)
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
    assert.equal(await staffLink.getAttribute('href'), 'https://beta.galactique.org/internal')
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
    await addressField.waitFor()
    await login('wrong@example.org')
    await page.getByRole('alert').waitFor()
    await login('owner@example.org')
    await click('Instances')
    await page.getByText('North Works', { exact: true }).waitFor()
    await click('Sign out')
    await addressField.waitFor()
    await page.goto('https://beta.galactique.org/internal')
    await page.getByRole('heading', { name: 'Internal testing' }).waitFor()
    await login('owner@example.org')
    await page.getByTitle('My account').waitFor()
    await page.getByRole('region', { name: 'Internal testing' }).waitFor()
    const user = await page.evaluate(async () => (await (await fetch('/api/workspace')).json()).user)
    assert.equal(user.role, 'admin')
    assert.equal(user.name, 'admin')
    await page.goto('https://beta.galactique.org/internal#users')
    await click('Add user')
    await page.getByLabel('Account name').fill('test-staff')
    await page.getByLabel('Sign-in email').fill('employee@example.org')
    await click('Create user')
    const link = await page.getByLabel('Private setup link').inputValue()
    assert.ok(link.startsWith('https://beta.galactique.org/internal#enroll='))
    await click('Done')
    const adminCookies = await page.context().cookies()
    await page.context().clearCookies()
    await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId })
    await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    })
    await page.goto('about:blank')
    await page.goto(link)
    await login('employee@example.org', true)
    await page.getByTitle('My account').waitFor()
    const checkAccess = () => page.evaluate(async () => (await fetch('/api/users')).status)
    assert.equal(await checkAccess(), 403)
    const staffCookies = await page.context().cookies()
    await page.context().clearCookies()
    await page.context().addCookies(adminCookies)
    await page.goto('https://beta.galactique.org/internal#users')
    await page.reload()
    await click('Manage test-staff')
    await click('Reset passkey')
    await click('Confirm reset passkey')
    assert.ok((await page.getByLabel('Private setup link').inputValue()) !== link)
    await page.context().clearCookies()
    await page.context().addCookies(staffCookies)
    assert.equal(await checkAccess(), 401)
    await page.goto('about:blank')
    await page.goto(link)
    await login('employee@example.org', true)
    await page.getByRole('alert').waitFor()
    await page.goto('about:blank')
    await page.goto('https://beta.galactique.org/internal')
    await login('employee@example.org')
    await page.getByRole('alert').waitFor()
    assert.deepEqual(errors, [])
    console.log(
      'Private fixture passed owner and employee passkeys, roles, reset, company requests, costs and sign-out.',
    )
  } finally {
    await page.close()
    await app.close()
  }
}
