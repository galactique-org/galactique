import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import Zip from 'jszip'

export async function teamScenarios(page) {
  const main = page.locator('main')
  const btn = (name) => main.getByRole('button', { name, exact: typeof name === 'string' })
  const click = (name) => btn(name).click()
  const label = (name) => main.getByLabel(name, { exact: true })
  const see = (text) => main.getByText(text, { exact: true }).first().waitFor()
  async function file(button) {
    const [dl] = await Promise.all([page.waitForEvent('download'), click(button)])
    assert.equal(await dl.failure(), null)
    return readFile(await dl.path())
  }
  async function layout() {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.evaluate(() => document.fonts.ready)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Mobile overflow',
    )
    await page.setViewportSize({ width: 1400, height: 960 })
  }
  await page.locator('aside a[href="#specialists"]').click()
  await click('Monthly costs')
  await label('Hosting USD').fill('7.50')
  await label('Storage USD').fill('0.03')
  await see('Estimated cost · $7.530000')
  const receipt = JSON.parse((await file('Download estimate')).toString())
  assert.equal(receipt.estimatedUSD, '7.530000')
  assert.equal(receipt.missing, 0)
  await page.getByRole('link', { name: 'Team space', exact: true }).click()
  await see('Dock 4 pickup hours')
  await layout()
  await click('New message')
  await label('Subject').fill('Delayed arrival')
  await label('Body').fill('Private packing details')
  await click('Post')
  await see('Private packing details')
  const post = main.locator('.tsPost').filter({ hasText: 'Delayed arrival' })
  await post.getByLabel('Team reply').fill('Dispatch confirmed')
  await post.getByRole('button', { name: 'Reply', exact: true }).click()
  await see('Dispatch confirmed')
  await see('1 reply')
  await post.getByRole('button', { name: 'Create task', exact: true }).click()
  await post.getByLabel(/Task title/).fill('Confirm arrival')
  await post.getByRole('button', { name: 'Create task', exact: true }).click()
  await post.getByRole('button', { name: /TASK/ }).waitFor()
  await click('Board')
  await click('Start sprint')
  await label('Sprint name').fill('Dock week')
  await click('Begin sprint')
  await click('Discussion')
  await see('0 of 0 complete')
  await click('Board')
  await click('Add to sprint')
  await click('Start work')
  await click('Complete task')
  await click('Write decision')
  await label('Page title').fill('Delivery policy')
  await click('Draft from task')
  await main.locator('textarea').filter({ visible: true }).first().waitFor()
  await page.waitForFunction(() =>
    document.querySelector('main textarea')?.value.includes('Confirm arrival'),
  )
  await click('Publish decision')
  await see('Delivery policy')
  await click('Edit page')
  await main.getByLabel(/Your draft/).fill('Confirm by noon')
  await click('Publish revision')
  await see('Confirm by noon')
  const docx = await file('Export Word')
  const doc = await Zip.loadAsync(docx)
  assert.match(await doc.file('word/document.xml').async('text'), /Confirm by noon/)
  await label('Revision').selectOption('1')
  await click('Restore as new revision')
  await main.getByText('Revision 3 · current', { exact: true }).waitFor({ state: 'attached' })
  await layout()
  await click('New page')
  await main.getByLabel(/^Load Word paragraphs/).setInputFiles({
    name: 'Handoff.docx',
    mimeType: 'application/octet-stream',
    buffer: docx,
  })
  await page.waitForFunction(() =>
    document.querySelector('main textarea[name=text]')?.value.includes('Confirm by noon'),
  )
  assert.equal(await label('Subject').inputValue(), 'Handoff')
  await click('Create page')
  await see('Handoff')
  await click('Board')
  await click('Close sprint')
  await see('Dock week · 1 of 1 complete · 0 carried forward')
  await click('Budget')
  await label('Item 1').fill('Shipping')
  await label('A1').fill('8')
  await label('B1').fill('12.25')
  await click('Save budget')
  await see('Revision 1')
  await layout()
  const csv = await file('CSV values')
  assert.match(csv.toString(), /Shipping.*,8.00,12.25,98.00/)
  const xlsx = await file('Excel workbook')
  const workbook = await Zip.loadAsync(xlsx)
  assert.match(await workbook.file('xl/worksheets/sheet1.xml').async('text'), /ROUND\(A1\*B1,2\)/)
  const budget = await file('Budget JSON')
  const extra = await Zip.loadAsync(xlsx)
  extra.file('xl/worksheets/sheet2.xml', '<worksheet/>')
  await label('Load Excel workbook').setInputFiles({
    name: 'Extra.xlsx',
    mimeType: 'application/octet-stream',
    buffer: await extra.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }),
  })
  await page.getByText(/Choose one visible worksheet/).waitFor()
  assert.equal(await label('C1').inputValue(), '=A1*B1')
  assert.equal(await main.getByText('Discard edits', { exact: true }).count(), 0)
  await label('Load Excel workbook').setInputFiles({
    name: 'Budget.xlsx',
    mimeType: 'application/octet-stream',
    buffer: xlsx,
  })
  await main.getByText('Discard edits', { exact: true }).waitFor()
  assert.equal(await label('C1').inputValue(), '=A1*B1')
  assert.equal(await label('Item 1').inputValue(), 'Shipping')
  await label('B1').fill('13')
  await see('$104.00')
  await click('Discard edits')
  await label('Load JSON or CSV').setInputFiles({
    name: 'budget.csv',
    mimeType: 'text/csv',
    buffer: csv,
  })
  await main.getByText('Discard edits', { exact: true }).waitFor()
  assert.equal(await label('C1').inputValue(), '98.00')
  await click('Discard edits')
  await label('Load JSON or CSV').setInputFiles({
    name: 'budget.json',
    mimeType: 'application/json',
    buffer: budget,
  })
  await main.getByText('Discard edits', { exact: true }).waitFor()
  assert.equal(await label('C1').inputValue(), '=A1*B1')
  await click('Discard edits')
  await click('Reports')
  await click('Sign off result')
  await main.getByText(/Reviewed by admin/).waitFor()
  await layout()
  const slides = await Zip.loadAsync(await file('Export PowerPoint'))
  assert.ok(slides.file('ppt/charts/chart1.xml'))
  const zip = await Zip.loadAsync(await file('Export'))
  assert.ok(zip.file('workspace.json') && zip.file('budget.json'))
  assert.ok(Object.keys(zip.files).some((n) => n.endsWith('.bin')))
  await click('Board')
  await main.getByText('Import backlog', { exact: true }).click()
  const sample = await file('Download sample CSV')
  const preview = () =>
    label('Review backlog CSV').setInputFiles({
      name: 'backlog.csv',
      mimeType: 'text/csv',
      buffer: sample,
    })
  await preview()
  await see('2 new · 0 matched · 0 conflicts')
  await layout()
  await click('Import reviewed tasks')
  await see('Waiting for · DOCK-1')
  const map = JSON.parse((await file('Download issue map')).toString())
  assert.equal(map.issues[1].prerequisites[0].task, map.issues[0].task)
  await preview()
  await see('0 new · 2 matched · 0 conflicts')
  assert.ok(await btn('Import reviewed tasks').isDisabled())
  await click('Discard preview')
  await click('Open linked page')
  await see('Confirm local pickup before noon.')
  await main.getByRole('link', { name: 'Mail & calendar' }).click()
  await see('Dock 4 pickup hours')
  await click('Confirm receipt')
  await see('Receipt confirmed')
  const mail = await file('Email text copy')
  assert.match(mail.toString(), /Content-Type: text\/plain/)
  await click('Compose')
  await main
    .getByLabel(/^Load plain text email/)
    .setInputFiles({ name: 'mail.eml', mimeType: 'message/rfc822', buffer: mail })
  await page.waitForFunction(
    () => document.querySelector('main input[name=title]')?.value === 'Dock 4 pickup hours',
  )
  assert.match(await label('Body').inputValue(), /Collect kits/)
  await label('Subject').fill('Inbound pickup hours')
  await click('Deliver internally')
  await see('Inbound pickup hours')
  await main.getByLabel('Folder for Inbound pickup hours').selectOption('Archive')
  await click(/^Archive · 1/)
  await see('Inbound pickup hours')
  await click('Calendar')
  await click(/^Accepted/)
  await btn(/^Accepted · 1$/).waitFor()
  const ics = (await file('Calendar file')).toString()
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 4)
  await layout()
  // Finish the role guide in the same tab so the private discussion still exists.
  await main.getByRole('link', { name: 'Channels', exact: true }).click()
  await see('Delayed arrival')
  const admin = page.getByRole('region', { name: 'Public demo' })
  await admin.getByRole('button', { name: 'Impersonate user' }).click()
  await page.locator('.pickerRows').getByText('demo.sam', { exact: true }).click()
  const banner = page.getByRole('region', { name: 'Impersonation' })
  await banner.getByText('demo.sam', { exact: true }).waitFor()
  const openView = (view) =>
    page.evaluate((v) => {
      location.hash = 'team?kind=channels&code=DOCK&view=' + v
    }, view)
  await openView('board')
  await see('Dock 4 pickup hours')
  await see('Guest')
  const current = (name) => main.getByRole('button', { name, pressed: true, exact: true }).waitFor()
  await current('Discussion')
  assert.doesNotMatch(
    await main.innerText(),
    /Delayed arrival|Private packing details|Dispatch confirmed/,
  )
  for (const name of ['Board', 'Budget', 'Reports']) assert.equal(await btn(name).count(), 0)
  await banner.getByRole('button', { name: 'Return to admin' }).click()
  await admin.waitFor()
  for (const [view, title] of [
    ['sheet', 'Budget'],
    ['reports', 'Reports'],
    ['board', 'Board'],
    ['pages', 'Pages'],
    ['unknown', 'Discussion'],
  ]) {
    await openView(view)
    await current(title)
  }
  await page.evaluate(() => {
    location.hash = 'team?kind=mail&view=calendar'
  })
  await current('Calendar')
  console.log(
    'Team discussion, sprint, decision history, budget, calendar, ZIP, PowerPoint and guest view passed.',
  )
}
