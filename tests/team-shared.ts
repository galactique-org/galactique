import assert from 'node:assert/strict'
import type { Browser, Page } from 'playwright'
import { fixture } from './managed-browser.ts'

export async function sharedTeam(browser: Browser) {
  const app = await fixture()
  const owner = await browser.newPage(),
    editor = await browser.newPage()
  let online = true
  const errors: string[] = []
  const button = (p: Page, name: string) => p.locator('main').getByRole('button', { name, exact: true })
  const field = (p: Page, name: string) => p.locator('main').getByLabel(name, { exact: true })
  const text = (p: Page, name: string) => p.locator('main').getByText(name, { exact: true }).first()
  const refresh = (p: Page) => p.getByTitle('Refresh team space').click()
  async function start(p: Page, name: string) {
    p.setDefaultTimeout(13000)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.route('**/*', async (route) => {
      if (p === editor && !online) return route.abort('internetdisconnected')
      const req = route.request()
      await route.fulfill(
        await app.send({
          url: req.url(),
          headers: await req.allHeaders(),
          method: req.method(),
          body: req.postData(),
        }),
      )
    })
    await p.goto('https://workspace.example.org/#team')
    await p.getByLabel('Workspace key').fill('test-' + name)
    await p.getByRole('button', { name: 'Sign in', exact: true }).click()
    await p.getByRole('link', { name: 'Team space', exact: true }).click()
  }
  try {
    await start(owner, 'operator')
    await field(owner, 'Record code').fill('SHIP')
    await field(owner, 'Channel name').fill('Shipping')
    await button(owner, 'Create').click()
    await button(owner, 'People').click()
    await field(owner, 'Account').fill('fulfiller')
    await owner.getByRole('combobox', { name: 'Role', exact: true }).selectOption('Delegate')
    await button(owner, 'Grant or update').click()
    await button(owner, 'Remove access').waitFor()
    await button(owner, 'Pages').click()
    await button(owner, 'New page').click()
    await field(owner, 'Subject').fill('Handoff')
    await field(owner, 'Body').fill('Original')
    await button(owner, 'Create page').click()
    await text(owner, 'Original').waitFor()
    await start(editor, 'fulfiller')
    await button(editor, 'Pages').click()
    await button(editor, 'Edit page').click()
    const draft = editor.getByLabel(/Your draft/)
    await draft.fill('Offline edit')
    online = false
    await refresh(editor)
    await editor.locator('main').getByRole('alert').waitFor()
    await button(owner, 'Edit page').click()
    await owner.getByLabel(/Your draft/).fill('First published change')
    await button(owner, 'Publish revision').click()
    await text(owner, 'First published change').waitFor()
    online = true
    await refresh(editor)
    await text(editor, 'Another revision was published.').waitFor()
    assert.equal(await draft.innerText(), 'Offline edit')
    assert(await button(editor, 'Publish revision').isDisabled())
    await button(editor, 'Keep my draft against revision 2').click()
    await draft.fill('Merged by second editor')
    await button(editor, 'Publish revision').click()
    await text(editor, 'Merged by second editor').waitFor()
    await text(owner, 'Merged by second editor').waitFor()
    await field(editor, 'Team reply').fill('Reviewed')
    await button(editor, 'Reply').click()
    await text(editor, 'Reviewed').waitFor()
    await refresh(owner)
    await text(owner, 'Reviewed').waitFor()
    await button(editor, 'Sheets').click()
    await field(editor, 'A1').fill('9')
    await button(owner, 'Sheets').click()
    await field(owner, 'A1').fill('4')
    await button(owner, 'Save sheet').click()
    await text(owner, 'Revision 1').waitFor()
    await refresh(editor)
    await editor.getByText(/Another editor saved revision 1/).waitFor()
    assert.equal(await field(editor, 'A1').inputValue(), '9')
    assert.ok(await button(editor, 'Save sheet').isDisabled())
    await button(editor, 'Discard edits').click()
    assert.equal(await field(editor, 'A1').inputValue(), '4')
    await button(editor, 'Pages').click()
    await button(owner, 'People').click()
    await button(owner, 'Remove access').click()
    await button(owner, 'Remove access').waitFor({ state: 'detached' })
    await refresh(editor)
    await text(editor, 'Workspace unavailable').waitFor()
    assert.doesNotMatch(await editor.locator('main').innerText(), /Merged by second editor|Reviewed/)
    assert.equal(await button(editor, 'Export').count(), 0)
    assert.deepEqual(errors, [])
    console.log(
      'Two managed sessions synced a page, kept an offline draft, merged revisions and revoked access.',
    )
  } finally {
    await editor.close()
    await owner.close()
    await app.close()
  }
}
