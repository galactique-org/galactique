import { z } from 'zod'
import { mayWork } from '../../shared/model.ts'
import { digest, fingerprint } from '../../shared/staging.ts'
import {
  act,
  admin,
  check,
  codeSchema,
  date,
  dayDiff,
  daysLater,
  define,
  f,
  independent,
  integer,
  optional,
  panel,
  person,
  qty,
  ref,
  row,
  select,
} from './core.ts'
import type { Context } from './core.ts'
import { extendTeam, pageFormat, readFormat } from './team.ts'
import type {
  Reply,
  Suggestion,
  Sprint,
  Review,
  Invite,
  Report,
  SheetRevision,
} from '../../shared/team.ts'
import type { Row } from '../../shared/company.ts'

const short = z.string().trim().min(1).max(180)
const revision = z.strictObject({
  author: short,
  text: z.string().trim().min(1).max(8000),
  date: z.iso.date(),
  bytes: z.base64().min(4).max(500000).optional(),
})
const entry = z.strictObject({
  id: codeSchema,
  type: z.enum(['Mail', 'Document', 'Meeting', 'Message']),
  title: short,
  audience: z.enum(['Team', 'Guests']),
  history: z.array(revision).min(1).max(50),
  weeks: z.int().min(1).max(52).optional(),
  exceptions: z
    .array(z.strictObject({ occurrence: z.iso.date(), moved: z.iso.date().optional() }))
    .max(52)
    .optional(),
})
const manifest = z.array(entry).min(1).max(250)
type Revision = import('../../shared/team.ts').Revision
export type Entry = Omit<z.infer<typeof entry>, 'history'> & {
  history: Revision[]
  backlog?: { key: string; requires: string[]; signature: string; position: number }
  source?: string
  removed?: string
  task?: string
  startTime?: string
  endTime?: string
  decisionFor?: string
  replies?: Reply[]
  proposals?: Suggestion[]
  reactions?: { name: string; symbol: string }[]
  mutes?: string[]
  seen?: { name: string; count: number }[]
  responses?: Invite[]
  folder?: string
  receipts?: { name: string; at: number }[]
}
export type Space = {
  active?: Sprint
  reviews?: Review[]
  reports?: Report[]
  metric?: string
  worksheet?: import('../../shared/team.ts').TeamView['worksheet']
  sheets?: SheetRevision[]
  schedule?: boolean
  lastReviewMonth?: string
  owner: string
  name: string
  days: number
  hold?: string
  members: { name: string; role: string }[]
  items: Entry[]
  log: string[]
}

