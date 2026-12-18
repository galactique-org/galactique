import Zip from 'jszip'
import { api, download } from './common'
import type { TeamView, WorkItem } from '../shared/team'
import { digest } from '../shared/staging'
import { occurrences } from '../shared/team'
import { budgetCSV, worksheetCSV } from '../shared/team-sheet'

export async function attachment(kind: string, code: string, hash: string) {
  const file = await api('company?' + new URLSearchParams({ kind, code, file: hash }))
  const bytes = Uint8Array.from(atob(file.bytes), (c) => c.charCodeAt(0))
  if ((await digest(bytes)) !== hash) throw Error('Attachment checksum mismatch')
  return bytes
}
function fold(line: string) {
  let bytes = 0,
    out = ''
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length
    if (bytes + n > 75) {
      out += '\r\n '
      bytes = 1
    }
    out += ch
    bytes += n
  }
  return out
}
export function calendarText(entry: WorkItem, code: string) {
  const escape = (s: string) =>
    s
      .replace(/\\/g, '\\\\')
      .replace(/[\r\n]+/g, '\\n')
      .replace(/([,;])/g, '\\$1')
  const now = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Galactique//Shared calendar//EN',
    ...occurrences(entry).flatMap(({ original: date, date: start }) => {
      if (!start) return []
      return [
        'BEGIN:VEVENT',
        'UID:' + code + '-' + entry.id + '-' + date + '@galactique.org',
        'DTSTAMP:' + now,
        ...(entry.startTime && entry.endTime
          ? [
              'DTSTART:' + start.replaceAll('-', '') + 'T' + entry.startTime.replace(':', '') + '00Z',
              'DTEND:' + start.replaceAll('-', '') + 'T' + entry.endTime.replace(':', '') + '00Z',
            ]
          : ['DTSTART;VALUE=DATE:' + start.replaceAll('-', '')]),
        'SUMMARY:' + escape(entry.title),
        'DESCRIPTION:' + escape(entry.history.at(-1)!.text),
        'CLASS:PRIVATE',
        'END:VEVENT',
      ]
    }),
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n')
}
export async function spaceArchive(kind: string, team: TeamView) {
  const zip = new Zip(),
    seen = new Set<string>()
  zip.file('workspace.json', JSON.stringify(team, null, 2))
  zip.file(
    'README.txt',
    'Visible items only. Each item has a text copy. Attachments are keyed by SHA-256. Calendar entries are individual events. Budget CSV contains values. Budget JSON preserves formulas. Only authorized tasks appear. This export does not recreate access grants or external mail delivery.',
  )
  let size = 0
  for (const i of team.items) {
    zip.file(
      'items/' + i.id + '.txt',
      [
        i.title,
        ...i.history.map(
          (r) => r.date + ' · ' + r.author + '\n' + r.text + (r.file ? '\nAttachment · ' + r.file : ''),
        ),
        ...i.replies.map((r) => new Date(r.at).toISOString() + ' · ' + r.author + '\n' + r.text),
      ].join('\n\n'),
    )
    if (i.type === 'Meeting') zip.file('calendar/' + i.id + '.ics', calendarText(i, team.code))
    for (const r of i.history) {
      if (!r.file || seen.has(r.file)) continue
      const bytes = await attachment(kind, team.code, r.file)
      size += bytes.length
      if (size > 25000000) throw Error('Attachments exceed 25 MB. Download individual files.')
      zip.file('files/' + r.file + '.bin', bytes)
      seen.add(r.file)
    }
  }
  if (team.worksheet) {
    zip.file('worksheet.json', JSON.stringify(team.worksheet.cells))
    zip.file('worksheet.csv', worksheetCSV(team.worksheet.cells))
  }
  if (team.budget) {
    zip.file('budget.json', JSON.stringify(team.budget.rows))
    zip.file('budget.csv', budgetCSV(team.budget))
  }
  const data = await zip.generateAsync({ type: 'blob' })
  const latest: TeamView = await api(
    'company?' + new URLSearchParams({ kind, code: team.code, team: '1' }),
  )
  if (JSON.stringify(latest) !== JSON.stringify(team))
    throw Error('Workspace changed. Refresh and export again.')
  download(team.code + '-' + team.today + '.zip', data, 'application/zip')
}
