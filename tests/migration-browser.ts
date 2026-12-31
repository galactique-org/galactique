import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import { incidentExample } from '../shared/incident-example.ts'
import { shown } from './shown.ts'

export async function migrationBrowser(page: Page) {
  page.setDefaultTimeout(10000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const see = (text: string) => shown(page, text).waitFor()
  const file = (label: string, text: string) =>
    page.getByLabel(label, { exact: true }).setInputFiles({
      name: 'fixture.json',
      mimeType: 'application/json',
      buffer: Buffer.from(text),
    })
  async function download(name: string) {
    const pending = page.waitForEvent('download')
    await button(name).click()
    return readFile(await (await pending).path(), 'utf8')
  }
  async function checkLayout(width: number) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() =>
      [
        document.documentElement,
        document.querySelector('main')!,
        document.querySelector('.migration')!,
      ].map((el) => el.scrollWidth - el.clientWidth),
    )
    assert.ok(
      overflow.every((n) => n <= 1),
      'Overflow at ' + width + ' · ' + overflow,
    )
  }
  await page.getByRole('link', { name: 'Agent', exact: true }).click()
  await button('Assess an incident migration').click()
  await page.getByRole('link', { name: 'Open migration assessment' }).click()
  await button('Review example').waitFor()
  await checkLayout(1440)
  // Count requests to prove that the snapshot and its choices stay on the device.
  const requests: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith('http')) requests.push(r.url())
  })
  await page.evaluate(() => {
    const original = window.portable!
    window.portable = (path, method, body, who) => {
      if (method !== 'GET' || JSON.stringify(body ?? {}).includes('synthetic-west'))
        throw Error('Unexpected review write')
      return original(path, method, body, who)
    }
  })
  const sample = await download('Download example')
  assert.deepEqual(JSON.parse(sample), incidentExample())
  await button('Review example').click()
  await button('Findings · 8').waitFor()
  await checkLayout(320)
  await button('Map choices').click()
  await checkLayout(390)
  await page.getByLabel('Map category printer').selectOption('Hardware')
  await page.getByLabel('Map category network').selectOption('Network')
  await see('0 unmapped codes · 5 findings')
  const mappings = await download('Download mappings')
  assert.equal(JSON.parse(mappings).choices.category.printer, 'Hardware')
  await button('Reset choices').click()
  await button('Findings · 8').waitFor()
  await file('Load mappings file', mappings.replace('synthetic-west', 'another-source'))
  await page.getByRole('alert').waitFor()
  await file('Load mappings file', mappings)
  await button('Findings · 5').click()
  await page.getByLabel('Finding type').selectOption('parent')
  await see('case-103')
  await button('Service clocks · 3').click()
  await see('Difference')
  await checkLayout(768)
  const result = await download('Download report')
  assert.equal(JSON.parse(result).findings.length, 5)
  assert.doesNotMatch(result, /Restore shared printing|staff-3/)
  await button('Start over').click()
  await file('Choose snapshot file', 'invalid data')
  await page.getByRole('alert').waitFor()
  const corrected = incidentExample()
  corrected.manifest.choices.category = JSON.parse(mappings).choices.category
  corrected.pages[0].result[1].clock!.remainingMinutes = 120
  const third = corrected.pages[1].result[0]
  third.record.caller_id = 'staff-1'
  third.record.parent_incident = 'case-101'
  third.journal!.internal = 2
  third.attachments!.verified = 1
  await file('Choose snapshot file', JSON.stringify(corrected))
  await see('Snapshot checks passed')
  assert.equal(JSON.parse(await download('Download report')).cutoverApproved, false)
  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
  console.log(
    'Incident review checks local files, mapping reuse, service clocks, redaction and corrected input.',
  )
}
