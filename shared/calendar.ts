import { utc } from './response.ts'
import { productDomain, productName } from './brand.ts'
import type { Item } from './model.ts'
const stamp = (time: number) =>
  new Date(time)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
// No attendee, meeting request, description, address or deep link is included.
export function appointment(r: Item) {
  const start = utc(r.fields.Start),
    end = utc(r.fields.End)
  if (
    r.ended ||
    !r.fields.Start?.includes('T') ||
    !r.fields.End?.includes('T') ||
    !(end > start) ||
    !/^([A-Z]{2,8})\d+$/.test(r.id)
  )
    return
  return { start, end, summary: productName + ' · ' + r.id }
}
export function calendar(r: Item) {
  const slot = appointment(r)
  if (!slot) throw Error('A scheduled record is required')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//' + productName + '//Scheduled work//EN',
    'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID() + '@' + productDomain,
    'DTSTAMP:' + stamp(Date.now()),
    'DTSTART:' + stamp(slot.start),
    'DTEND:' + stamp(slot.end),
    'SUMMARY:' + slot.summary,
    'CLASS:PRIVATE',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
