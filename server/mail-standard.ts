import { ImapFlow } from 'imapflow'
import { createTransport } from 'nodemailer'
import { z } from 'zod'
import { maxMessage, pageSize, recipients } from '../shared/mail.ts'
import type { Operation, MailPage } from '../shared/mail.ts'
import { check, Fault } from './platform.ts'
import { display, unpack } from './mail-message.ts'

// Only the deployment can choose endpoints. A browser can never supply a mail host.
const host = z.hostname()
const folder = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[^\r\n\x00]+$/)
export const standardSettings = z
  .strictObject({
    domain: host,
    imapHost: host,
    imapPort: z.int().min(1).max(65535).default(993),
    smtpHost: host,
    smtpPort: z.int().min(1).max(65535).default(465),
    sent: folder.default('Sent'),
    archive: folder.default('Archive'),
    saveSent: z.boolean().default(true),
  })
  .refine((c) => new Set(['inbox', c.sent.toLowerCase(), c.archive.toLowerCase()]).size === 3)
export type StandardSettings = z.infer<typeof standardSettings>
export type Login = { user: string; pass: string }
export async function standardMail(cfg: StandardSettings, auth: Login, cmd?: Operation, raw?: Buffer) {
  const tls = { rejectUnauthorized: true, minVersion: 'TLSv1.2' as const }
  const imap = new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: true,
    tls,
    auth,
    logger: false,
    disableAutoIdle: true,
    disableCompression: true,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  })
  imap.on('error', () => imap.close())
  const submit = () =>
    createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpPort !== 587,
      requireTLS: true,
      tls,
      auth,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
      disableFileAccess: true,
      disableUrlAccess: true,
      logger: false,
    })
  try {
    await imap.connect()
    if (!cmd) {
      await imap.mailboxOpen('INBOX', { readOnly: true })
      await submit().verify()
      return {}
    }
    if (cmd.action === 'send') {
      check(raw, 'Missing message')
      const result = await submit().sendMail({
        raw,
        envelope: { from: auth.user, to: [...recipients(cmd.draft.to), ...recipients(cmd.draft.cc)] },
      })
      const warnings: string[] = []
      if (result.rejected.length)
        warnings.push('Some recipients were rejected. Check delivery before resending.')
      if (cfg.saveSent && !(await imap.append(cfg.sent, raw, ['\\Seen']).catch(() => false)))
        warnings.push(
          'The server accepted the message but could not file the Sent copy. Do not send again.',
        )
      return { warning: warnings.join(' ') }
    }
    const path = { Inbox: 'INBOX', Archive: cfg.archive, Sent: cfg.sent }[cmd.folder]
    const box = await imap.mailboxOpen(path, { readOnly: cmd.action !== 'change' })
    const prefix = String(box.uidValidity) + '-'
    const uidFrom = (id: string) => {
      check(
        id.startsWith(prefix) && /^[1-9]\d{0,9}$/.test(id.slice(prefix.length)),
        'Folder changed. Refresh mail.',
        409,
      )
      return Number(id.slice(prefix.length))
    }
    const options = { uid: true }
    if (cmd.action === 'list') {
      if (!box.exists) return { rows: [] }
      const until = cmd.cursor ? uidFrom(cmd.cursor) : Infinity
      const ids = await imap.search(
        cmd.query ? { text: cmd.query, deleted: false } : { deleted: false },
        options,
      )
      check(ids, 'Could not search this folder.')
      const selected = ids
        .filter((n) => n < until)
        .sort((a, b) => b - a)
        .slice(0, pageSize + 1)
      if (!selected.length) return { rows: [] }
      const matches = await imap.fetchAll(
        selected.slice(0, pageSize),
        { envelope: true, uid: true, flags: true, internalDate: true, bodyStructure: true },
        options,
      )
      return {
        rows: matches
          .sort((a, b) => b.uid - a.uid)
          .map((m) => ({
            id: prefix + m.uid,
            subject: m.envelope?.subject || '',
            snippet: '',
            from: display(m.envelope?.from?.[0]),
            to: (m.envelope?.to || []).map(display).join(', '),
            when: new Date(m.internalDate || m.envelope?.date || 0).getTime() || 0,
            read: !!m.flags?.has('\\Seen'),
            flagged: !!m.flags?.has('\\Flagged'),
            attached: m.bodyStructure?.type === 'multipart/mixed',
          })),
        more: selected.length > pageSize ? prefix + selected[pageSize - 1] : undefined,
      } satisfies MailPage
    }
    const uid = uidFrom(cmd.id)
    const current = await imap.fetchOne(uid, { uid: true, size: true }, options)
    check(current && current.uid === uid, 'Message moved. Refresh mail.', 409)
    if (cmd.action === 'open') {
      check((current.size || 0) <= maxMessage, 'This message exceeds 10 MB.', 413)
      const row = await imap.fetchOne(uid, { source: { maxLength: maxMessage + 1 } }, options)
      check(row && row.source, 'Message unavailable.', 404)
      return unpack(row.source)
    }
    if (cmd.field === 'archived') {
      // MOVE avoids the copy/delete fallback that can expunge unrelated deleted mail.
      check(imap.capabilities.has('MOVE'), 'This server does not support moving messages safely.')
      check(
        await imap.messageMove(uid, cmd.value ? cfg.archive : 'INBOX', options),
        'Could not move this message.',
      )
    } else {
      const flags = [cmd.field === 'read' ? '\\Seen' : '\\Flagged']
      check(
        await (cmd.value
          ? imap.messageFlagsAdd(uid, flags, options)
          : imap.messageFlagsRemove(uid, flags, options)),
        'Could not update this message.',
      )
    }
    return {}
  } catch (e) {
    if (e instanceof Fault) throw e
    throw new Fault(
      !cmd
        ? 'Could not sign in. Check the mailbox, app password and server setup.'
        : cmd.action === 'send'
          ? 'Delivery uncertain. Check Sent and recipients before retrying.'
          : 'Mail server unavailable. Check the folder or reconnect.',
      502,
    )
  } finally {
    imap.close()
  }
}
