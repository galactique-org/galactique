import { z } from 'zod'
import { secret } from './access.ts'
import { Fault, check } from './platform.ts'
import { authorize, application, microsoftApp, connectCloud } from './mail-cloud.ts'
import { standardMail, standardSettings } from './mail-standard.ts'
import { address, compose, operation } from './mail-message.ts'
import type { Cloud } from './mail-cloud.ts'
import type { MailAccount, Operation } from '../shared/mail.ts'

export const mailConfig = z
  .strictObject({
    standard: standardSettings.optional(),
    google: application.optional(),
    microsoft: microsoftApp.optional(),
  })
  .refine((config) => Object.values(config).some(Boolean))
type Config = z.infer<typeof mailConfig>
type Link = {
  account: MailAccount
  run: (cmd: Operation, raw?: Buffer) => Promise<unknown>
  attempted: Set<string>
}
type Entry = {
  until: number
  pending?: { state: string; verifier: string; provider: Cloud; until: number }
  link?: Link
  busy?: boolean
}
const cloud = z.enum(['google', 'microsoft'])
const input = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('status') }),
  z.strictObject({ action: z.literal('authorize'), provider: cloud }),
  z.strictObject({
    action: z.literal('finish'),
    provider: cloud,
    state: z.string().max(120),
    code: z.string().min(1).max(12000),
  }),
  z.strictObject({ action: z.literal('connect'), address, password: z.string().min(1).max(512) }),
  z.strictObject({ action: z.literal('disconnect'), connection: z.uuid() }),
  z.strictObject({ action: z.literal('mail'), connection: z.uuid(), command: operation }),
])
// A connection belongs to the authenticated browser session. Credentials never
// enter the directory, journal, workspace exports or another session for that user.
export function mailService(
  origin: string,
  config: Config,
  request: typeof fetch = fetch,
  standard = standardMail,
) {
  const sessions = new Map<string, Entry>()
  function expire() {
    for (const [key, s] of sessions) if (s.until <= Date.now()) sessions.delete(key)
  }
  async function handle(key: string, expires: number, body: unknown) {
    expire()
    const v = input.parse(body)
    const existing = sessions.get(key)
    if (v.action === 'status')
      return {
        providers: Object.keys(config),
        domain: config.standard?.domain,
        account: existing?.link?.account,
      }
    if (v.action === 'disconnect' || v.action === 'mail') {
      const link = existing?.link
      check(
        existing && link && v.connection === link.account.connection,
        'Mailbox changed or expired. Reopen Mail.',
        409,
      )
      if (v.action === 'disconnect') {
        sessions.delete(key)
        return {}
      }
      const cmd = v.command
      if (cmd.action === 'change' && cmd.field === 'archived')
        check(cmd.folder === (cmd.value ? 'Inbox' : 'Archive'), 'Choose Inbox or Archive first.')
      if (cmd.action === 'send') {
        check(
          !link.attempted.has(cmd.receipt),
          'This send was already attempted. Check Sent before resending.',
          409,
        )
        check(link.attempted.size < 250, 'Reconnect before sending more mail.', 429)
        const raw = await compose(link.account.address, cmd.draft)
        check(
          sessions.get(key) === existing && !link.attempted.has(cmd.receipt),
          'Mailbox changed or already submitted.',
          409,
        )
        // An ambiguous provider timeout must never trigger an automatic resend.
        link.attempted.add(cmd.receipt)
        return link.run(cmd, raw)
      }
      const result = await link.run(cmd)
      check(sessions.get(key) === existing, 'Mailbox disconnected.', 409)
      return result
    }
    check(!existing?.link && !existing?.busy, 'A mailbox is already connected or connecting.', 409)
    const current: Entry = existing || { until: Math.min(expires, Date.now() + 600000) }
    const redirect = (p: Cloud) => origin + '/mail-return/' + p
    if (v.action === 'authorize') {
      const app = config[v.provider]
      check(app, 'Mail provider unavailable.', 403)
      const state = secret(),
        verifier = secret()
      current.pending = { state, verifier, provider: v.provider, until: Date.now() + 600000 }
      current.until = Math.min(expires, current.pending.until)
      sessions.set(key, current)
      return { url: authorize(app, redirect(v.provider), state, verifier) }
    }
    const pending = current.pending
    if (v.action === 'finish')
      check(
        pending &&
          pending.until > Date.now() &&
          pending.state === v.state &&
          pending.provider === v.provider,
        'Authorization expired. Reconnect from Mail.',
        403,
      )
    delete current.pending
    current.busy = true
    sessions.set(key, current)
    try {
      let email: string, run: Link['run']
      const provider = v.action === 'connect' ? 'standard' : v.provider
      if (v.action === 'connect') {
        const cfg = config.standard
        check(
          cfg && v.address.split('@')[1].toLowerCase() === cfg.domain.toLowerCase(),
          'Use your company email address.',
          403,
        )
        const login = { user: v.address, pass: v.password }
        await standard(cfg, login)
        email = login.user
        run = (cmd, raw) => standard(cfg, login, cmd, raw)
      } else {
        const connected = await connectCloud(
          config[v.provider]!,
          redirect(v.provider),
          v.code,
          pending!.verifier,
          request,
        )
        email = connected.email
        run = connected.run
      }
      check(sessions.get(key) === current && expires > Date.now(), 'Sign in again.', 403)
      const account = { address: email, provider, connection: crypto.randomUUID() } as MailAccount
      current.link = { account, run, attempted: new Set() }
      current.until = expires
      return { account }
    } catch (err) {
      if (sessions.get(key) === current) sessions.delete(key)
      throw err
    } finally {
      current.busy = false
    }
  }
  return {
    expire,
    disconnect: (key: string) => sessions.delete(key),
    async handle(key: string, expires: number, body: unknown) {
      try {
        return await handle(key, expires, body)
      } catch (e) {
        if (e instanceof Fault || e instanceof z.ZodError) throw e
        throw new Fault('Mail service interrupted. Check Sent before retrying a send.', 502)
      }
    },
  }
}
export type MailService = ReturnType<typeof mailService>

// A cross-site return has no Strict workspace cookie. Remove the one-time code
// from history, then complete the exchange through a same-origin authenticated POST.
export function callback(nonce: string) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Connect mail</title><p role="status">Connecting mail…</p><a href="/#mail">Return to Mail</a>
<script nonce="${nonce}">
const query=new URLSearchParams(location.search),provider=location.pathname.split('/').pop()
history.replaceState(null,'','/mail-return/'+provider)
const fail=()=>document.querySelector('p').textContent='Could not connect. Return to Mail and try again.'
if (!query.get('code') || !query.get('state'))fail()
else fetch('/api/mail',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'finish',provider,state:query.get('state'),code:query.get('code')})})
.then(r=>r.ok?location.replace('/#mail'):fail()).catch(fail)
</script></html>`
}
