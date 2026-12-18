import { createHash } from 'node:crypto'
import { z } from 'zod'
import { maxMessage, pageSize } from '../shared/mail.ts'
import type { Operation, MailPage, MailRow } from '../shared/mail.ts'
import { address, display, unpack } from './mail-message.ts'
import { Fault, check } from './platform.ts'

export const application = z.strictObject({
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
})
export const microsoftApp = application.extend({ tenant: z.uuid() })
type App = z.infer<typeof application> & { tenant?: string }
export type Cloud = 'google' | 'microsoft'
const graph = 'https://graph.microsoft.com/v1.0/me'
const gmail = 'https://gmail.googleapis.com/gmail/v1/users/me'
function endpoints(app: App) {
  const base = 'https://login.microsoftonline.com/' + app.tenant + '/oauth2/v2.0/'
  return app.tenant
    ? {
        auth: base + 'authorize',
        token: base + 'token',
        scope: 'offline_access User.Read Mail.ReadWrite Mail.Send',
      }
    : {
        auth: 'https://accounts.google.com/o/oauth2/v2/auth',
        token: 'https://oauth2.googleapis.com/token',
        scope: 'https://www.googleapis.com/auth/gmail.modify',
      }
}
export function authorize(app: App, redirect: string, state: string, verifier: string) {
  const { auth, scope } = endpoints(app)
  const args = new URLSearchParams({
    client_id: app.clientId,
    redirect_uri: redirect,
    scope,
    state,
    response_type: 'code',
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    prompt: 'select_account',
  })
  if (!app.tenant) args.set('access_type', 'offline')
  return auth + '?' + args
}
async function bytes(response: Response, limit: number) {
  const parts: Buffer[] = []
  let length = 0
  const reader = response.body?.getReader()
  if (!reader) return Buffer.alloc(0)
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > limit)
        throw new Fault('This mail response is too large. Open it with your provider.', 413)
      parts.push(Buffer.from(value))
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  return Buffer.concat(parts)
}
const json = async (r: Response, limit = 1000000) => JSON.parse((await bytes(r, limit)).toString())
type Query = (path: string, method?: string, body?: unknown) => Promise<Response>
export async function connectCloud(
  app: App,
  redirect: string,
  code: string,
  verifier: string,
  request: typeof fetch,
) {
  const { token } = endpoints(app)
  const ms = !!app.tenant
  let access = '',
    refresh = '',
    expires = 0,
    renewing: Promise<void> | undefined
  async function exchange(grant: Record<string, string>) {
    const r = await request(token, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      body: new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, ...grant }),
    })
    check(r.ok, 'Mail authorization expired or was refused. Disconnect and reconnect.', 403)
    const result = await json(r, 64000)
    check(
      typeof result.access_token === 'string' && result.access_token,
      'Provider did not authorize mail.',
      403,
    )
    access = result.access_token
    expires = Date.now() + (Number(result.expires_in) || 3600) * 1000
    refresh = result.refresh_token || refresh
  }
  await exchange({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirect,
    code_verifier: verifier,
  })
  const call: Query = async (path, method = 'GET', body) => {
    if (expires <= Date.now() + 30000) {
      check(refresh, 'Mail session expired. Disconnect and reconnect.', 403)
      renewing ??= exchange({ grant_type: 'refresh_token', refresh_token: refresh }).finally(() => {
        renewing = undefined
      })
      await renewing
    }
    const raw = typeof body === 'string'
    const r = await request((ms ? graph : gmail) + path, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: {
        Authorization: 'Bearer ' + access,
        ...(body ? { 'Content-Type': raw ? 'text/plain' : 'application/json' } : {}),
      },
      body: raw ? body : body ? JSON.stringify(body) : undefined,
    })
    if (!r.ok) {
      await r.body?.cancel()
      if (r.status === 401 || r.status === 403)
        throw new Fault('Mail access denied. Check permissions and reconnect.', 403)
      if (r.status === 429) throw new Fault('Mail provider is busy. Try again in a minute.', 429)
      if (r.status === 404) throw new Fault('Message or folder unavailable. Refresh mail.', 404)
      throw new Fault('Mail request failed. Check the mailbox before retrying.', 502)
    }
    return r
  }
  const profile = await json(await call(ms ? '?$select=mail,userPrincipalName' : '/profile'))
  const email = address.parse(ms ? profile.mail || profile.userPrincipalName : profile.emailAddress)
  return {
    email,
    run: async (cmd: Operation, raw?: Buffer) => {
      if (cmd.action === 'list') return ms ? outlookList(cmd, call) : gmailList(cmd, call)
      if (cmd.action === 'send') {
        check(raw, 'Missing message')
        const result = ms
          ? await call('/sendMail', 'POST', raw.toString('base64'))
          : await call('/messages/send', 'POST', {
              raw: raw.toString('base64url'),
              threadId: cmd.draft.thread,
            })
        await result.body?.cancel().catch(() => {})
        return {}
      }
      const path = '/messages/' + encodeURIComponent(cmd.id)
      if (cmd.action === 'open') {
        if (ms) return unpack(await bytes(await call(path + '/$value'), maxMessage))
        const message = await json(await call(path + '?format=raw'), 14000000)
        return unpack(Buffer.from(message.raw, 'base64url'), message.threadId)
      }
      const { value, field } = cmd
      let result: Response
      if (ms) {
        result =
          field === 'archived'
            ? await call(path + '/move', 'POST', { destinationId: value ? 'archive' : 'inbox' })
            : await call(
                path,
                'PATCH',
                field === 'flagged'
                  ? { flag: { flagStatus: value ? 'flagged' : 'notFlagged' } }
                  : { isRead: value },
              )
      } else {
        const label = { flagged: 'STARRED', read: 'UNREAD', archived: 'INBOX' }[field]
        const add = field === 'flagged' ? value : !value
        result = await call(path + '/modify', 'POST', {
          [add ? 'addLabelIds' : 'removeLabelIds']: [label],
        })
      }
      await result.body?.cancel()
      return {}
    },
  }
}
type List = Extract<Operation, { action: 'list' }>
async function outlookList({ folder, query, cursor }: List, call: Query): Promise<MailPage> {
  const path =
    '/mailFolders/' + { Inbox: 'inbox', Sent: 'sentitems', Archive: 'archive' }[folder] + '/messages'
  const params = new URLSearchParams({
    $top: String(pageSize),
    $select: 'id,subject,from,toRecipients,receivedDateTime,bodyPreview,isRead,flag,hasAttachments',
  })
  if (query) params.set('$search', '"' + query.replace(/["\\]/g, ' ') + '"')
  else params.set('$orderby', 'receivedDateTime desc')
  if (cursor) {
    check(/^\d{1,12}$/.test(cursor), 'Invalid page')
    params.set('$skip', cursor)
  }
  const data = await json(await call(path + '?' + params))
  const next = data['@odata.nextLink']
  // Never follow an arbitrary provider URL with the user's access token.
  const more = next ? new URL(next).searchParams.get('$skip') || undefined : undefined
  type Recipient = { emailAddress?: { name?: string; address?: string } }
  type Message = {
    id: string
    subject: string
    from?: Recipient
    toRecipients?: Recipient[]
    receivedDateTime: string
    bodyPreview: string
    isRead: boolean
    flag?: { flagStatus: string }
    hasAttachments: boolean
  }
  return {
    more,
    rows: data.value.map((m: Message) => ({
      id: m.id,
      subject: m.subject || '',
      from: display(m.from?.emailAddress),
      to: (m.toRecipients || []).map((p) => display(p.emailAddress)).join(', '),
      when: Date.parse(m.receivedDateTime) || 0,
      snippet: m.bodyPreview || '',
      read: m.isRead,
      flagged: m.flag?.flagStatus === 'flagged',
      attached: m.hasAttachments,
    })),
  }
}
async function gmailList({ folder, query, cursor }: List, call: Query): Promise<MailPage> {
  const args = new URLSearchParams({ maxResults: String(pageSize) })
  if (folder !== 'Archive') args.set('labelIds', folder.toUpperCase())
  const search = folder === 'Archive' ? '-in:inbox -in:sent -in:drafts ' + query : query
  if (search) args.set('q', search)
  if (cursor) args.set('pageToken', cursor)
  const data = await json(await call('/messages?' + args))
  const ids: { id: string }[] = data.messages || []
  const rows: MailRow[] = []
  for (let i = 0; i < ids.length; i += 4) {
    const group = await Promise.all(
      ids.slice(i, i + 4).map(async ({ id }) => {
        const result = await json(
          await call(
            '/messages/' +
              encodeURIComponent(id) +
              '?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To',
          ),
        )
        const header = (name: string) =>
          result.payload?.headers?.find((h: { name: string }) => h.name.toLowerCase() === name)?.value ||
          ''
        const labels: string[] = result.labelIds || []
        return {
          id,
          from: header('from'),
          to: header('to'),
          subject: header('subject'),
          when: Number(result.internalDate) || 0,
          snippet: result.snippet || '',
          read: !labels.includes('UNREAD'),
          flagged: labels.includes('STARRED'),
        }
      }),
    )
    rows.push(...group)
  }
  return { rows, more: data.nextPageToken }
}
