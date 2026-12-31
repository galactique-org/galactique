import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import { shown } from './shown.ts'
export async function operationsBrowser(page: Page) {
  page.setDefaultTimeout(13000)
  const body = page.locator('main')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const see = (text: string) => shown(body, text).waitFor()
  const nav = () => page.getByRole('link', { name: 'Practice company', exact: true }).click()
  const go = async (name: string, title: string) => {
    await nav()
    await page.locator('button.practiceStep').filter({ hasText: title }).click()
    await page.getByTitle('Switch user').filter({ hasText: name }).waitFor()
  }
  const mobile = async () => {
    await page.setViewportSize({ width: 320, height: 720 })
    await page.evaluate(() => document.fonts.ready)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'phone layout overflows ' + page.url(),
    )
    await page.setViewportSize({ width: 1440, height: 950 })
  }
  const hr = 'Taylor Singh',
    manager = 'Maya Chen',
    candidate = 'Sam Taylor'
  await nav()
  await page.getByRole('link', { name: 'Open practice company' }).click()
  await see('Harbor operations · Alex Morgan')
  await go(manager, 'Approve headcount')
  await button('Approve and post position').click()
  await see('Open')
  await go(candidate, 'Apply for the opening')
  await page.getByLabel('Application statement').fill('Warehouse operations and customer care')
  assert.ok(!(await body.innerText()).includes('95,000'))
  await mobile()
  await button('Apply for position').click()
  await see('Applied')
  await go(manager, 'Screen Sam')
  await button('Advance to screening').click()
  await button('Schedule interview').click()
  await see('Interview')
  await go(hr, 'Offer $90,000')
  await page.getByLabel('Annual salary in USD').fill('89000')
  await button('Issue offer').click()
  await button('Replace previous offer').waitFor()
  await page.getByLabel('Annual salary in USD').fill('90000')
  await button('Replace previous offer').click()
  await see('Superseded offers')
  await go(candidate, 'Accept the latest offer')
  await button('Accept offer 2').click()
  await see('Accepted')
  await go(hr, 'Start the hire')
  await button('Hire and start onboarding').click()
  await page.getByText(/Open onboarding journey/).waitFor()
  await see('Hired')
  await go(manager, 'Review training hours')
  const approve = async () => {
    await page.getByLabel('Decision note').fill('Verified against training register')
    await button('Approve hours').click()
    await see('Approved')
  }
  await approve()
  const workMonth = new Date(Date.now() - 86400000).toISOString().slice(0, 7)
  const batch = async (n: number) => {
    await go(hr, 'Export approved minutes')
    await page.getByLabel('Work month').fill(workMonth)
    const create = button('Create batch · ' + n + ' min')
    await create.waitFor()
    await mobile()
    const [file] = await Promise.all([page.waitForEvent('download'), create.click()])
    assert.ok(file.suggestedFilename().startsWith('worked-minutes-' + workMonth))
    await see('No unexported changes in ' + workMonth + '.')
  }
  await batch(450)
  await go('Jordan Cole', 'Correct the break')
  await button('Correct entry').click()
  await body.locator('.enterpriseLine').getByLabel('Unpaid break in minutes').fill('45')
  await button('Submit correction').click()
  await see('Correction pending')
  await go(manager, 'Review training hours')
  await approve()
  await batch(-15)
  for (const [kind, ref] of [
    ['Invoice', 'INV-1'],
    ['Receipt', 'RC-1'],
    ['Apply', 'ALLOC-1'],
    ['Earn', 'REV-1'],
  ]) {
    await go('Alex Morgan', 'Prepare a customer journal')
    await page.getByLabel('Billing action').selectOption(kind)
    await page.getByLabel('Document reference').fill(ref)
    await page.getByLabel('Evidence or reason').fill('Contract and remittance')
    if (kind === 'Invoice' || kind === 'Receipt') {
      await page.getByLabel('Billing customer').selectOption({ index: 1 })
      await page.getByLabel('Amount in USD').fill('300')
      if (kind === 'Invoice') await page.getByLabel('Service months').fill('3')
    } else if (kind === 'Apply') {
      await page.getByLabel('Posted receipt').selectOption({ index: 1 })
      await page.getByLabel('Allocate to INV-1').fill('300')
    } else await page.getByLabel('Posted invoice').selectOption({ index: 1 })
    await mobile()
    await button('Submit billing journal').click()
    await see(ref + ' · Contract and remittance')
    await go('Zoe Brooks', 'Post a customer journal')
    const entry = body.locator('.enterpriseLine').filter({ hasText: ref + ' · Contract and remittance' })
    await entry.getByLabel('Review ' + ref).fill('Evidence matched')
    await entry.getByRole('button', { name: 'Post journal' }).click()
    await entry.getByText('Posted', { exact: true }).waitFor()
  }
  await go('Zoe Brooks', 'Inspect balances and earnings')
  await body.getByText(/Earned 100.00 · Deferred 200.00/).waitFor()
  await see('Reconciled')
  for (const [change, ref, amount] of [
    ['New', 'SUB-1', '300.00'],
    ['Reduce', 'CUT-1', '60.00'],
    ['Renew', 'TERM-2', '960.00'],
  ]) {
    await go('Alex Morgan', 'Price a seat change')
    await page.getByLabel('Contract change').selectOption(change)
    if (change === 'New') {
      await page.getByLabel('Subscription customer').selectOption({ index: 1 })
      await page.getByLabel('Product or service').fill('Staff seats')
      await page.getByLabel('Monthly price per seat').fill('10')
      await page.getByLabel('Service months').fill('3')
      await page.getByLabel('Seat count').fill('10')
    } else if (change === 'Reduce') await page.getByLabel('Seat count').fill('2')
    const label = change === 'Reduce' ? 'Credit' : 'Invoice'
    await page.getByLabel(label + ' reference').fill(ref)
    await page.getByLabel('Signed agreement reference').fill('AG-' + ref)
    await page.getByLabel('Evidence or reason').fill('Signed terms')
    await see(label + ' · ' + amount + ' USD')
    await mobile()
    await button('Submit subscription journal').click()
    await see(ref + ' · Signed terms')
    await go('Zoe Brooks', 'Post a customer journal')
    const entry = body.locator('.enterpriseLine').filter({ hasText: ref + ' · Signed terms' })
    await entry.getByLabel('Review ' + ref).fill('Checked agreement')
    await entry.getByRole('button', { name: 'Post journal' }).click()
    await entry.getByText('Posted', { exact: true }).waitFor()
  }
  await go('Alex Morgan', 'Price a seat change')
  await see('Renewed on TERM-2')
  await go('Jordan Cole', 'Submit the rail receipt')
  await page.getByLabel('Personal portion in EUR').fill('20')
  await page.getByLabel('Business purpose').fill('Travel to Harbor Supply')
  await page.getByLabel('Receipt file').setInputFiles({
    name: 'rail-example.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Synthetic receipt · EUR 100'),
  })
  await see('Company expense · 88.89 USD · Personal 22.22 USD')
  await mobile()
  await button('Submit claim').click()
  await see('Submitted')
  await go(manager, 'Check the expense split')
  await page.getByLabel('Review note').fill('Matches statement')
  await button('Approve claim').click()
  await see('Approved')
  await go('Alex Morgan', 'Prepare the card journal')
  await button('Prepare expense journal').click()
  await see('Pending posting')
  await go('Zoe Brooks', 'Post the rail charge')
  const charge = body.locator('.enterpriseLine').filter({ hasText: 'Card RAIL-01' })
  await charge.getByLabel(/Review EXP/).fill('Confirmed the business portion')
  await charge.getByRole('button', { name: 'Post journal' }).click()
  await charge.getByText('Posted', { exact: true }).waitFor()
  await go('Jordan Cole', 'Submit the rail receipt')
  await see('Posted')
  await page.getByRole('link', { name: 'Agent', exact: true }).click()
  await page.getByText('More local commands', { exact: true }).click()
  await button('Show my expenses').click()
  assert.equal(await page.getByLabel('Message agent').inputValue(), 'Show my expenses')
  await button('Send message').click()
  await body.getByText(/1 of your claims/).waitFor()
  console.log(
    'Hiring through onboarding, time corrections, billing, renewals, expenses and mobile layouts passed.',
  )
}
