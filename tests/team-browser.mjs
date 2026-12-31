import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import Zip from 'jszip'
import { shown } from './shown.ts'

export async function teamScenarios(page) {
  const main = page.locator('main')
  const btn = (name) => main.getByRole('button', { name, exact: typeof name === 'string' })
  const click = (name) => btn(name).click()
  const label = (name) => main.getByLabel(name, { exact: true })
  const see = (text) => shown(main, text).waitFor()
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
  await label('Body').fill('Extra pickup window')
  await label('Body').press('Enter')
  await see('Extra pickup window')
  const quick = main.locator('.tsMessage').filter({ hasText: 'Extra pickup window' })
  await quick.getByTitle('Add reaction').click()
  await quick.getByRole('button', { name: 'React 👍' }).click()
  await quick.getByRole('button', { name: 'React 👍', pressed: true }).waitFor()
  await click('New message')
  await label('Subject').fill('Delayed arrival')
  await label('Body').fill('Private packing details')
  await click('Post')
  await see('Private packing details')
  const post = main.locator('.tsMessage').filter({ hasText: 'Delayed arrival' })
  await post.getByText('Reply in thread').click()
  await label('Team reply').fill('Dispatch confirmed')
  await click('Reply')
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
  await page.keyboard.press('ControlOrMeta+a')
  await click('Bold')
  await label('Paragraph style').selectOption('2')
  await click('Publish revision')
  await main.locator('.ProseMirror h2 strong').filter({ hasText: 'Confirm by noon' }).waitFor()
  await see('Confirm by noon')
  const docx = await file('Export Word')
  const doc = await Zip.loadAsync(docx)
  assert.match(await doc.file('word/document.xml').async('text'), /Confirm by noon/)
  assert.match(await doc.file('word/document.xml').async('text'), /<w:b\/><w:sz w:val="28"\/>/)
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
    document.querySelector('main [aria-label=Body]')?.textContent.includes('Confirm by noon'),
  )
  assert.equal(await label('Subject').inputValue(), 'Handoff')
  await click('Create page')
  await see('Handoff')
  await click('Board')
  await click('Close sprint')
  await see('Dock week · 1 of 1 complete · 0 carried forward')
  const paste = async (ref, text) => {
    await label(ref).focus()
    await label(ref).evaluate((el, text) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', text)
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
    }, text)
  }
  await click('Sheets')
  await paste('A1', 'Item\tRate\tCount\tTotal\nPens\t2\t4\t=B2*C2\nBags\t5\t6\t\n')
  await label('D2').click()
  await page.keyboard.press('Shift+ArrowDown')
  await click('Fill down')
  assert.equal(await label('D3').inputValue(), '=B3*C3')
  await label('D4').fill('=SUM(D2:D3)')
  await label('D4').press('Enter')
  await main.locator('td:has([aria-label=D4]) span').filter({ hasText: '38' }).waitFor()
  await label('D5').fill('=D5')
  await main.getByText(/Circular reference/).waitFor()
  assert.ok(await btn('Save sheet').isDisabled())
  await main.getByTitle('Undo', { exact: true }).click()
  await click('Save sheet')
  await see('Revision 1')
  await layout()
  assert.match((await file('CSV values')).toString(), /"Bags",5,6,30/)
  await click('Budget')
  await paste('Item 1', 'Travel\t2\t12.50\nShipping\t8\t12.25')
  await see('$123.00')
  assert.equal(await label('C2').inputValue(), '=A2*B2')
  await click('Sheets')
  assert.equal(await label('D4').inputValue(), '=SUM(D2:D3)')
  await click('Budget')
  await see('$123.00')
  await click('Discard edits')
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
  await label('Subject').fill('Pickup draft')
  await main.getByTitle('Minimize draft').click()
  await click('Resume draft')
  assert.equal(await label('Subject').inputValue(), 'Pickup draft')
  await label('Subject').fill('')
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
  await main.locator('.tmRow').filter({ hasText: 'Inbound pickup hours' }).waitFor({ state: 'detached' })
  await click(/^Archive · 1/)
  await see('Inbound pickup hours')
  await click('Calendar')
  await click(/^Accepted/)
  await btn(/^Accepted · 1$/).waitFor()
  const ics = (await file('Calendar file')).toString()
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 4)
  await click('Week')
  assert.equal(await main.locator('.tcWeek tbody tr').count(), 24)
  assert.ok(
    await main
      .locator('.tcWeek thead .tcEvent')
      .first()
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  )
  await main.locator('.tcWeek [data-hour="10"] .tcSlot').first().click()
  assert.equal(await label('Start · UTC').inputValue(), '10:00')
  await main.getByLabel('Cancel meeting draft').click()
  await click('Today')
  await click('Agenda')
  await main.locator('.tcAgenda').getByText('Weekly dispatch huddle').first().waitFor()
  await click('Month')
  const today = await main.locator('[aria-current=date]').getAttribute('aria-label')
  const plus = (n) => new Date(Date.parse(today) + 86400000 * n).toISOString().slice(0, 10)
  await click('Next month')
  await click('Today')
  await click('New meeting')
  await label('Meeting name').fill('Dispatch orientation')
  await label('First date').fill(plus(1))
  await label('Repeat').selectOption('weekly')
  await label('Weekly occurrences').fill('3')
  await click('Schedule')
  await main.locator('.tcSide').getByText('Dispatch orientation').waitFor()
  if (!(await main.locator('.tcSide details[open]').count()))
    await main.getByText('Move or cancel this date').click()
  await label('New date').fill(plus(3))
  await click('Move to this date')
  await main.locator('[aria-label="' + plus(3) + '"][aria-pressed=true]').waitFor()
  await click('Edit series')
  await label('Start · UTC').fill('09:15')
  await click('Save meeting')
  await main
    .locator('.tcSide')
    .getByText(/09:15–09:30 UTC/)
    .waitFor()
  const moved = (await file('Calendar file')).toString()
  assert.ok(moved.includes('DTSTART:' + plus(3).replaceAll('-', '') + 'T091500Z'))
  assert.ok(moved.includes('DTEND:' + plus(3).replaceAll('-', '') + 'T093000Z'))
  if (!(await main.locator('.tcSide details[open]').count()))
    await main.getByText('Move or cancel this date').click()
  await click('Cancel occurrence')
  await click('Confirm cancellation')
  await see('Restore date')
  await click('Restore date')
  await main.locator('.tcSide').getByText('Dispatch orientation').waitFor()
  await page.setViewportSize({ width: 375, height: 812 })
  await click('Inbox')
  await main.locator('.tmRow').first().click()
  await main.getByTitle('Back to messages').click()
  await main.locator('.tmRow').first().waitFor()
  await click('Calendar')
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
  for (const name of ['Board', 'Sheets', 'Budget', 'Reports']) assert.equal(await btn(name).count(), 0)
  await banner.getByRole('button', { name: 'Return to admin' }).click()
  await admin.waitFor()
  for (const [view, title] of [
    ['sheet', 'Budget'],
    ['grid', 'Sheets'],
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
  await page.keyboard.press('ControlOrMeta+k')
  const finder = page.getByRole('dialog').getByRole('searchbox')
  await finder.fill('Sheets')
  await finder.press('Enter')
  await current('Sheets')
  assert.equal(await label('D4').inputValue(), '=SUM(D2:D3)')
  console.log(
    'Team discussion, sprint, decision history, budget, calendar, ZIP, PowerPoint and guest view passed.',
  )
}