async function attachment({ app, kind, code }: Context, bytes?: string) {
  if (!bytes) return
  const body = Uint8Array.from(atob(bytes), (ch) => ch.charCodeAt(0))
  const hash = await digest(body)
  await app.q(
    "INSERT INTO galactique_company_files VALUES($1,$2,$3,decode($4,'base64')) ON CONFLICT DO NOTHING",
    [kind, code, hash, bytes],
  )
  return hash
}
function calendar(item: Entry, validateDates = false) {
  const dates = Array.from({ length: item.weeks! }, (_, i) => daysLater(item.history[0].date, 7 * i))
  const exceptions = item.exceptions ?? []
  check(
    new Set(exceptions.map((e) => e.occurrence)).size === exceptions.length &&
      exceptions.every((e) => dates.includes(e.occurrence)),
    'Select an original meeting date once',
  )
  if (validateDates) {
    const effective = dates.flatMap((date) => {
      const change = exceptions.find((e) => e.occurrence === date)
      return change ? (change.moved ? [change.moved] : []) : [date]
    })
    check(
      effective.length === new Set(effective).size,
      'That date is already in the series. Choose another date or cancel the other occurrence.',
    )
  }
  return (
    (item.startTime ? item.startTime + '–' + item.endTime + ' UTC · ' : '') +
    dates
      .map((date) => {
        const e = exceptions.find((e) => e.occurrence === date)
        return e ? date + ' → ' + (e.moved || 'Canceled') : date
      })
      .join(' · ')
  )
}
function checkTime(v: Record<string, string>) {
  const time = /^([01]\d|2[0-3]):[0-5]\d$/
  check(
    (!v.startTime && !v.endTime) ||
      (time.test(v.startTime) && time.test(v.endTime) && v.startTime < v.endTime),
    'Choose an end time after the start on the same UTC day.',
  )
}
const file = optional(f('bytes', 'Attachment up to 375 KB', 'file'))
const content = f('text', 'Content', 'notes')
const title = f('title', 'Subject or title')
const audience = select('audience', 'Visibility', ['Team', 'Guests'])
const id = ref('id', 'Stable item code')
const days = integer('days', 'Visibility in days from creation', '90')
function space(channel: boolean) {
  const types = channel ? ['Message', 'Document'] : ['Mail', 'Document']
  return define<Space>({
    key: channel ? 'channels' : 'mail',
    title: channel ? 'Team channels' : 'Mailbox, calendar and files',
    section: 'Collaboration',
    description:
      'Import an archive or add items. Guest access covers only items marked Guests. Visibility expiry hides entries from members. Holds preserve owner review. Internal practice accounts only.',
    canStart: () => true,
    fields: () => [f('name', channel ? 'Channel name' : 'Shared folder name'), days],
    create({ actor }, v) {
      return { owner: actor, name: v.name, days: qty(v.days), members: [], items: [], log: [] }
    },
    members: (s) => [s.owner, ...s.members.map((m) => m.name)],
    async render(ctx, s) {
      const { actor, today } = ctx
      const owner = s.owner === actor
      const role = owner ? 'Owner' : s.members.find((m) => m.name === actor)?.role
      if (!role) return
      const edit = owner || role === 'Delegate'
      const guest = role === 'Guest'
      const taskAccess = !guest && mayWork(ctx.app.schema('task'), ctx.app.user)
      const visible: Entry[] = [],
        rows: Row[] = []
      for (const item of s.items) {
        if (guest && item.audience !== 'Guests') continue
        const first = item.history[0],
          last = item.history.at(-1)!
        const hidden = !!item.removed || dayDiff(first.date, today) >= s.days
        if (hidden && !(owner && s.hold)) continue
        if (!hidden) visible.push(item)
        const history = owner || (!guest && item.type === 'Document') ? item.history : [last]
        for (const rev of history) {
          const label = hidden
            ? 'Held · ' + (item.removed ? 'Removed' : 'Expired')
            : rev === last
              ? item.type
              : 'Prior version'
          const line = row(
            item.id + ' · ' + item.title,
            [
              rev.date + ' · ' + rev.author + ' · ' + item.audience,
              rev.text,
              item.type === 'Meeting' ? calendar(item) : '',
              rev.file ? 'SHA-256 ' + rev.file : '',
            ]
              .filter(Boolean)
              .join('\n'),
            label,
            rev.file,
          )
          if (taskAccess && item.task && !hidden && rev === last) line.task = item.task
          rows.push(line)
        }
      }
      if (owner) {
        rows.push(...s.members.map((m) => row(m.name, 'Internal account', m.role)))
        rows.push(...s.log.map((event) => row('Activity', event)))
      }
      const unlinked = visible.filter((i) => !i.task)
      const source = visible.filter((i) => i.type === 'Document' || i.type === 'Message')
      const meetings = visible.filter((i) => i.type === 'Meeting')
      const options = (list: Entry[]) =>
        select(
          'item',
          'Item',
          list.map((i) => [i.id, i.id + ' · ' + i.title]),
        )
      function unique(code: string) {
        check(!s.items.some((i) => i.id === code), 'Item code already used', 409)
      }
      function log(event: string) {
        s.log.push(today + ' · ' + actor + ' · ' + event)
      }
      const result = panel(
        s.name,
        role,
        {
          Visible: visible.length,
          Visibility: s.days + ' days',
          ...(owner ? { Hold: s.hold || 'None' } : {}),
        },
        rows,
        [
          edit &&
            act(
              'post',
              channel ? 'Post item' : 'Add item',
              [
                id,
                select('type', 'Type', types),
                title,
                content,
                audience,
                file,
                ...(ctx.team ? [pageFormat] : []),
              ],
              async (v) => {
                unique(v.id)
                s.items.push({
                  id: v.id,
                  type: v.type as Entry['type'],
                  title: v.title,
                  audience: v.audience as Entry['audience'],
                  history: [
                    {
                      text: v.text,
                      author: actor,
                      date: today,
                      at: Date.now(),
                      file: await attachment(ctx, v.bytes),
                      rich: v.type === 'Document' ? readFormat(v) : undefined,
                    },
                  ],
                })
              },
            ),
          edit &&
            !channel &&
            act(
              'meeting',
              'Schedule weekly series',
              [
                id,
                title,
                content,
                date('date', 'First meeting'),
                integer('weeks', 'Occurrences (1–52)'),
                optional(f('startTime', 'Start time in UTC')),
                optional(f('endTime', 'End time in UTC')),
                audience,
              ],
              (v) => {
                unique(v.id)
                checkTime(v)
                check(
                  dayDiff(v.date, today) < s.days,
                  'Choose a first date within the visibility period.',
                )
                const weeks = qty(v.weeks)
                check(weeks <= 52, 'Use up to 52 weeks')
                s.items.push({
                  id: v.id,
                  title: v.title,
                  type: 'Meeting',
                  history: [{ author: actor, date: v.date, text: v.text }],
                  startTime: v.startTime || undefined,
                  endTime: v.endTime || undefined,
                  weeks,
                  audience: v.audience as Entry['audience'],
                })
              },
            ),
          edit &&
            ctx.team &&
            meetings.length > 0 &&
            act(
              'editMeeting',
              'Edit meeting details',
              [
                options(meetings),
                integer('base', 'Meeting revision'),
                title,
                content,
                optional(f('startTime', 'Start time in UTC')),
                optional(f('endTime', 'End time in UTC')),
              ],
              (v) => {
                const item = meetings.find((i) => i.id === v.item)!
                check(
                  qty(v.base) === item.history.length,
                  'Meeting changed. Reopen the meeting to edit.',
                  409,
                )
                checkTime(v)
                if (
                  item.startTime !== (v.startTime || undefined) ||
                  item.endTime !== (v.endTime || undefined)
                )
                  item.responses = []
                item.startTime = v.startTime || undefined
                item.endTime = v.endTime || undefined
                item.title = v.title
                item.history.push({
                  author: actor,
                  date: today,
                  text: v.text,
                  file: item.history.at(-1)!.file,
                })
                log('Updated meeting ' + item.id)
              },
            ),
          edit &&
            meetings.length > 0 &&
            act(
              'move',
              'Change one occurrence',
              [
                options(meetings),
                date('occurrence', 'Original date'),
                optional(date('moved', 'New date · leave blank to cancel')),
              ],
              (v) => {
                const item = meetings.find((i) => i.id === v.item)!
                item.exceptions = [
                  ...(item.exceptions || []).filter((e) => e.occurrence !== v.occurrence),
                  { occurrence: v.occurrence, moved: v.moved || undefined },
                ]
                calendar(item, true)
                log('Updated ' + item.id + ' ' + v.occurrence)
              },
            ),
          edit &&
            taskAccess &&
            unlinked.length > 0 &&
            act(
              'task',
              'Create follow-up task',
              [
                options(unlinked),
                f('title', 'Task title · visible to task readers outside this workspace'),
              ],
              async (v) => {
                const item = unlinked.find((i) => i.id === v.item)!
                // Keep the link on the source only. Tasks can have a wider audience.
                const task = await ctx.app.create('task', { title: v.title })
                item.task = task.id
                log('Created a follow-up task for ' + item.id)
              },
            ),
          edit &&
            source.length > 0 &&
            act('edit', 'Save revision', [options(source), content, file], async (v) => {
              const item = source.find((i) => i.id === v.item)!
              item.history.push({
                text: v.text,
                author: actor,
                date: today,
                file: await attachment(ctx, v.bytes),
              })
            }),
          edit &&
            visible.length > 0 &&
            act('remove', 'Remove item', [options(visible)], (v) => {
              visible.find((i) => i.id === v.item)!.removed = today
              log('Removed ' + v.item)
            }),
          owner &&
            act(
              'delegate',
              'Grant or change access',
              [person('name', 'Account'), select('role', 'Role', ['Delegate', 'Reader', 'Guest'])],
              (v) => {
                independent(actor, v.name)
                s.members = [
                  ...s.members.filter((m) => m.name !== v.name),
                  { name: v.name, role: v.role },
                ]
                log(v.role + ' · ' + v.name)
              },
            ),
          owner &&
            s.members.length > 0 &&
            act(
              'revoke',
              'Remove access',
              [
                select(
                  'name',
                  'Account',
                  s.members.map((m) => m.name),
                ),
              ],
              (v) => {
                s.members = s.members.filter((m) => m.name !== v.name)
                log('Revoked ' + v.name)
              },
            ),
          owner &&
            act('rename', 'Rename workspace', [f('name', 'New name')], (v) => {
              log(s.name + ' → ' + v.name)
              s.name = v.name
            }),
          owner &&
            act('retention', 'Set visibility', [days], (v) => {
              s.days = qty(v.days)
              log('Visibility ' + s.days + ' days')
            }),
          owner &&
            act(
              'hold',
              s.hold ? 'Release hold' : 'Place hold',
              [ref('proof', 'Review reference')],
              (v) => {
                log((s.hold ? 'Released' : 'Held') + ' · ' + v.proof)
                if (s.hold) delete s.hold
                else s.hold = v.proof
              },
            ),
          owner &&
            admin(ctx.app) &&
            act(
              'import',
              'Import JSON archive',
              [f('manifest', 'JSON manifest file up to 375 KB', 'file')],
              async (v) => {
                let raw: unknown
                try {
                  raw = JSON.parse(
                    new TextDecoder('utf-8', { fatal: true }).decode(
                      Uint8Array.from(atob(v.manifest), (ch) => ch.charCodeAt(0)),
                    ),
                  )
                } catch {
                  check(false, 'Choose a UTF-8 JSON archive')
                }
                const result = manifest.safeParse(raw)
                check(
                  result.success,
                  'Check item codes, revisions, attachments and dates in the archive',
                )
                let count = 0
                for (const input of result.data) {
                  const hash = await fingerprint(input)
                  const previous = s.items.find((i) => i.id === input.id)
                  if (previous) {
                    check(previous.source === hash, 'Archive conflicts with ' + input.id, 409)
                    continue
                  }
                  const meeting = input.type === 'Meeting'
                  check(types.includes(input.type) || (!channel && meeting), 'Wrong archive type')
                  check(
                    meeting ? !!input.weeks : !input.weeks && !input.exceptions,
                    'Only meetings use recurrence',
                  )
                  const item: Entry = { ...input, source: hash, history: [] }
                  for (const { author, date, text, bytes } of input.history) {
                    check(
                      (meeting || date <= today) &&
                        (!item.history.length || date >= item.history.at(-1)!.date),
                      'Check revision dates',
                    )
                    item.history.push({
                      author: 'Imported · ' + author,
                      date,
                      text,
                      file: await attachment(ctx, bytes),
                    })
                  }
                  if (meeting) calendar(item, true)
                  s.items.push(item)
                  count++
                }
                log('Imported ' + count + ' · matched ' + (result.data.length - count))
              },
            ),
        ],
      )
      if (ctx.team) await extendTeam(ctx, s, visible, role, result, calendar)
      return result
    },
  })
}
export const collaboration = [space(false), space(true)]
