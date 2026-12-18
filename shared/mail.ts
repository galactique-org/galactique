// Personal mail is a view of the connected account. These types never enter team archives.
export const providerNames = {
  standard: 'Company mail server',
  google: 'Gmail',
  microsoft: 'Microsoft 365',
  sample: 'Practice mailbox',
}
export type Provider = keyof typeof providerNames
export const folders = ['Inbox', 'Sent', 'Archive'] as const
export type MailFolder = (typeof folders)[number]
export type MailRow = {
  id: string
  from: string
  to: string
  subject: string
  when: number
  snippet: string
  read: boolean
  flagged: boolean
  attached?: boolean
}
export type MailFile = { name: string; data: string }
export type Letter = {
  from: string
  to: string
  cc: string
  replyTo: string
  messageId?: string
  thread?: string
  subject: string
  text: string
  files: MailFile[]
}
export type Outbox = Pick<Letter, 'to' | 'cc' | 'subject' | 'text' | 'files'> & {
  reply?: string
  thread?: string
}
export type MailAccount = { address: string; provider: Provider; connection: string }
export type MailStatus = { providers: Provider[]; account?: MailAccount; domain?: string }
export type MailPage = { rows: MailRow[]; more?: string }
export type Operation =
  | { action: 'list'; folder: MailFolder; query: string; cursor?: string }
  | { action: 'open'; folder: MailFolder; id: string }
  | {
      action: 'change'
      folder: MailFolder
      id: string
      field: 'read' | 'flagged' | 'archived'
      value: boolean
    }
  | { action: 'send'; draft: Outbox; receipt: string }
export const maxUpload = 1500000
export const maxMessage = 10000000
export const pageSize = 20
export function recipients(value: string) {
  return value
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean)
}
export const addressPattern =
  /^[a-z0-9_+.'%!-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i
export function draftError(d: Outbox) {
  const addresses = [...recipients(d.to), ...recipients(d.cc)]
  if (
    !recipients(d.to).length ||
    addresses.length > 30 ||
    addresses.some((s) => s.length > 254 || !addressPattern.test(s))
  )
    return 'Use up to 30 email addresses, separated by commas.'
  if (!d.subject.trim() || !d.text.trim()) return 'Add a subject and message.'
  if (d.files.length > 5 || d.files.reduce((n, f) => n + f.data.length, 0) > (maxUpload * 4) / 3)
    return 'Attach up to five files totaling 1.5 MB.'
  return ''
}
