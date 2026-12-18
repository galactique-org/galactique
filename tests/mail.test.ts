import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mailConfig, mailService } from '../server/mail.ts'
import { compose, unpack, operation } from '../server/mail-message.ts'
import { fixture } from './managed-browser.ts'
const origin = 'https://workspace.example.org'
const app = { clientId: 'fictional', clientSecret: 'fictional-application' }
const settings = mailConfig.parse({
  google: app,
  microsoft: { ...app, tenant: crypto.randomUUID() },
  standard: { domain: 'example.org', imapHost: 'imap.example.org', smtpHost: 'smtp.example.org' },
})
const email = 'delivery@example.org'
const draft = {
  to: 'avery@example.org',
  cc: 'jo@example.org',
  subject: 'Delivery · 金',
  text: 'Order 43',
  files: [{ name: 'notes.txt', data: btoa('File contents') }],
}
test('T10 · Unicode, replies and attachments survive MIME. HTML-only mail becomes inert text', async () => {
  const p = await unpack(await compose(email, { ...draft, reply: '<earlier@example.org>' }))
  assert.equal(p.from, email)
  assert.equal(p.to, draft.to)
  assert.equal(p.subject, draft.subject)
  assert.equal(p.text, draft.text)
  assert.deepEqual(p.files, draft.files)
  const html = await unpack(
    Buffer.from(
      'Content-Type: text/html\r\n\r\n<p>Receipt &amp; dates</p><img src="https://example.org/pixel"><script>example()</script>',
    ),
  )
  assert.match(html.text, /Receipt & dates/)
  assert.doesNotMatch(html.text, /pixel|example\(/)
  const send = { action: 'send', draft, receipt: crypto.randomUUID() }
  assert.throws(() =>
    operation.parse({ ...send, draft: { ...draft, subject: 'a\r\nCc: added@example.org' } }),
  )
  assert.throws(() => operation.parse({ ...send, draft: { ...draft, from: 'wrong@example.org' } }))
  await assert.rejects(compose(email, { ...draft, to: 'Bad address' }), /addresses/)
})
for (const provider of ['microsoft', 'google'] as const)
  test(
    'T10 · ' + provider + ' authorization, refresh, pagination, reading, moving and a single submission',
    async () => {
      const ms = provider === 'microsoft'
      const raw = await compose(email, draft)
      let challenge = '',
        submitted = 0,
        changed = 0,
        refreshed = 0
      const service = mailService(origin, settings, async (url, init) => {
        const u = new URL(String(url))
        assert.equal(init?.redirect, 'error')
        if (u.pathname.endsWith('/token')) {
          const body = init!.body as URLSearchParams
          if (body.has('code')) {
            assert.ok(
              createHash('sha256').update(body.get('code_verifier')!).digest('base64url') === challenge,
            )
            assert.equal(body.get('redirect_uri'), origin + '/mail-return/' + provider)
            return Response.json({
              access_token: 'test-only',
              refresh_token: 'refresh-fixture',
              expires_in: 1,
            })
          }
          assert.equal(body.get('grant_type'), 'refresh_token')
          refreshed++
          return Response.json({ access_token: 'second-fixture', expires_in: 3600 })
        }
        assert.equal(u.hostname, ms ? 'graph.microsoft.com' : 'gmail.googleapis.com')
        assert.ok(new Headers(init?.headers).get('authorization') === 'Bearer second-fixture')
        if (u.pathname.endsWith('/me') || u.pathname.endsWith('/profile'))
          return Response.json(ms ? { mail: email } : { emailAddress: email })
        if (u.pathname.endsWith('/messages')) {
          if (ms)
            return Response.json({
              value: [{ id: 'A==', subject: draft.subject }],
              '@odata.nextLink': 'https://example.org/unused?$skip=20',
            })
          return Response.json({ messages: [{ id: '1234' }], nextPageToken: 'twenty' })
        }
        if (u.searchParams.get('format') === 'metadata')
          return Response.json({
            labelIds: ['INBOX', 'UNREAD'],
            payload: { headers: [{ name: 'Subject', value: draft.subject }] },
          })
        if (u.pathname.endsWith('/$value')) return new Response(new Uint8Array(raw))
        if (u.searchParams.get('format') === 'raw')
          return Response.json({ raw: raw.toString('base64url') })
        if (u.pathname.endsWith('/sendMail') || u.pathname.endsWith('/messages/send')) {
          const sent = await unpack(
            Buffer.from(ms ? String(init!.body) : JSON.parse(String(init!.body)).raw, 'base64url'),
          )
          assert.equal(sent.to, draft.to)
          assert.equal(sent.from, email)
          submitted++
          return new Response(null, { status: 202 })
        }
        if (u.pathname.endsWith('/move') || u.pathname.endsWith('/modify')) {
          assert.deepEqual(
            JSON.parse(String(init?.body)),
            ms ? { destinationId: 'archive' } : { removeLabelIds: ['INBOX'] },
          )
          changed++
          return Response.json({})
        }
        throw Error('Unexpected request')
      })
      const call = async (body: object, key = 'one'): Promise<any> =>
        service.handle(key, Date.now() + 600000, body)
      const u = new URL((await call({ action: 'authorize', provider })).url)
      challenge = u.searchParams.get('code_challenge')!
      assert.ok(challenge)
      assert.ok(!u.href.includes(app.clientSecret))
      const finish = { action: 'finish', provider, state: u.searchParams.get('state'), code: 'example' }
      await assert.rejects(call(finish, 'two'), /expired/)
      await assert.rejects(call({ ...finish, provider: ms ? 'google' : 'microsoft' }), /expired/)
      const { account } = await call(finish)
      assert.equal(account.address, email)
      assert.equal(refreshed, 1)
      await assert.rejects(call(finish), /connected/)
      const run = (command: object, key?: string) =>
        call({ action: 'mail', connection: account.connection, command }, key)
      const list = { action: 'list', folder: 'Inbox', query: '' }
      await assert.rejects(run(list, 'two'), /changed/)
      const page = await run(list)
      assert.equal(page.more, ms ? '20' : 'twenty')
      assert.equal(page.rows[0].subject, draft.subject)
      const target = { folder: 'Inbox', id: page.rows[0].id }
      assert.deepEqual((await run({ ...target, action: 'open' })).files, draft.files)
      await run({ ...target, action: 'change', field: 'archived', value: true })
      assert.equal(changed, 1)
      const send = { action: 'send', draft, receipt: crypto.randomUUID() }
      await run(send)
      await assert.rejects(run(send), /already attempted/)
      assert.equal(submitted, 1)
      await call({ action: 'disconnect', connection: account.connection })
      await assert.rejects(run(list), /expired/)
    },
  )
test('T10 · A company mailbox is restricted to a browser session and the configured domain', async (t) => {
  let verified = 0
  const service = mailService(origin, settings, fetch, async () => {
    verified++
    return {}
  })
  const f = await fixture(false, service)
  t.after(() => f.close())
  const post = (path: string, body: object, headers: Record<string, string> = {}) =>
    f.send({
      url: origin + '/api/' + path,
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  const login = async () => ({
    cookie: (await post('session', { key: 'test-operator' })).headers['Set-Cookie'].split(';')[0],
  })
  const owner = await login(),
    other = await login()
  const connect = { action: 'connect', address: email, password: 'fictional-only' }
  assert.equal((await post('mail', connect)).status, 401)
  assert.equal((await post('mail', connect, { ...owner, origin: 'https://example.org' })).status, 403)
  assert.equal(
    (await post('acting/mail', connect, { ...owner, 'x-galactique-impersonation': crypto.randomUUID() }))
      .status,
    403,
  )
  assert.equal(
    (await post('mail', { ...connect, address: 'user@elsewhere.example' }, owner)).status,
    403,
  )
  assert.equal((await post('mail', { ...connect, host: 'example.org' }, owner)).status, 422)
  assert.equal(verified, 0)
  const response = await post('mail', connect, owner)
  assert.equal(response.status, 200)
  assert.equal(verified, 1)
  const status = { action: 'status' }
  assert.ok(!response.body.toString().includes(connect.password))
  assert.equal(JSON.parse((await post('mail', status, other)).body.toString()).account, undefined)
  assert.equal(JSON.parse((await post('mail', status, owner)).body.toString()).account.address, email)
  await post('session/end', {}, owner)
  assert.equal((await post('mail', status, owner)).status, 401)
})
