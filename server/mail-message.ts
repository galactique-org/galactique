import PostalMime from 'postal-mime'
import { convert } from 'html-to-text'
import type { Address } from 'postal-mime'
import { createTransport } from 'nodemailer'
import { z } from 'zod'
import { folders, draftError, maxMessage, recipients, addressPattern } from '../shared/mail.ts'
import type { Letter, Outbox } from '../shared/mail.ts'
import { check, Fault } from './platform.ts'

const line = z
  .string()
  .max(1024)
  .regex(/^[^\x00-\x1f\x7f]*$/)
export const address = z.string().max(254).regex(addressPattern)
const messageId = /^<[^<>\s\x00-\x1f]{1,500}>$/
const id = z.string().regex(/^[a-zA-Z0-9_=+\/-]{1,1024}$/)
const item = { folder: z.enum(folders), id }
export const operation = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('list'),
    folder: item.folder,
    query: line.max(180),
    cursor: line.optional(),
  }),
  z.strictObject({ action: z.literal('open'), ...item }),
  z.strictObject({
    action: z.literal('change'),
    ...item,
    field: z.enum(['read', 'flagged', 'archived']),
    value: z.boolean(),
  }),
  z.strictObject({
    action: z.literal('send'),
    receipt: z.uuid(),
    draft: z.strictObject({
      to: line,
      cc: line,
      subject: line.max(300),
      text: z.string().max(50000),
      files: z
        .array(
          z.strictObject({
            name: line
              .min(1)
              .max(240)
              .regex(/^[^\\/]+$/),
            data: z.base64(),
          }),
        )
        .max(5),
      reply: z.string().regex(messageId).optional(),
      thread: id.optional(),
    }),
  }),
])
export function display(person?: { name?: string; address?: string }) {
  return person?.name && person.address
    ? person.name + ' <' + person.address + '>'
    : person?.address || person?.name || ''
}
function emails(people?: Address[]) {
  return (
    people
      ?.flatMap((p) => ('group' in p && p.group ? p.group : [p]))
      .map(display)
      .join(', ') || ''
  )
}
export async function unpack(raw: Buffer, thread?: string): Promise<Letter> {
  check(raw.length <= maxMessage, 'This message exceeds 10 MB. Open it on the mail server.', 413)
  const p = await PostalMime.parse(raw, {
    attachmentEncoding: 'base64',
    maxPartCount: 200,
    maxNestingDepth: 24,
    forceRfc822Attachments: true,
  }).catch(() => {
    throw new Fault('This message could not be decoded.')
  })
  const reply = p.replyTo?.[0] || p.from
  return {
    from: display(p.from),
    replyTo: reply?.address || '',
    to: emails(p.to),
    cc: emails(p.cc),
    subject: p.subject || '',
    text: p.text?.trim()
      ? p.text
      : p.html
        ? convert(p.html, {
            wordwrap: false,
            selectors: [{ selector: 'img', format: 'skip' }],
            limits: { maxDepth: 48, maxInputLength: 1000000 },
          })
        : '',
    thread,
    messageId: p.messageId && messageId.test(p.messageId) ? p.messageId : undefined,
    files: p.attachments.map((f, i) => ({
      name: (f.filename || 'Attachment ' + (i + 1))
        .replace(/[\\/\x00-\x1f\u202a-\u202e]/g, '_')
        .slice(0, 240),
      data: String(f.content),
    })),
  }
}
export async function compose(from: string, draft: Outbox) {
  const problem = draftError(draft)
  check(!problem, problem)
  const transport = createTransport({
    streamTransport: true,
    buffer: true,
    newline: 'windows',
    disableFileAccess: true,
    disableUrlAccess: true,
  })
  const result = await transport.sendMail({
    from: address.parse(from),
    to: recipients(draft.to),
    cc: recipients(draft.cc),
    subject: draft.subject,
    text: draft.text,
    inReplyTo: draft.reply,
    references: draft.reply,
    attachments: draft.files.map((f) => ({
      filename: f.name,
      content: Buffer.from(f.data, 'base64'),
      contentType: 'application/octet-stream',
    })),
  })
  check(Buffer.isBuffer(result.message), 'Could not build message')
  return result.message
}
