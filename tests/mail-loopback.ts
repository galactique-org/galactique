// Run separately in a disposable process. No outside listeners, mail or trust changes.
import { createServer, setDefaultCACertificates } from 'node:tls'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { standardMail, standardSettings } from '../server/mail-standard.ts'
import { compose, unpack } from '../server/mail-message.ts'
import type { AddressInfo } from 'node:net'
import type { MailPage, Letter } from '../shared/mail.ts'

const dir = mkdtempSync(join(tmpdir(), 'mail-fixture-'))
let message = '',
  submitted = '',
  filed = '',
  moved = false,
  seen = false
const commands: string[] = []
try {
  const key = join(dir, 'key.pem'),
    cert = join(dir, 'cert.pem')
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=DNS:localhost,IP:127.0.0.1',
      '-keyout',
      key,
      '-out',
      cert,
    ],
    { stdio: 'ignore' },
  )
  setDefaultCACertificates([readFileSync(cert, 'utf8')])
  function listen(protocol: 'smtp' | 'imap') {
    const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (socket) => {
      const line = (s: string) => socket.write(s + '\r\n')
      line(protocol === 'smtp' ? '220 localhost ready' : '* OK test IMAP ready')
      let buf = '',
        email = false,
        count = 0,
        tag = ''
      socket.on('error', () => socket.destroy())
      socket.setEncoding('utf8')
      socket.on('data', (chunk) => {
        buf += chunk
        while (buf.includes('\r\n')) {
          if (count) {
            if (buf.length < count + 2) return
            filed = buf.slice(0, count)
            buf = buf.slice(count + 2)
            count = 0
            line(tag + ' OK appended')
            continue
          }
          const i = buf.indexOf('\r\n'),
            s = buf.slice(0, i)
          buf = buf.slice(i + 2)
          if (protocol === 'smtp') {
            if (email) {
              if (s === '.') {
                email = false
                line('250 accepted')
              } else submitted += s + '\r\n'
              continue
            }
            if (s.startsWith('EHLO')) line('250-localhost\r\n250 AUTH PLAIN LOGIN')
            else if (s.startsWith('AUTH ')) line('235 authenticated')
            else if (s === 'DATA') {
              email = true
              line('354 continue')
            } else if (s === 'QUIT') line('221 closing')
            else line('250 OK')
            continue
          }
          tag = s.split(' ')[0]
          const op = s
            .slice(tag.length + 1)
            .replace(/^UID /, '')
            .split(' ')[0]
          if (!/^[A-Z]+$/.test(op)) return socket.destroy()
          commands.push(op)
          if (op === 'CAPABILITY') line('* CAPABILITY IMAP4rev1 MOVE')
          if (op === 'LIST') line('* LIST (\\HasNoChildren) "/" "INBOX"')
          if (op === 'EXAMINE' || op === 'SELECT') {
            line('* FLAGS (\\Seen \\Flagged)')
            line('* 1 EXISTS')
            line('* OK [UIDVALIDITY 9] UIDs valid')
            line('* OK [UIDNEXT 18] Next UID')
          }
          if (op === 'SEARCH') line('* SEARCH 17')
          if (op === 'FETCH') {
            if (s.includes('BODY.PEEK['))
              line(
                '* 1 FETCH (UID 17 BODY[]<0> {' + Buffer.byteLength(message) + '}\r\n' + message + ')',
              )
            else
              line(
                '* 1 FETCH (UID 17 RFC822.SIZE ' +
                  Buffer.byteLength(message) +
                  ' FLAGS () ENVELOPE ("Mon, 14 Dec 2026 12:00:00 +0000" "Dock" (("Avery" NIL "avery" "example.org")) NIL NIL NIL NIL NIL NIL NIL))',
              )
          }
          if (op === 'STORE') seen = s.includes('\\Seen')
          if (op === 'MOVE') moved = s.includes('Archive')
          if (op === 'APPEND') {
            count = Number(s.match(/\{(\d+)\}$/)?.[1])
            line('+ continue')
            continue
          }
          line(tag + ' OK completed')
        }
      })
    })
    return server.listen(0, '127.0.0.1')
  }
  const imap = listen('imap'),
    smtp = listen('smtp')
  try {
    await Promise.all([once(imap, 'listening'), once(smtp, 'listening')])
    const cfg = standardSettings.parse({
      domain: 'example.org',
      imapHost: '127.0.0.1',
      smtpHost: '127.0.0.1',
      imapPort: (imap.address() as AddressInfo).port,
      smtpPort: (smtp.address() as AddressInfo).port,
    })
    const auth = { user: 'sender@example.org', pass: crypto.randomUUID() }
    const draft = { to: 'avery@example.org', subject: 'Dock', text: 'Delivery today', cc: '', files: [] }
    const raw = await compose(auth.user, draft)
    message = raw.toString()
    await standardMail(cfg, auth)
    const page = (await standardMail(cfg, auth, {
      action: 'list',
      folder: 'Inbox',
      query: 'Dock',
    })) as MailPage
    assert.equal(page.rows[0].subject, 'Dock')
    const target = { folder: 'Inbox' as const, id: page.rows[0].id }
    await assert.rejects(
      standardMail(cfg, auth, { ...target, action: 'open', id: '8-17' }),
      /Folder changed/,
    )
    const opened = (await standardMail(cfg, auth, { ...target, action: 'open' })) as Letter
    assert.equal(opened.text.trim(), draft.text)
    await standardMail(cfg, auth, { ...target, action: 'change', field: 'read', value: true })
    await standardMail(cfg, auth, { ...target, action: 'change', field: 'archived', value: true })
    assert.ok(seen && moved)
    await standardMail(cfg, auth, { action: 'send', draft, receipt: crypto.randomUUID() }, raw)
    for (const data of [submitted, filed])
      assert.equal((await unpack(Buffer.from(data))).text.trim(), draft.text)
    console.log(
      'Loopback TLS verified IMAP search, reading, stale UID rejection, flags, move, SMTP submission and Sent copy.',
    )
    if (process.argv.includes('--browser')) {
      const { chromium } = await import('playwright')
      const { fixture } = await import('./managed-browser.ts')
      const { mailService } = await import('../server/mail.ts')
      const origin = 'https://workspace.example.org'
      const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
      const app = await fixture(false, mailService(origin, { standard: cfg }))
      try {
        const ui = await browser.newPage()
        ui.setDefaultTimeout(12000)
        const errors: string[] = []
        ui.on('pageerror', (e) => errors.push(e.message))
        await ui.route('**/*', async (route) => {
          const r = route.request()
          assert.equal(new URL(r.url()).origin, origin)
          await route.fulfill(
            await app.send({
              url: r.url(),
              method: r.method(),
              headers: await r.allHeaders(),
              body: r.postData(),
            }),
          )
        })
        await ui.goto(origin)
        const click = (name: string) => ui.getByRole('button', { name, exact: true }).click()
        await ui.getByLabel('Workspace key').fill('test-requester')
        await click('Sign in')
        await ui.getByRole('link', { name: 'Mail', exact: true }).click()
        const login = async (email: string) => {
          await ui.getByLabel('Email address', { exact: true }).fill(email)
          await ui.getByLabel('Mail app password').fill(auth.pass)
          await click('Connect mailbox')
        }
        await login('wrong@example.net')
        await ui.getByText('Use your company email address.').waitFor()
        assert.equal(await ui.getByLabel('Mail app password').inputValue(), '')
        await login(auth.user)
        await ui.locator('.mcRow').filter({ hasText: 'Dock' }).click()
        await ui.getByText(draft.text, { exact: true }).waitFor()
        await click('Compose')
        await ui.getByLabel('To', { exact: true }).fill(draft.to)
        await ui.getByLabel('Subject', { exact: true }).fill('Dispatch confirmation')
        await ui.getByLabel('Message body').fill('We received the delivery.')
        await ui.getByLabel('Attach files').setInputFiles({
          name: 'receipt.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('Received'),
        })
        await ui.getByText('receipt.txt').waitFor()
        submitted = filed = ''
        await click('Send')
        await ui.getByText('Accepted by mail server').waitFor()
        for (const data of [submitted, filed]) {
          const mail = await unpack(Buffer.from(data))
          assert.equal(mail.from, auth.user)
          assert.equal(mail.to, draft.to)
          assert.equal(mail.subject, 'Dispatch confirmation')
          assert.equal(mail.text.trim(), 'We received the delivery.')
          assert.deepEqual(mail.files, [{ name: 'receipt.txt', data: btoa('Received') }])
        }
        ui.once('dialog', (dialog) => dialog.accept())
        await click('Disconnect')
        await ui.getByText('Connect your mailbox').waitFor()
        assert.deepEqual(errors, [])
        console.log(
          'Employee browser session verified failed login recovery, IMAP read, SMTP send with an attachment, Sent filing and disconnect.',
        )
      } finally {
        await browser.close()
        await app.close()
      }
    }
  } catch (e) {
    console.log('Fixture commands', commands.join(' '))
    throw e
  } finally {
    imap.close()
    smtp.close()
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
