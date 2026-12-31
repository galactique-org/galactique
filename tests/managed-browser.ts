import { randomBytes } from 'node:crypto'
import { restricted } from './restricted.ts'
// Exercise built assets, CSP, cookies, login, scoped tools and writes without
// opening a port. Every response goes through the customer HTTP handler.
import { Readable } from 'node:stream'
import type { Page } from 'playwright'
import { connection } from '../server/storage.ts'
import { customer } from '../server/customer.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { digest } from '../server/access.ts'
import { openAI } from '../server/openai.ts'
import { shown } from './shown.ts'

const origin = 'https://workspace.example.org'
type Input = { method: string; url: string; headers: Record<string, string>; body?: string | null }
type Output = { status: number; headers: Record<string, string>; body: Buffer }
export async function fixture(hosting = false, mail?: import('../server/mail.ts').MailService) {
  const base = hosting ? 'https://beta.galactique.org' : origin
  const config = {
    tenant: hosting ? 'beta' : 'north',
    origin: base,
    issuer: base,
    audience: 'workspace',
  }
  const db = await connection('memory://')
  await migrateManaged(db, config)
  const roster = [
    { account: 'requester', role: 'employee', group: 'Operations' },
    { account: 'fulfiller', role: 'agent', group: 'Service Desk', models: ['incident', 'task'] },
    { account: hosting ? 'admin' : 'operator', role: 'admin', group: 'Operations' },
  ].map((row) => ({ ...row, subject: row.account, digest: digest('test-' + row.account) }))
  await provision(db, config, roster)
  const brain = openAI('fixture-credential', 'simulated-provider', async (_url, req) => {
    const input = JSON.parse(String(req?.body)).input
    if (input.length === 1)
      return Response.json({
        status: 'completed',
        output: [
          {
            type: 'function_call',
            name: 'lookup',
            call_id: 'incident-lookup',
            arguments: JSON.stringify({ operation: 'model', args: JSON.stringify({ id: 'incident' }) }),
          },
        ],
      })
    if (JSON.parse(input.at(-1).output).key !== 'incident') throw Error('Incident lookup failed')
    const plan = {
      answer: 'Confirm this support request.',
      steps: [
        { action: 'create', target: 'incident', data: JSON.stringify({ title: 'Printer needs paper' }) },
      ],
    }
    return Response.json({
      status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(plan) }] }],
    })
  })
  const workerToken = randomBytes(32).toString('hex')
  const ownerAuth = { workerDigest: digest(workerToken) }
  const app = await customer({
    mail,
    ownerAuth,
    db: await restricted(db),
    config,
    brain,
    allowImpersonation: true,
    log: () => {},
  })
  app.tick()
  return {
    async invitation() {
      const token = randomBytes(32).toString('base64url')
      await db.transaction((q) =>
        q(
          `INSERT INTO galactique_passkey_invites(subject,email,binding,ticket,origin,expires)
      SELECT subject,'owner@example.org',digest,$1,'https://admin.galactique.org',$2 FROM galactique_logins WHERE subject='admin'`,
          [digest(token), Date.now() + 60000],
        ),
      )
      return token
    },
    close: app.close,
    send: async (input: Input) => {
      const url = new URL(input.url)
      if (url.origin !== base && !(hosting && url.origin === 'https://admin.galactique.org'))
        throw Error('Unexpected test destination')
      const req = Object.assign(Readable.from(input.body ? [Buffer.from(input.body)] : []), {
        url: url.pathname + url.search,
        method: input.method,
        headers: { ...input.headers, host: url.host },
      })
      return new Promise<Output>((resolve) => {
        const headers: Record<string, string> = {}
        app.server.emit('request', req, {
          statusCode: 200,
          setHeader(k: string, v: string) {
            headers[k] = v
          },
          end(raw: string | Buffer) {
            resolve({ status: this.statusCode, headers, body: Buffer.from(raw) })
          },
        })
      })
    },
  }
}
export async function managedScenario(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
  })
  page.setDefaultTimeout(15000)
  await page.goto('https://workspace.example.org/')
  await page.getByRole('heading', { name: 'Galactique', exact: true }).waitFor()
  await page.getByText(/open-source platform/).waitFor()
  const login = async (account: string) => {
    await page.getByLabel('Workspace key').fill('test-' + account)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByTitle('My account').waitFor()
    if (await page.getByTitle('Switch user').count())
      throw Error('Persona switcher in customer workspace')
  }
  await login('requester')
  await page.getByText('How can we help, requester?').waitFor()
  await page.getByText(/simulated-provider/).waitFor()
  await page.getByLabel('Message agent').fill('Open a ticket for the empty printer.')
  await page.getByLabel('Send message').click()
  await page.getByRole('button', { name: 'Apply changes' }).click()
  await page.getByRole('button', { name: /Open INC/ }).click()
  await page.getByRole('heading', { name: 'Printer needs paper' }).waitFor()
  const dialog = page.getByRole('dialog')
  const closeDialog = () => dialog.getByTitle('Close', { exact: true }).click()
  const incident = (await dialog.getAttribute('aria-label'))?.match(/INC\d+/)?.[0]
  if (!incident) throw Error('Missing incident number')
  await dialog.getByRole('button', { name: 'Copy link' }).waitFor()
  await closeDialog()
  await page.goto(origin + '/#record/' + incident)
  await page.reload()
  await dialog.getByRole('heading', { name: 'Printer needs paper' }).waitFor()
  await closeDialog()
  if (page.url().includes('#record/')) throw Error('Stale link on close')
  await page.keyboard.press('Control+k')
  await page.getByPlaceholder('Search by keyword or number…').fill('Laptop refresh')
  await dialog.getByRole('button', { name: 'Laptop refresh', exact: true }).click()
  await dialog.getByRole('button', { name: 'Submit request' }).click()
  await dialog.getByRole('button', { name: 'Withdraw request' }).click()
  await dialog.locator('.actionform textarea').fill('Duplicate order')
  await dialog.getByRole('button', { name: 'Confirm withdrawal' }).click()
  await dialog.locator('.badge').filter({ hasText: 'Canceled' }).first().waitFor()
  await closeDialog()
  await page.getByTitle('My account').click()
  await dialog.getByRole('button', { name: 'End other sessions' }).click()
  await dialog.getByRole('button', { name: 'Confirm sign-out' }).click()
  await dialog.getByRole('button', { name: 'End other sessions' }).waitFor()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await login('fulfiller')
  await page.getByRole('heading', { name: 'My desk' }).waitFor()
  await page.getByRole('button', { name: 'Team queue' }).click()
  await page.getByText('Printer needs paper', { exact: true }).first().click()
  await page.getByRole('heading', { name: 'Printer needs paper' }).waitFor()
  await page.getByRole('dialog').getByTitle('Close', { exact: true }).click()
  if (await page.getByRole('link', { name: 'Users', exact: true }).count())
    throw Error('Non-admin received user management')
  await page.getByTitle('My account').click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await login('operator')
  await page.getByTitle('My account').click()
  await dialog.getByRole('button', { name: 'Impersonate user' }).click()
  const picker = dialog.getByRole('searchbox', { name: 'Find a user to impersonate' })
  await picker.fill('service desk')
  await dialog.getByRole('button', { name: /fulfiller/ }).waitFor()
  await picker.fill('requester')
  await dialog.getByRole('button', { name: /requester/ }).click()
  const banner = page.getByRole('region', { name: 'Impersonation' })
  await banner.getByText('requester', { exact: true }).waitFor()
  await page.getByText('How can we help, requester?').waitFor()
  await page.reload()
  await banner.getByText('requester', { exact: true }).waitFor()
  await page.setViewportSize({ width: 360, height: 800 })
  await page.getByTitle('My account').click()
  await dialog.getByText(/Signed in as operator/).waitFor()
  if (
    await dialog
      .getByRole('button', { name: /Impersonate user|Manage users|End other sessions|Sign out/ })
      .count()
  )
    throw Error('Session controls leaked while impersonating')
  if (await banner.evaluate((el) => el.scrollWidth > el.clientWidth))
    throw Error('Impersonation banner overflow')
  await banner.getByRole('button', { name: 'Return to admin' }).click()
  await page.getByTitle('My account').filter({ hasText: 'operator' }).waitFor()
  await banner.waitFor({ state: 'detached' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('link', { name: 'All work', exact: true }).click()
  await page.getByRole('link', { name: 'Unassigned', exact: true }).click()
  await page.getByText('Printer needs paper', { exact: true }).first().waitFor()
  await page.getByLabel('Requester', { exact: true }).selectOption('requester')
  await page.getByRole('button', { name: 'Priority', exact: true }).click()
  await page.getByTitle('Board', { exact: true }).click()
  await page.getByTitle('Save view').click()
  await page.getByPlaceholder('View name').fill('  Incoming tickets  ')
  await page.getByRole('button', { name: 'Save to favorites' }).click()
  await page.getByRole('link', { name: 'Incoming tickets' }).click()
  await page.waitForURL(/layout=Board.*sort=priority.*asc=1/)
  await page.locator('.board').getByText('Printer needs paper', { exact: true }).waitFor()
  if ((await page.getByLabel('Requester', { exact: true }).inputValue()) !== 'requester')
    throw Error('Saved requester missing')
  await page.getByTitle('List', { exact: true }).click()
  await page
    .getByRole('button', { name: 'Priority', exact: true })
    .locator('svg.lucide-arrow-up')
    .waitFor()
  await page.getByRole('link', { name: 'My requests', exact: true }).click()
  await page.getByPlaceholder('Search my requests…').waitFor()
  await page.keyboard.press('Control+k')
  await page.getByPlaceholder('Search by keyword or number…').fill('manage users')
  await dialog.getByRole('button', { name: 'Users', exact: true }).click()
  await page.getByRole('button', { name: 'Account activity' }).click()
  await page.locator('.appLine').filter({ hasText: 'Signed in' }).first().waitFor()
  await page
    .locator('.activityEntry')
    .filter({ hasText: 'operator · Stopped impersonating requester' })
    .waitFor()
  await page.getByRole('button', { name: 'All users' }).click()
  await page.getByRole('link', { name: 'Access analyzer' }).click()
  const person = page.getByRole('combobox', { name: 'Person' })
  await person.press('ArrowDown')
  await page.getByRole('option', { name: /fulfiller/ }).waitFor()
  await person.press('Enter')
  if ((await person.inputValue()) !== 'fulfiller') throw Error('Keyboard selection failed')
  await person.fill('oper')
  await page.getByRole('option', { name: /operator/ }).click()
  if ((await person.inputValue()) !== 'operator') throw Error('Pointer selection failed')
  await page.getByRole('link', { name: 'Manage users' }).click()
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const checkWidth = async () => {
    if (await page.locator('main').evaluate((el) => el.scrollWidth > el.clientWidth + 1))
      throw Error('User management overflow')
  }
  await page.getByText('operator', { exact: false }).first().waitFor()
  await page.setViewportSize({ width: 360, height: 800 })
  await checkWidth()
  await click('Add user')
  await page.getByLabel('Account name').fill('test-helper')
  await page.getByLabel('Role', { exact: true }).selectOption('agent')
  await page.getByLabel('Group', { exact: true }).selectOption('Service Desk')
  await page.getByRole('checkbox', { name: 'Service desk', exact: true }).check()
  const hr = page.getByRole('checkbox', { name: 'HR service center' })
  await hr.check()
  await page.getByText('HR cases · Required group People Ops').waitFor()
  await hr.uncheck()
  await checkWidth()
  await click('Create user')
  const keyField = page.getByLabel('New workspace key')
  const key = await keyField.inputValue()
  if (!key) throw Error('Key missing')
  await click('Done')
  await page.setViewportSize({ width: 1440, height: 900 })
  const follow = (name: string) => page.getByRole('link', { name, exact: true }).click()
  await follow('All work')
  await follow('Unassigned')
  const selectTicket = page.getByLabel('Select ' + incident)
  const target = page.getByLabel('Assign selected records')
  await selectTicket.check()
  await target.selectOption('test-helper')
  await click(incident)
  await click('Activity')
  await dialog.getByPlaceholder('Add a comment…').fill('Ready for handoff')
  await click('Post')
  await shown(dialog, 'Ready for handoff').waitFor()
  await closeDialog()
  await page.getByText(/Records changed. Review/).waitFor()
  if (await target.count()) throw Error('Stale assignment is still available')
  await selectTicket.check()
  await target.selectOption('test-helper')
  await click('Apply')
  await selectTicket.waitFor({ state: 'detached' })
  await follow('Users')
  await page.setViewportSize({ width: 360, height: 800 })
  await click('Manage test-helper')
  await page.getByText('1 open assignment', { exact: true }).waitFor()
  if (await page.getByRole('button', { name: 'Save changes' }).isEnabled())
    throw Error('Unchanged access can be submitted')
  await page.getByLabel('Role', { exact: true }).selectOption('employee')
  await page.getByText(/ineligible for 1/).waitFor()
  await click('Review and reassign')
  await selectTicket.waitFor()
  await click('Back to user')
  await page.getByText(/ineligible for 1/).waitFor()
  await click('Save changes')
  await click('Manage test-helper')
  await click('Reset key')
  await click('Confirm reset key')
  if ((await keyField.inputValue()) === key) throw Error('Key was reused')
  await click('Done')
  await click('Manage test-helper')
  await click('Suspend user')
  await page.getByText(/Suspension leaves records/).waitFor()
  await click('Confirm suspend user')
  await page.getByLabel('User status').selectOption('suspended')
  await follow('Open assignments for test-helper')
  await page.getByText(/Account suspended/).waitFor()
  await selectTicket.check()
  await checkWidth()
  await click(incident)
  await click('Edit')
  if ((await dialog.getByLabel('Assigned to').inputValue()) !== 'test-helper')
    throw Error('Former assignee hidden')
  await click('Cancel')
  await closeDialog()
  const options = await target.locator('option').allTextContents()
  if (options.includes('test-helper') || options.includes('requester'))
    throw Error('Invalid transfer target')
  await target.selectOption('fulfiller')
  await click('Apply')
  await selectTicket.waitFor({ state: 'detached' })
  await follow('All users')
  await page
    .getByRole('link', { name: 'Open assignments for fulfiller' })
    .filter({ hasText: '1 open record' })
    .waitFor()
  if (await page.getByRole('link', { name: 'Open assignments for test-helper' }).count())
    throw Error('Assignment count failed to update')
  await click('Manage test-helper')
  await click('Reactivate user')
  await click('Confirm reactivate user')
  await keyField.waitFor()
  const reactivated = await keyField.inputValue()
  await click('Done')
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('Manage test-helper')
  await checkWidth()
  await click('All users')
  await click('Account activity')
  await page.getByPlaceholder('Search account activity…').fill('test-helper')
  await page.getByLabel('Account action').selectOption('SUSPEND')
  await page.locator('.activityEntry').filter({ hasText: 'Suspended user' }).waitFor()
  const download = page.waitForEvent('download')
  await click('Export filtered JSON')
  const stream = await (await download).createReadStream()
  let json = ''
  for await (const chunk of stream) json += chunk
  const events = JSON.parse(json)
  if (
    events.length !== 1 ||
    events[0].route !== 'users/test-helper' ||
    events[0].verb !== 'SUSPEND' ||
    json.includes(key)
  )
    throw Error('Unexpected account activity export')
  await follow('My equipment')
  await follow('Equipment audit')
  await click('Add hardware')
  await dialog.getByLabel('Short description').fill('Loan laptop')
  await dialog.getByLabel('Device holder').fill('requester')
  await dialog.getByLabel('Serial number').fill('DEMO-581')
  await click('Create record')
  await click('In stock')
  await click('Confirm in stock')
  await click('In use')
  await click('Confirm in use')
  await dialog.locator('.badge').filter({ hasText: 'In use' }).first().waitFor()
  await closeDialog()
  await click('Request confirmation')
  await page.locator('article .badge').filter({ hasText: 'Pending' }).waitFor()
  await follow('All work')
  await click(incident)
  await click('In progress')
  await click('Confirm in progress')
  await click('Resolved')
  await dialog.locator('.actionform textarea').fill('Paper tray refilled')
  await click('Confirm resolved')
  await click('Closed')
  await click('Confirm closed')
  await dialog.locator('.badge').filter({ hasText: 'Closed' }).first().waitFor()
  await closeDialog()
  const changeUser = async (account: string) => {
    await page.getByTitle('My account').click()
    await click('Sign out')
    await login(account)
  }
  await changeUser('requester')
  await follow('My equipment')
  await page.setViewportSize({ width: 360, height: 800 })
  await page.getByText('Serial DEMO-581').waitFor()
  await checkWidth()
  await click('No, I don’t')
  await click('Send response')
  await page.locator('article .badge').filter({ hasText: 'Missing' }).waitFor()
  await page.getByTitle('Toggle navigation').click()
  await follow('Service feedback')
  await click('4 out of 5')
  await page.getByLabel('What mattered most?').selectOption('Communication')
  await checkWidth()
  await click('Submit rating')
  await page.getByText('No requests waiting for feedback').waitFor()
  await page.setViewportSize({ width: 1440, height: 900 })
  await changeUser('operator')
  await follow('Service feedback')
  await page.getByText('4 / 5', { exact: true }).waitFor()
  await follow('My equipment')
  await follow('Equipment audit')
  await page.getByRole('heading', { name: 'Equipment audit' }).waitFor()
  await page.getByLabel('Confirmation status').selectOption('Missing')
  await page.getByLabel('Investigation outcome').fill('Located in secure storage')
  await click('Complete review')
  await page.getByText('No devices match this view').waitFor()
  await page.getByLabel('Confirmation status').selectOption('Reviewed')
  await page.locator('article .badge').filter({ hasText: 'Reviewed' }).waitFor()
  await page.getByTitle('My account').click()
  await click('Sign out')
  await page.getByLabel('Workspace key').fill(reactivated)
  await click('Sign in')
  await page.getByTitle('My account').click()
  await page.getByText('Set up a recovery code').click()
  await page.getByLabel('Confirm current workspace key').fill(reactivated)
  await click('Generate replacement code')
  const code = await dialog.locator('[role=status] code').innerText()
  await click('Sign out')
  await click('Use a recovery code')
  await page.getByLabel('Account name').fill('test-helper')
  await page.getByLabel('One-time recovery code').fill(code)
  await click('Replace workspace key')
  const replacement = await page.locator('main [role=status] code').innerText()
  if (replacement === reactivated || replacement === code) throw Error('Recovery reused a key')
  await click('Back to sign in')
  await page.getByLabel('Workspace key').fill(replacement)
  await click('Sign in')
  await page.getByTitle('My account').click()
  await page.getByRole('heading', { name: 'test-helper', exact: true }).waitFor()
  if (errors.length) throw Error(errors.join(', '))
  return 'customer sign-in, approved write, record links, search, withdrawal, sessions, queue handoff, account activity and export, person picker, user administration, stale selection, offboarding, asset confirmation, missing device review service feedback and self-service key recovery'
}
export async function managedBrowser(page: Page) {
  const app = await fixture()
  try {
    await page.route('https://workspace.example.org/**', async (route) => {
      const r = route.request()
      const result = await app.send({
        url: r.url(),
        method: r.method(),
        headers: await r.allHeaders(),
        body: r.postData(),
      })
      await route.fulfill(result)
    })
    console.log(await managedScenario(page))
  } finally {
    await page.close()
    await app.close()
  }
}
