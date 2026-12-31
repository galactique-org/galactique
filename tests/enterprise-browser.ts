import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import { shown } from './shown.ts'

export async function enterpriseBrowser(page: Page) {
  page.setDefaultTimeout(10000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const label = (name: string) => page.getByLabel(name, { exact: true })
  const see = (text: string) => shown(page, text).waitFor()
  const route = (hash: string) =>
    page.evaluate((h) => {
      location.hash = h
    }, hash)
  async function fit(width: number) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() =>
      [
        document.documentElement,
        document.querySelector('main')!,
        document.querySelector('.enterprise')!,
      ].map((e) => e.scrollWidth - e.clientWidth),
    )
    assert.ok(
      overflow.every((n) => n <= 1),
      page.url() + ' · ' + width + ' · ' + overflow,
    )
  }
  await route('studio/staging')
  await button('Stage synthetic example').click()
  await see('Verified')
  await see('Check the print queue after maintenance.')
  await button('Use for comparison').click()
  await see('Current comparison')
  await page.reload()
  await see('Current comparison')
  await fit(390)
  await button('Start writer rehearsal').click()
  await see('Copies match')
  await label('New incident title').fill('Restore the label printer')
  await button('Record change').click()
  await see('Delivery pending')
  assert.ok(await button('Switch writer to Target').isDisabled())
  await page.reload()
  await button('Deliver to Target through 1').click()
  await button('Switch writer to Target').click()
  await see('Target · epoch 2')
  await label('New incident title').fill('Recovered after maintenance')
  await button('Record change').click()
  await button('Deliver to Source through 2').click()
  await button('Switch writer to Source').click()
  await see('Source · epoch 3')
  await fit(320)
  const [report] = await Promise.all([page.waitForEvent('download'), button('Export rehearsal').click()])
  const stream = await report.createReadStream()
  let json = ''
  for await (const chunk of stream) json += chunk.toString()
  const data = JSON.parse(json)
  assert.equal(data.logs.length, 2)
  assert.equal(data.matched, true)
  assert.equal(data.rows[0].title, 'Recovered after maintenance')
  assert.equal(data.cutoverApproved, false)
  await button('Clear comparison').click()
  await button('Use for comparison').waitFor()
  await route('studio/hours')
  await button('Publish weekday hours').waitFor()
  await fit(320)
  await button('Publish weekday hours').click()
  await button('Restore 24-hour service').click()
  await page.getByText('24 hours, every day', { exact: true }).waitFor()
  await route('staffing/positions')
  await label('Position code').fill('SAL101')
  await label('Job title').fill('Account executive')
  await page.getByRole('combobox', { name: 'Department', exact: true }).selectOption('Sales')
  await page.getByRole('combobox', { name: 'Reports to', exact: true }).selectOption('Maya Chen')
  await fit(390)
  await button('Open position').click()
  await page.getByRole('combobox', { name: 'Worker account', exact: true }).selectOption('Sam Taylor')
  await button('Register worker').click()
  await see('Workers · 1')
  await route('staffing/allowances')
  await page.getByRole('combobox', { name: 'Worker', exact: true }).selectOption({ label: 'Sam Taylor' })
  await label('Working days').fill('15')
  await button('Assign allowance').click()
  await page.getByText(/15 of 15 available/).waitFor()
  await fit(320)
  await page.evaluate(() => localStorage.setItem('galactique-persona', 'Sam Taylor'))
  await route('staffing')
  await page.reload()
  await button('Request leave').waitFor()
  await fit(390)
  await page.evaluate(() => localStorage.setItem('galactique-persona', 'Alex Morgan'))
  await page.reload()
  await page.getByText('Set up your assignment', { exact: true }).waitFor()
  const lead = await page.evaluate(() =>
    window.portable!(
      'records/lead',
      'POST',
      {
        title: 'Renewal practice',
        fields: { Company: 'Example Units', Contact: 'Tester', Email: 'synthetic@example.org' },
      },
      'Alex Morgan',
    ),
  )
  await route('revenue')
  await page.getByPlaceholder('Search leads…').fill(lead.id)
  await button('Mark contacted').click()
  await button('Qualify').click()
  await label('Deal amount').fill('7500.25')
  await label('Expected close').fill('2030-01-02')
  await fit(320)
  await button('Convert and close lead').click()
  await see('Recent conversions')
  await route('revenue/contacts')
  await see('synthetic@example.org')
  await route('revenue/forecast')
  await label('Forecast month').fill('2030-01')
  await see('1,875.06')
  await label('Snapshot name').fill('January review')
  await button('Save snapshot').click()
  await page.getByText(/Weighted change/).waitFor()
  await fit(390)
  await fit(1440)
  await route('ledger')
  await label('Book code').fill('TEST')
  await label('Book name').fill('Test division')
  await page.getByRole('combobox', { name: 'Controller', exact: true }).selectOption('Zoe Brooks')
  await button('Create book').click()
  await label('Source reference').fill('TEST-001')
  await label('Business reason').fill('Office supplies')
  await label('Amount 1').fill('235.30')
  await label('Amount 2').fill('235.30')
  await fit(320)
  await button('Submit journal').click()
  await see('1 pending')
  await page.evaluate(() => localStorage.setItem('galactique-persona', 'Zoe Brooks'))
  await page.reload()
  await label('Review TEST-001').fill('Receipt checked')
  await button('Post journal').click()
  await see('Posted')
  await fit(320)
  await fit(1440)
  // Do not make a follow-up query, switch routes, or wait before reloading.
  // A subsequent transaction can incidentally flush the previous write.
  await page.evaluate(() =>
    window.portable!(
      'staffing',
      'POST',
      {
        action: 'position',
        code: 'RELOAD',
        title: 'Durability check',
        manager: 'Maya Chen',
        team: 'Operations',
      },
      'Taylor Singh',
    ),
  )
  await page.reload()
  const restored = await page.evaluate(() =>
    window.portable!('staffing', 'GET', undefined, 'Taylor Singh'),
  )
  assert.ok(
    restored.positions.some((p: { code: string }) => p.code === 'RELOAD'),
    'An acknowledged commit must survive immediate reload',
  )
  assert.deepEqual(errors, [])
  console.log(
    'History replay • service policy • staffing and leave • sales conversion and forecast passed',
  )
}
