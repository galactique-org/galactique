import assert from 'node:assert/strict'
import { chromium, type Browser, type Page } from 'playwright'
import { fixture } from './managed-browser.ts'
import { mailService, mailConfig } from '../server/mail.ts'

export async function sampleMailbox(page: Page) {
  await page.getByRole('link', { name: 'Mail', exact: true }).click()
  const main = page.locator('main')
  const click = (name: string) => main.getByRole('button', { name, exact: true }).click()
  const row = (key: string) => main.locator('.mcRow').filter({ hasText: key }).first()
  await click('Compose')
  await main.getByLabel('To', { exact: true }).fill('casey@example.org')
  await main.getByTitle('Discard draft').click()
  await click('Confirm discard')
  await row('Morning dispatch').click()
  await main
    .getByText(/The first truck arrives/)
    .last()
    .waitFor()
  await main.getByTitle('Star message').click()
  await main.getByTitle('Remove star').waitFor()
  await main.getByTitle('Archive message').click()
  await click('Archive')
  await row('Morning dispatch').click()
  await main.getByTitle('Move to Inbox').click()
  await click('Inbox')
  await page.setViewportSize({ width: 375, height: 812 })
  await row('Morning dispatch').click()
  await main.getByTitle('Back to mail').click()
  await main.getByLabel('Search folder').fill('dispatch notes')
  await main.getByLabel('Search folder').press('Enter')
  assert.equal(await main.locator('.mcRow').count(), 1)
  await row('Morning dispatch').click()
  await click('Reply')
  assert.equal(await main.getByLabel('To', { exact: true }).inputValue(), 'ada@example.org')
  await main.getByLabel('Message body').fill('Meet at 11.')
  await main.getByTitle('Minimize draft').click()
  await click('Resume draft')
  assert.equal(await main.getByLabel('Message body').inputValue(), 'Meet at 11.')
  await main
    .getByLabel('Attach files')
    .setInputFiles({ name: 'Test.txt', mimeType: 'text/plain', buffer: Buffer.from('Dispatch') })
  await main.getByText('Test.txt').waitFor()
  await click('Simulate send')
  await row('Meet at 11.').click()
  await main.getByText('Test.txt').waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await page.setViewportSize({ width: 1400, height: 960 })
  console.log(
    'Practice mail search, flags, archive, restore, mobile reply, attachment and simulated delivery passed.',
  )
}
export async function managedMail(browser: Browser) {
  const origin = 'https://workspace.example.org'
  const address = 'dispatch@example.org'
  let submitted = 0
  const provider = mailService(
    origin,
    mailConfig.parse({ google: { clientId: 'fictional', clientSecret: 'fixture' } }),
    async (url, options) => {
      const u = new URL(String(url))
      if (u.pathname === '/token') return Response.json({ access_token: 'temporary-fixture' })
      if (u.pathname.endsWith('/profile')) return Response.json({ emailAddress: address })
      if (u.pathname.endsWith('/messages')) return Response.json({ messages: [{ id: '1' }] })
      if (u.searchParams.get('format') === 'metadata')
        return Response.json({
          labelIds: ['INBOX'],
          payload: { headers: [{ name: 'Subject', value: 'Pilot delivery' }] },
        })
      if (u.searchParams.get('format') === 'raw')
        return Response.json({
          raw: Buffer.from(
            'From: avery@example.org\r\nSubject: Pilot delivery\r\n\r\nDue at 11.',
          ).toString('base64url'),
        })
      if (u.pathname.endsWith('/send')) {
        assert.equal(options?.method, 'POST')
        submitted++
        return Response.json({ id: '123' })
      }
      throw Error('Unexpected fixture request')
    },
  )
  const app = await fixture(false, provider)
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await page.route('**/*', async (route) => {
      const r = route.request(),
        u = new URL(r.url())
      if (u.origin === 'https://accounts.google.com') {
        const redirect = new URL(u.searchParams.get('redirect_uri')!)
        assert.equal(redirect.href, origin + '/mail-return/google')
        redirect.searchParams.set('code', 'fixture')
        redirect.searchParams.set('state', u.searchParams.get('state')!)
        return route.fulfill({
          contentType: 'text/html',
          body: '<a href="' + redirect.href + '">Allow test connection</a>',
        })
      }
      assert.equal(u.origin, origin)
      await route.fulfill(
        await app.send({
          url: r.url(),
          method: r.method(),
          body: r.postData(),
          headers: await r.allHeaders(),
        }),
      )
    })
    await page.goto(origin)
    await page.getByLabel('Workspace key').fill('test-operator')
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
    await click('Sign in')
    await page.getByRole('link', { name: 'Mail', exact: true }).click()
    await click('Connect Gmail')
    await page.getByText('Allow test connection').click()
    await page.locator('.mcRow').first().click()
    await page.getByText('Due at 11.').waitFor()
    await click('Reply')
    await page.getByLabel('Message body').fill('Thank you')
    await click('Send')
    await page.getByText('Accepted by mail server').waitFor()
    assert.equal(submitted, 1)
    page.once('dialog', (dialog) => dialog.accept())
    await click('Disconnect')
    await page.getByText('Connect your mailbox').waitFor()
    assert.deepEqual(errors, [])
    console.log('Signed-in Mail completed a simulated OAuth return, read, reply and disconnect.')
  } finally {
    await page.close()
    await app.close()
  }
}
if (import.meta.main) {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
  try {
    await managedMail(b)
  } finally {
    await b.close()
  }
}
