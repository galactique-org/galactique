import type { Space, Entry } from './collaboration.ts'
import type { Context, Panel } from './core.ts'
import { act, check, f, select, integer, ref, date, qty, dayDiff, month } from './core.ts'
import { mayWork } from '../../shared/model.ts'
import type { WorkItem, Ticket, RSVP, Report } from '../../shared/team.ts'
import { monthlyTasks } from '../../shared/team.ts'
import { backlog } from '../../shared/backlog.ts'
import { checkedDocument } from '../../shared/team-document.ts'
import { worksheet } from '../../shared/team-sheet.ts'
import { budget } from '../../shared/team-sheet.ts'
import { fingerprint } from '../../shared/staging.ts'

export const pageFormat = { ...f('rich', 'Page formatting', 'notes'), optional: true, maxLength: 128000 }
export function readFormat(v: Record<string, string>) {
  try {
    return checkedDocument(v.text, v.rich)
  } catch {
    check(false, 'Check the page formatting and text.')
  }
}

export async function attest(
  month: string,
  metric: string,
  by: string,
  tasks: string[],
  at = Date.now(),
): Promise<Report> {
  const record = { month, metric, by, tasks, at }
  return { ...record, hash: await fingerprint(record) }
}
// Build a projection from the visible items each time, including on command
// submission. Never return the saved workspace document or the task catalogue.
export async function extendTeam(
  ctx: Context,
  s: Space,
  visible: Entry[],
  role: string,
  p: Panel,
  calendar: (item: Entry) => string,
) {
  const { app, actor, today } = ctx
  const guest = role === 'Guest',
    owner = role === 'Owner',
    edit = owner || role === 'Delegate'
  const plans = !guest && mayWork(app.schema('task'), app.user)
  const links = plans ? visible.flatMap((i) => (i.task ? [i.task] : [])) : []
  await app.hydrate(links)
  const tasks = new Map<string, Ticket>()
  for (const r of app.items) {
    if (r.table === 'task' && links.includes(r.id) && app.readable(r)) {
      const { id, title, owner, state, ended, version } = r
      tasks.set(id, { id, title, owner, state, ended, version })
    }
  }
  const imported = new Map(
    visible.flatMap((i) =>
      i.backlog && i.task && tasks.has(i.task) ? [[i.backlog.key, tasks.get(i.task)!] as const] : [],
    ),
  )
  for (const entry of visible) {
    const source = entry.backlog
    if (!source) continue
    const ticket = imported.get(source.key)
    if (!ticket) continue
    const prerequisites = source.requires.flatMap((key) => {
      const prior = imported.get(key)
      return prior ? [{ key, task: prior.id, done: prior.state === 'Completed' }] : []
    })
    ticket.backlog = {
      key: source.key,
      position: source.position,
      page: entry.type === 'Document' ? entry.id : undefined,
      prerequisites,
      unavailable: source.requires.length - prerequisites.length,
      signature: owner ? source.signature : undefined,
    }
  }
  const items: WorkItem[] = visible.map((item) => {
    const { id, title, audience, type, history } = item
    const muted = !!item.mutes?.includes(actor)
    const replies = guest ? [] : item.replies || []
    const count = item.seen?.find((m) => m.name === actor)?.count || 0
    const task = item.task ? tasks.get(item.task) : undefined
    const decisionFor = item.decisionFor && tasks.has(item.decisionFor) ? item.decisionFor : undefined
    return {
      id,
      title,
      type,
      audience,
      task,
      decisionFor,
      history: !guest && type === 'Document' ? history : [history.at(-1)!],
      reactions: guest ? undefined : item.reactions,
      muted,
      replies,
      unread: muted ? 0 : replies.slice(count).filter((r) => r.author !== actor).length,
      proposals: guest ? [] : item.proposals || [],
      ...(type === 'Meeting'
        ? {
            startsOn: item.history[0].date,
            calendar: calendar(item),
            meetingVersion: edit ? item.history.length : undefined,
            startTime: item.startTime,
            endTime: item.endTime,
            weeks: item.weeks,
            exceptions: item.exceptions,
            responses: guest ? undefined : item.responses || [],
          }
        : {}),
      ...(type === 'Mail'
        ? {
            folder: item.folder || 'Inbox',
            acknowledged: !guest && !!item.receipts?.some((r) => r.name === actor),
            receipts: edit ? item.receipts || [] : undefined,
          }
        : {}),
    }
  })
  const metric = s.metric || 'Completed follow-ups'
  const allowed = (ids: string[]) => ids.every((id) => tasks.has(id))
  const current = s.sheets?.at(-1)
  p.team = {
    name: s.name,
    actor,
    owner: s.owner,
    role,
    code: ctx.code,
    today,
    items,
    canEdit: edit,
    canPlan: plans,
    ...(owner ? { members: s.members } : {}),
    ...(!guest
      ? {
          worksheet: s.worksheet,
          budget: current ? budget(current.rows) : undefined,
          sheetVersion: s.sheets?.length || 0,
        }
      : {}),
    ...(plans
      ? {
          metric,
          schedule: !!s.schedule,
          active: s.active && { ...s.active, tasks: s.active.tasks.filter((id) => tasks.has(id)) },
          reviews: (s.reviews || []).filter((r) => allowed(r.tasks)),
          reports: (s.reports || []).filter((r) => allowed(r.tasks)),
        }
      : {}),
  }
  if (guest) return
  const list = (entries: Entry[]) =>
    select(
      'item',
      'Item',
      entries.map((i) => [i.id, i.title]),
    )
  const itemBy = (id: string) => visible.find((i) => i.id === id)!
  const text = f('text', 'Text', 'notes')
  const base = integer('base', 'Base revision')
  const now = () => Date.now()
  if (visible.length) {
    p.actions.push(
      act('reply', 'Reply', [list(visible), text], (v) => {
        const item = itemBy(v.item)
        ;(item.replies ??= []).push({ author: actor, at: now(), text: v.text })
      }),
      act(
        'mute',
        'Mute thread',
        [list(visible), select('mode', 'Notifications', ['Mute', 'Resume'])],
        (v) => {
          const item = itemBy(v.item)
          item.mutes = (item.mutes || []).filter((name) => name !== actor)
          if (v.mode === 'Mute') item.mutes.push(actor)
        },
      ),
      act('seen', 'Mark read', [list(visible), integer('count', 'Seen replies')], (v) => {
        const item = itemBy(v.item)
        check(+v.count <= (item.replies?.length || 0), 'Choose an existing reply')
        item.seen = [
          ...(item.seen || []).filter((m) => m.name !== actor),
          { name: actor, count: +v.count },
        ]
      }),
    )
  }
  const messages = visible.filter((i) => i.type === 'Message')
  if (messages.length)
    p.actions.push(
      act(
        'react',
        'React to message',
        [list(messages), select('symbol', 'Reaction', ['👍', '❤️', '🎉', '👀', '✅'])],
        (v) => {
          const item = itemBy(v.item)
          const current = item.reactions || []
          const remaining = current.filter((r) => r.name !== actor || r.symbol !== v.symbol)
          if (remaining.length === current.length) remaining.push({ name: actor, symbol: v.symbol })
          item.reactions = remaining
        },
      ),
    )
  const docs = visible.filter((i) => i.type === 'Document')
  if (docs.length) {
    p.actions.push(
      act('propose', 'Suggest a change', [list(docs), base, text, pageFormat], (v) => {
        const item = itemBy(v.item)
        check(qty(v.base) === item.history.length, 'Page changed. Compare the latest revision.', 409)
        ;(item.proposals ??= []).push({
          author: actor,
          at: now(),
          base: +v.base,
          rich: readFormat(v),
          text: v.text,
          id: crypto.randomUUID(),
        })
      }),
    )
    if (edit) {
      function revise(item: Entry, n: number, text: string, file?: string, rich?: string) {
        check(item.history.length === n, 'Page changed. Compare the latest revision.', 409)
        item.history.push({ author: actor, date: today, text, file, rich })
      }
      p.actions.push(
        act('publish', 'Publish revision', [list(docs), base, text, pageFormat], (v) => {
          const item = itemBy(v.item)
          revise(item, qty(v.base), v.text, item.history.at(-1)!.file, readFormat(v))
        }),
        act('restore', 'Restore revision', [list(docs), base, integer('revision', 'Revision')], (v) => {
          const item = itemBy(v.item),
            rev = item.history[qty(v.revision) - 1]
          check(rev, 'Choose an existing revision')
          revise(item, qty(v.base), rev.text, rev.file, rev.rich)
        }),
        act(
          'review',
          'Review suggestion',
          [list(docs), f('id', 'Suggestion'), select('choice', 'Decision', ['Accept', 'Dismiss'])],
          (v) => {
            const item = itemBy(v.item),
              proposal = item.proposals?.find((r) => r.id === v.id)
            check(proposal, 'Suggestion already reviewed', 409)
            if (v.choice === 'Accept')
              revise(item, proposal.base, proposal.text, item.history.at(-1)!.file, proposal.rich)
            item.proposals = item.proposals!.filter((r) => r !== proposal)
          },
        ),
      )
    }
  }
  const meetings = visible.filter((i) => i.type === 'Meeting')
  if (meetings.length)
    p.actions.push(
      act(
        'rsvp',
        'Respond',
        [list(meetings), select('response', 'Response', ['Accepted', 'Tentative', 'Declined'])],
        (v) => {
          const item = itemBy(v.item)
          item.responses = [
            ...(item.responses || []).filter((r) => r.name !== actor),
            { name: actor, response: v.response as RSVP },
          ]
        },
      ),
    )
  const mail = visible.filter((i) => i.type === 'Mail')
  const unconfirmed = mail.filter((i) => !i.receipts?.some((r) => r.name === actor))
  if (unconfirmed.length)
    p.actions.push(
      act('ackMail', 'Acknowledge mail', [list(unconfirmed)], (v) => {
        const item = itemBy(v.item)
        ;(item.receipts ??= []).push({ name: actor, at: now() })
      }),
    )
  if (!edit) return
  if (mail.length)
    p.actions.push(
      act(
        'fileMail',
        'Move mail',
        [list(mail), select('folder', 'Folder', ['Inbox', 'Follow up', 'Archive'])],
        (v) => {
          itemBy(v.item).folder = v.folder
        },
      ),
    )
  p.actions.push(
    act(
      'worksheet',
      'Save worksheet',
      [{ ...f('cells', 'Cells', 'notes'), maxLength: 64000 }, base],
      (v) => {
        check(
          +v.base === (s.worksheet?.version || 0),
          'The worksheet changed. Check the latest values.',
          409,
        )
        try {
          const { cells } = worksheet(JSON.parse(v.cells))
          s.worksheet = { cells, version: +v.base + 1 }
        } catch (e) {
          check(false, e instanceof Error ? e.message : 'Check the worksheet')
        }
      },
    ),
    act('sheet', 'Save budget', [f('rows', 'Rows', 'notes'), base], (v) => {
      check(+v.base === (s.sheets?.length || 0), 'The budget changed. Check the latest values.', 409)
      try {
        const { rows } = budget(JSON.parse(v.rows))
        ;(s.sheets ??= []).push({ at: now(), by: actor, rows })
      } catch (e) {
        check(false, e instanceof Error ? e.message : 'Check the sheet')
      }
    }),
  )
  if (!plans) return
  if (owner && ctx.kind === 'channels') {
    p.actions.push(
      act(
        'backlog',
        'Import reviewed backlog',
        [f('csv', 'Backlog CSV', 'notes'), f('digest', 'Reviewed checksum')],
        async (v) => {
          let rows: ReturnType<typeof backlog>
          try {
            rows = backlog(v.csv)
          } catch (err) {
            check(false, (err as Error).message)
          }
          check(v.digest === (await fingerprint(rows)), 'Review this file again.', 409)
          const additions = []
          let position = s.items.filter((i) => i.backlog).length
          for (const [idx, row] of rows.entries()) {
            const id = 'ISSUE-' + row.key
            const signature = await fingerprint([idx, row])
            const existing = s.items.find((item) => item.id === id)
            if (existing) {
              check(
                existing.backlog?.signature === signature && imported.has(row.key),
                'Conflict or unavailable issue ' + row.key + '. Check the original import.',
                409,
              )
              continue
            }
            additions.push({ id, row, signature })
          }
          for (const { id, row, signature } of additions) {
            // Only the reviewed summary crosses the channel boundary. No inferred
            // editor, historical status, attachment, or permission is imported.
            const task = await app.create('task', { title: row.summary })
            s.items.push({
              id,
              title: row.title || row.key + ' · ' + row.summary,
              type: row.title ? 'Document' : 'Message',
              audience: 'Team',
              task: task.id,
              history: [{ text: row.body || row.summary, author: actor, date: today }],
              backlog: { key: row.key, requires: row.requires, signature, position: ++position },
            })
          }
          if (additions.length)
            s.log.push(
              today + ' · ' + actor + ' · Imported ' + additions.length + ' open tasks · ' + v.digest,
            )
        },
      ),
    )
  }
  const ticket = select('task', 'Task', Array.from(tasks.keys()))
  if (tasks.size) {
    p.actions.push(
      act(
        'advance',
        'Advance task',
        [
          ticket,
          integer('version', 'Task revision'),
          select('to', 'State', ['In progress', 'Completed']),
        ],
        async (v) => {
          const task = tasks.get(v.task)!
          check(
            !task.backlog?.unavailable && !task.backlog?.prerequisites.some((p) => !p.done),
            'Review unfinished or unavailable prerequisites.',
            409,
          )
          check(
            !task.ended && v.to === (task.state === 'New' ? 'In progress' : 'Completed'),
            'Refresh the task',
            409,
          )
          await app.mutate(task.id, { version: qty(v.version), to: v.to })
        },
      ),
      act(
        'decision',
        'Publish decision',
        [ticket, ref('id', 'Page code'), f('title', 'Title'), text],
        (v) => {
          check(!s.items.some((i) => i.id === v.id), 'Item code already used', 409)
          // The published page may have a broader audience. Only its explicit
          // title and body are shared. The task reference is filtered on every read.
          s.items.push({
            id: v.id,
            type: 'Document',
            title: v.title,
            audience: 'Team',
            decisionFor: v.task,
            history: [{ author: actor, date: today, text: v.text }],
          })
        },
      ),
    )
  }
  if (s.active) {
    const active = s.active
    if (!active.tasks.some((id) => tasks.has(id)))
      p.actions.push(
        act('cancelSprint', 'Cancel empty sprint', [], () => {
          check(owner || !active.tasks.length, 'Ask the owner to review unavailable work.', 403)
          delete s.active
        }),
      )
    if (tasks.size)
      p.actions.push(
        act('plan', 'Change scope', [ticket, select('scope', 'Scope', ['Add', 'Remove'])], (v) => {
          const had = active.tasks.includes(v.task)
          check(had === (v.scope === 'Remove'), 'Sprint scope changed', 409)
          if (had) active.tasks = active.tasks.filter((id) => id !== v.task)
          else {
            check(!tasks.get(v.task)!.ended, 'Choose an open task')
            active.tasks.push(v.task)
          }
        }),
      )
    p.actions.push(
      act('closeSprint', 'Close sprint', [], async () => {
        const ids = active.tasks.filter((id) => tasks.has(id))
        check(ids.length, 'Add at least one visible task')
        const done = ids.filter((id) => tasks.get(id)!.state === 'Completed')
        const carried = ids.filter((id) => !tasks.get(id)!.ended)
        ;(s.reviews ??= []).push({ ...active, tasks: ids, at: now(), done, carried })
        delete s.active
      }),
    )
  } else {
    p.actions.push(
      act(
        'sprint',
        'Start sprint',
        [f('name', 'Sprint name'), date('start', 'Start'), date('end', 'End')],
        (v) => {
          const span = dayDiff(v.start, v.end)
          check(span >= 0 && span <= 90, 'Choose an end date within 90 days of the start')
          const carried = s.reviews?.at(-1)?.carried || []
          s.active = {
            name: v.name,
            start: v.start,
            end: v.end,
            tasks: carried.filter((id) => tasks.has(id) && !tasks.get(id)!.ended),
          }
        },
      ),
    )
  }
  if (owner) {
    p.actions.push(
      act(
        'metric',
        'Define metric',
        [f('name', 'Metric name'), select('schedule', 'Monthly review', ['On', 'Off'])],
        (v) => {
          s.metric = v.name
          if (!s.schedule && v.schedule === 'On') {
            const d = new Date(today)
            s.lastReviewMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1))
              .toISOString()
              .slice(0, 7)
          }
          s.schedule = v.schedule === 'On'
        },
      ),
      act(
        'attest',
        'Sign off monthly result',
        [month('month', 'Month'), f('digest', 'Report digest')],
        async (v) => {
          check(v.month <= today.slice(0, 7), 'Choose this month or earlier')
          const ids = monthlyTasks(items, v.month)
          check(
            v.digest === (await fingerprint([v.month, metric, ids])),
            'The result changed. Refresh to review.',
            409,
          )
          ;(s.reports ??= []).push(await attest(v.month, metric, actor, ids))
        },
      ),
    )
  }
}
