import { fingerprint } from './staging.ts'

// Local, single-part mail copies only. Never retain addresses or trust a From
// line as the identity of a workspace user.
function base64(text: string) {
  const bytes = new TextEncoder().encode(text)
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
}
function decode(text: string, encoding: string) {
  let raw: string
  if (encoding === 'base64') raw = atob(text.replace(/\s/g, ''))
  else if (encoding === 'quoted-printable') {
    if (/=(?![A-Fa-f0-9]{2}|\n)|[^\x00-\x7F]/.test(text))
      throw Error('Invalid quoted printable message.')
    raw = text
      .replace(/=\n/g, '')
      .replace(/=([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16)))
  } else if (['7bit', '8bit', ''].includes(encoding)) return text
  else throw Error('Unsupported mail encoding.')
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)))
}
export async function readMail(raw: string) {
  if (raw.length > 64000) throw Error('Use a .eml file up to 64 KB.')
  const source = raw.replace(/\r\n?/g, '\n')
  const split = source.indexOf('\n\n')
  if (split <= 0) throw Error('Choose a message with headers and a plain text body.')
  const headers = new Map<string, string>()
  for (const line of source
    .slice(0, split)
    .replace(/\n[ \t]+/g, ' ')
    .split('\n')) {
    const colon = line.indexOf(':')
    if (colon <= 0) throw Error('Invalid message header.')
    const name = line.slice(0, colon).trim().toLowerCase()
    if (!['content-type', 'content-transfer-encoding', 'subject', 'content-disposition'].includes(name))
      continue
    if (headers.has(name)) throw Error('Duplicate message header.')
    headers.set(name, line.slice(colon + 1).trim())
  }
  const type = headers.get('content-type') || 'text/plain'
  if (
    !/^text\/plain(?:\s*;\s*charset\s*=\s*(?:"(?:utf-8|us-ascii)"|utf-8|us-ascii))?\s*;?$/i.test(type) ||
    /attachment/i.test(headers.get('content-disposition') || '')
  )
    throw Error('Choose single-part UTF-8 text mail without attachments.')
  const title = (headers.get('subject') || '')
    .replace(/(\?=)[ \t]+(?==\?)/g, '$1')
    .replace(/=\?utf-8\?([bq])\?([^?]+)\?=/gi, (_, kind, body) =>
      kind.toLowerCase() === 'b'
        ? decode(body, 'base64')
        : decode(body.replace(/_/g, ' '), 'quoted-printable'),
    )
    .trim()
  const text = decode(
    source.slice(split + 2),
    (headers.get('content-transfer-encoding') || '').toLowerCase(),
  )
    .replace(/\r\n?/g, '\n')
    .trim()
  if (
    !title ||
    title.length > 180 ||
    /[\x00-\x1f\x7f]|=\?[^?]+\?[bq]\?/i.test(title) ||
    !text ||
    text.length > 8000 ||
    text.includes('\0')
  )
    throw Error('Use a UTF-8 subject of 1–180 characters and plain body of 1–8,000 characters.')
  return { title, text, id: 'EML-' + (await fingerprint([title, text])).slice(0, 40).toUpperCase() }
}

export function mailCopy(title: string, text: string) {
  const segments: string[] = []
  let chunk = ''
  for (const ch of title.replace(/[\r\n]/g, ' ')) {
    if (new TextEncoder().encode(chunk + ch).length > 42) {
      segments.push(chunk)
      chunk = ''
    }
    chunk += ch
  }
  segments.push(chunk)
  return [
    'From: Galactique <copy@example.invalid>',
    'Date: ' + new Date().toUTCString().replace('GMT', '+0000'),
    'Subject: ' + segments.map((t) => '=?UTF-8?B?' + base64(t) + '?=').join('\r\n '),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64(text.replace(/\r\n?|\n/g, '\r\n'))
      .match(/.{1,76}/g)
      ?.join('\r\n') || '',
    '',
  ].join('\r\n')
}
