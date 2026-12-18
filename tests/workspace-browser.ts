import type { Page } from 'playwright'
import assert from 'node:assert/strict'

export async function workspaceBrowser(page: Page) {
  page.setDefaultTimeout(9000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page
    .getByRole('link', { name: /My work/ })
    .first()
    .waitFor()
  const { id, visit } = await page.evaluate(async () => {
    const request = (path: string, body: object) => window.portable!(path, 'POST', body, 'Alex Morgan')
    const a = await request('records/task', {
      title: 'Synthetic handoff',
      group: 'Service Desk',
      owner: 'Alex Morgan',
    })
    const r = await request('records/visit', {
      title: 'Scheduled review',
      fields: { Start: '2035-03-01T18:30', End: '2035-03-01T19:30' },
    })
    location.hash = 'record/' + a.id
    return { id: a.id, visit: r.id }
  })
  await click('Protected')
  const d = page.getByRole('dialog')
  const note = d.getByRole('textbox', { name: 'Note', exact: true })
  await note.fill('Synthetic note')
  await d
    .locator('input[type=file]')
    .setInputFiles({ name: 'example.txt', mimeType: 'text/plain', buffer: Buffer.from('test') })
  await d.getByText('Download example.txt').waitFor()
  await click('Encrypt with new keys')
  const recovery = await d.getByLabel('Recovery key').inputValue()
  await d.getByLabel('I saved the new keys').check()
  await click('Save encrypted revision')
  await d.getByLabel('Unlock or recovery key').fill(recovery)
  await click('Unlock')
  assert.equal(await note.inputValue(), 'Synthetic note')
  await d.getByText('Download example.txt').waitFor()
  // Reproduce a slow refresh. A previous revision must never accept a freshly generated key.
  await page.evaluate(() => {
    const dispatch = window.portable!
    window.portable = async (path, method, body, user) => {
      if (path.startsWith('protected/') && method === 'GET')
        await new Promise((resolve) => setTimeout(resolve, 500))
      return dispatch(path, method, body, user)
    }
  })
  await click('Rotate keys and encrypt')
  const key = await d.getByLabel('Unlock key', { exact: true }).inputValue()
  await d.getByLabel('I saved the new keys').check()
  await click('Save encrypted revision')
  await d.getByLabel('Unlock or recovery key').fill(key)
  await click('Unlock')
  assert.equal(await note.inputValue(), 'Synthetic note')
  await page.evaluate(() => {
    location.hash = 'learn'
  })
  await page.getByText('Sync external articles · revision 0').click()
  await page.getByLabel('Source', { exact: true }).fill('Operations handbook')
  await page.getByLabel('Articles as JSON').fill(
    JSON.stringify([
      {
        id: 'a',
        title: 'Replacement policy',
        body: 'Test review rule',
        audience: 'Service Desk',
        link: 'https://example.org/operations',
      },
    ]),
  )
  await click('Review replacement')
  await click('Replace collection with 1 articles')
  await page.getByText('Replacement policy · Operations handbook').click()
  await page.getByText('Test review rule', { exact: true }).waitFor()
  await page.evaluate(() => {
    location.hash = 'agent'
  })
  const prompt = page.getByLabel('Message agent')
  await prompt.fill('Delegate ' + id)
  await click('Send message')
  await click('Review assignment · ' + id)
  await click('Request approval for this transfer')
  await page.getByText('Review transfer in Workflow library').waitFor()
  await prompt.fill('Add ' + visit + ' to my calendar')
  await click('Send message')
  await click('Review event · ' + visit)
  await page.getByText('Review calendar export').click()
  const pending = page.waitForEvent('download')
  await click('Download calendar file')
  const event = await pending
  assert.equal(event.suggestedFilename(), visit + '.ics')
  assert.deepEqual(errors, [])
  console.log(
    'Protected file recovery and rotation, reviewed articles, Agent transfer and calendar export passed.',
  )
}
