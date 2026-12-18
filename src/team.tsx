import { useState, useRef, useEffect } from 'react'
import {
  ArrowRight,
  CalendarDays,
  Hash,
  Mail,
  MessageSquareText,
  FileText,
  Kanban,
  Sheet,
  ChartNoAxesCombined,
  Users,
  Plus,
  Send,
  BellOff,
  Bell,
  Download,
  Search,
  RefreshCw,
} from 'lucide-react'
import { api, Avatar, download, Heading, stamp, useApp } from './common'
import { useResource } from './data'
import type { Workspace } from '../shared/company'
import type { WorkItem, TeamView } from '../shared/team'
import { teamSummary } from '../shared/team'
import { CommandForm } from './company'
import { TeamContext, useTeam, localCode } from './team-context'
import { Board, Reports, SheetView } from './team-work'
import { Pages } from './team-pages'
import { spaceArchive, attachment, calendarText } from './team-files'
import './team.css'
import { readMail, mailCopy } from '../shared/team-mail'
import { readWord } from './team-import'

const path = (kind: string, code = '') => 'team?kind=' + kind + (code ? '&code=' + code : '')
export function TeamSpace({ params }: { params: string }) {
  const query = new URLSearchParams(params)
  const kind = query.get('kind') === 'mail' ? 'mail' : 'channels'
  const code = query.get('code') || ''
  const list = useResource<Workspace>('company?kind=' + kind)
  const [creating, toggle] = useState(false)
  const fallback = list?.data?.items[0]?.code
  const selected = code || fallback
  const mail = kind === 'mail'
  return (
    <section className="ts">
      <Heading title="Team space" sub="Keep the conversation, the work and the decision together.">
        <div className="tsKinds">
          {['channels', 'mail'].map((k, i) => (
            <a key={k} className={kind === k ? 'current' : ''} href={'#' + path(k)}>
              {i ? <Mail size={15} /> : <Hash size={15} />}
              {i ? 'Mail & calendar' : 'Channels'}
            </a>
          ))}
        </div>
      </Heading>
      <div className="tsPicker">
        <select
          aria-label={mail ? 'Mailbox' : 'Channel'}
          value={selected || ''}
          onChange={(e) => (location.hash = path(kind, e.target.value))}
        >
          {selected && !list?.data?.items.some((i) => i.code === selected) && (
            <option>{selected}</option>
          )}
          {!selected && <option>{mail ? 'Mailbox' : 'Channels'}</option>}
          {list?.data?.items.map((i) => (
            <option value={i.code} key={i.code}>
              {i.title} · {i.code}
            </option>
          ))}
        </select>
        <button className="btn" onClick={() => toggle(!creating)}>
          <Plus />
          {mail ? 'New mailbox' : 'New channel'}
        </button>
        <a href={'#company?kind=' + kind + (selected ? '&code=' + selected : '')} className="link">
          Access &amp; imports <ArrowRight size={14} />
        </a>
      </div>
      {(creating || !selected) && list?.data?.module.start && (
        <section className="stack card pad">
          <h2>{mail ? 'Create a shared mailbox' : 'Start a channel'}</h2>
          <CommandForm
            kind={kind}
            form={list.data.module.start}
            stale={!!list.refreshing}
            done={(k) => {
              toggle(false)
              location.hash = path(kind, k)
            }}
          />
        </section>
      )}
      {list?.error && <p role="alert">{list.error}</p>}
      {selected && (
        <Room key={kind + selected} kind={kind} code={selected} initialView={query.get('view')} />
      )}
    </section>
  )
}

function Room({ kind, code, initialView }: { kind: string; code: string; initialView: string | null }) {
  const { notify, counts } = useApp()
  const url = 'company?team=1&kind=' + kind + '&code=' + encodeURIComponent(code)
  const [team, display] = useState<TeamView>()
  const [error, fail] = useState('')
  // The visible tab list below still enforces membership and task permissions.
  const [tab, choose] = useState(initialView || 'feed')
  const [page, select] = useState('')
  const [pending, wait] = useState(false)
  const saving = useRef(false)
  const sequence = useRef(0)
  const retry = useRef<{ key: string; token: string } | null>(null)
  async function fresh(): Promise<TeamView> {
    return api(url)
  }
  async function refresh() {
    const id = ++sequence.current
    try {
      const view = await fresh()
      if (id !== sequence.current) return
      display(view)
      fail('')
    } catch (e) {
      if (id === sequence.current) {
        const message = (e as Error).message
        if (/unavailable|denied|sign in|unknown workflow|permission/i.test(message)) display(undefined)
        fail(message)
      }
    }
  }
  useEffect(() => {
    void refresh()
    const check = () => {
      if (!document.hidden && !saving.current) void refresh()
    }
    const timer = setInterval(check, 6000)
    document.addEventListener('visibilitychange', check)
    return () => {
      sequence.current++
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [url, counts])
  if (!team) return <p role="status">{error || 'Opening team space…'}</p>
  const mail = kind === 'mail'
  const guest = team.role === 'Guest'
  const version = team.version
  async function send(action: string, values: Record<string, string> = {}) {
    if (saving.current || error) return false
    const key = JSON.stringify({ kind, code, action, values, version })
    if (retry.current?.key !== key) retry.current = { key, token: crypto.randomUUID() }
    saving.current = true
    wait(true)
    try {
      await api('company?team=1', { kind, code, action, version, values, token: retry.current.token })
      retry.current = null
      await refresh()
      return true
    } catch (e) {
      notify((e as Error).message, true)
      await refresh()
      return false
    } finally {
      saving.current = false
      wait(false)
    }
  }
  const unread: Record<string, number> = {}
  for (const i of team.items) {
    const key = i.type === 'Document' ? 'pages' : i.type === 'Meeting' ? 'calendar' : 'feed'
    unread[key] = (unread[key] || 0) + i.unread
  }
  const tabs = [
    ['feed', mail ? 'Inbox' : 'Discussion', mail ? Mail : MessageSquareText],
    ...(mail ? [['calendar', 'Calendar', CalendarDays] as const] : []),
    ['pages', 'Pages', FileText],
    ...(team.canPlan ? [['board', 'Board', Kanban] as const] : []),
    ...(!guest ? [['sheet', 'Budget', Sheet] as const] : []),
    ...(team.canPlan ? [['reports', 'Reports', ChartNoAxesCombined] as const] : []),
    ...(team.members ? [['members', 'People', Users] as const] : []),
  ] as const
  const visible = tabs.some((t) => t[0] === tab) ? tab : 'feed'
  function openPage(id: string) {
    select(id)
    choose('pages')
  }
  return (
    <TeamContext.Provider value={{ team, kind, send, fresh, openPage }}>
      <section className="card tsRoom">
        <div className="tsTop">
          <div className="row wrap">
            <span className="tsMark">{mail ? <Mail size={19} /> : <Hash size={19} />}</span>
            <h2>{team.name}</h2>
            <span className="badge blue">{team.role}</span>
          </div>
          <div className="row wrap">
            <small className="tsSignal">
              {error ? 'Offline' : pending ? 'Saving…' : 'Synced'} · v{version}
            </small>
            <button className="icon" title="Refresh team space" onClick={refresh}>
              <RefreshCw size={15} />
            </button>
            <button
              className="btn thin"
              disabled={!!error}
              onClick={async () => {
                try {
                  await spaceArchive(kind, await fresh())
                } catch (e) {
                  notify((e as Error).message, true)
                }
              }}
            >
              <Download />
              Export
            </button>
          </div>
        </div>
        <div role="navigation" className="tsTabs" aria-label="Team space views">
          {tabs.map(([id, label, Icon]) => (
            <button key={id} aria-pressed={visible === id} onClick={() => choose(id)}>
              <Icon size={16} />
              {label}
              {!!unread[id] && <b aria-label={unread[id] + ' unread replies'}>{unread[id]}</b>}
            </button>
          ))}
        </div>
        {error && (
          <p className="tsWarn" role="alert">
            {error}. Reconnect before saving. Unsaved edits remain in this tab.
          </p>
        )}
        <div className="tsBody" aria-busy={pending} key={team.role}>
          {visible === 'members' ? (
            <Members />
          ) : visible === 'board' ? (
            <Board />
          ) : visible === 'pages' ? (
            <Pages id={page} select={select} />
          ) : visible === 'reports' ? (
            <Reports />
          ) : visible === 'sheet' ? (
            <SheetView />
          ) : visible === 'calendar' ? (
            <Calendar />
          ) : (
            <Feed onBoard={() => choose('board')} />
          )}
        </div>
      </section>
    </TeamContext.Provider>
  )
}

function Compose({
  type,
  done,
}: {
  type: 'Mail' | 'Message' | 'Document' | 'Meeting'
  done?: (id: string) => void
}) {
  const { team, send } = useTeam()
  const { notify } = useApp()
  const [pending, wait] = useState(false)
  const meeting = type === 'Meeting'
  const [id, setId] = useState(() => localCode())
  return (
    <form
      className="tsComposer"
      onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        const data = new FormData(form)
        const { file, ...values } = Object.fromEntries(data) as Record<string, string | File>
        if (pending) return
        wait(true)
        try {
          if (file instanceof File && file.size) {
            if (file.size > 375000) throw Error('Attachments can be up to 375 KB.')
            const bytes = new Uint8Array(await file.arrayBuffer())
            let binary = ''
            for (let i = 0; i < bytes.length; i += 16000)
              binary += String.fromCharCode(...bytes.subarray(i, i + 16000))
            values.bytes = btoa(binary)
          }
          if (
            await send(meeting ? 'meeting' : 'post', {
              id,
              ...(meeting ? {} : { type }),
              ...(values as Record<string, string>),
            })
          ) {
            form.reset()
            setId(localCode())
            done?.(id)
          }
        } catch (e) {
          notify((e as Error).message, true)
        } finally {
          wait(false)
        }
      }}
    >
      {type === 'Mail' && (
        <label>
          Load plain text email
          <input
            type="file"
            accept=".eml"
            disabled={pending}
            onChange={async (e) => {
              const file = e.target.files?.[0],
                form = e.target.form
              e.target.value = ''
              if (!file || !form) return
              const field = form.elements.namedItem('text') as HTMLTextAreaElement
              const subject = form.elements.namedItem('title') as HTMLInputElement
              wait(true)
              try {
                if (file.size > 64000) throw Error('Choose mail under 64 KB.')
                const draft = await readMail(
                  new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()),
                )
                if (field.value || subject.value)
                  throw Error('Clear the subject and body first to protect your draft.')
                field.value = draft.text
                subject.value = draft.title
                setId(draft.id)
                notify('Review the email before adding it to the shared inbox.')
              } catch (err) {
                notify((err as Error).message, true)
              } finally {
                wait(false)
              }
            }}
          />
          <small>
            Single-part UTF-8 .eml only. No addresses or attachments are copied. The same subject and
            body can be imported once per mailbox.
          </small>
        </label>
      )}
      {type === 'Document' && (
        <label>
          Load Word paragraphs
          <input
            type="file"
            accept=".docx"
            disabled={pending}
            onChange={async (e) => {
              const file = e.target.files?.[0],
                form = e.target.form
              e.target.value = ''
              if (!file || !form) return
              const field = form.elements.namedItem('text') as HTMLTextAreaElement
              if (field.value) return notify('Clear the body first to protect your draft.', true)
              wait(true)
              try {
                const text = await readWord(file)
                if (field.value) throw Error('The draft changed. Your typing was kept.')
                field.value = text
                const title = form.elements.namedItem('title') as HTMLInputElement
                if (!title.value) title.value = file.name.replace(/\.docx$/i, '').slice(0, 180)
                notify('Loaded as text. Review the title and body before creating the page.')
              } catch (err) {
                notify((err as Error).message, true)
              } finally {
                wait(false)
              }
            }}
          />
          <small>
            Imports body paragraphs only, including any typed title and byline. Formatting, headers,
            comments and attachments stay in Word.
          </small>
        </label>
      )}
      <input
        name="title"
        aria-label="Subject"
        required
        maxLength={180}
        placeholder={
          type === 'Document'
            ? 'Page title'
            : meeting
              ? 'Meeting name'
              : type === 'Mail'
                ? 'Subject'
                : 'Start a conversation'
        }
      />
      <textarea
        name="text"
        aria-label="Body"
        required
        maxLength={8000}
        rows={type === 'Document' ? 6 : 2}
        placeholder={
          type === 'Mail'
            ? 'Share an internal message with this mailbox…'
            : type === 'Document'
              ? 'Write your first revision…'
              : 'Add details…'
        }
      />
      {meeting && (
        <div className="row wrap">
          <label>
            First date
            <input type="date" name="date" defaultValue={team.today} required />
          </label>
          <label>
            Weekly occurrences
            <input type="number" name="weeks" defaultValue={1} required min={1} max={52} />
          </label>
        </div>
      )}
      <div className="tsActions">
        <select aria-label="Post visibility" name="audience">
          <option value="Team">Team only</option>
          <option value="Guests">Include guests</option>
        </select>
        {!meeting && (
          <label className="tsAttach">
            Attach file
            <input name="file" type="file" />
          </label>
        )}
        <button className="btn primary" disabled={pending}>
          <Send />
          {meeting
            ? 'Schedule'
            : type === 'Mail'
              ? 'Deliver internally'
              : type === 'Document'
                ? 'Create page'
                : 'Post'}
        </button>
      </div>
    </form>
  )
}
export { Compose }

export function TaskLink({ item }: { item: WorkItem }) {
  const { team, send } = useTeam()
  const { show } = useApp()
  const [creating, open] = useState(false)
  if (item.task)
    return (
      <button className="btn thin tint" onClick={() => show(item.task!.id)}>
        {item.task.id} · {item.task.state}
      </button>
    )
  if (!team.canPlan || !team.canEdit) return null
  if (!creating)
    return (
      <button className="link" onClick={() => open(true)}>
        <Plus size={14} />
        Create task
      </button>
    )
  return (
    <form
      className="tsInline"
      onSubmit={async (e) => {
        e.preventDefault()
        if (
          await send('task', {
            item: item.id,
            title: String(new FormData(e.currentTarget).get('title')),
          })
        )
          open(false)
      }}
    >
      <label>
        Task title · visible outside this space
        <input required name="title" maxLength={180} placeholder="Use a shareable title" />
      </label>
      <button className="btn thin primary">Create task</button>
      <button type="button" className="link" onClick={() => open(false)}>
        Cancel
      </button>
    </form>
  )
}
export function Thread({ item }: { item: WorkItem }) {
  const { team, send } = useTeam()
  if (team.role === 'Guest') return null
  return (
    <div className="tsThread">
      <div className="row wrap">
        <strong>
          {item.replies.length}{' '}
          {item.type === 'Document'
            ? item.replies.length === 1
              ? 'comment'
              : 'comments'
            : item.replies.length === 1
              ? 'reply'
              : 'replies'}
        </strong>
        <button
          className="link"
          onClick={() => send('mute', { item: item.id, mode: item.muted ? 'Resume' : 'Mute' })}
        >
          {item.muted ? <Bell size={14} /> : <BellOff size={14} />}
          {item.muted ? 'Unmute' : 'Mute'}
        </button>
        {item.unread > 0 && (
          <button
            className="link"
            onClick={() => send('seen', { item: item.id, count: String(item.replies.length) })}
          >
            Mark {item.unread} read
          </button>
        )}
      </div>
      {item.replies.map((r, i) => (
        <div className="tsReply" key={i}>
          <Avatar name={r.author} />
          <div>
            <strong>{r.author}</strong> <small>{stamp(r.at)}</small>
            <p>{r.text}</p>
          </div>
        </div>
      ))}
      <form
        className="tsInline"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget
          if (await send('reply', { item: item.id, text: String(new FormData(form).get('text')) }))
            form.reset()
        }}
      >
        <input
          name="text"
          required
          maxLength={8000}
          aria-label="Team reply"
          placeholder="Reply to the team · hidden from guests"
        />
        <button className="btn thin">Reply</button>
      </form>
    </div>
  )
}

export function FileLink({ hash }: { hash?: string }) {
  const { kind, team, fresh } = useTeam()
  const { notify } = useApp()
  if (!hash) return null
  return (
    <button
      className="link"
      onClick={async () => {
        try {
          const view = await fresh()
          if (!view.items.some((i) => i.history.some((r) => r.file === hash)))
            throw Error('Attachment unavailable')
          download(
            hash.slice(0, 16) + '.bin',
            await attachment(kind, team.code, hash),
            'application/octet-stream',
          )
        } catch (e) {
          notify((e as Error).message, true)
        }
      }}
    >
      <Download size={15} />
      Attachment
    </button>
  )
}

function Feed({ onBoard }: { onBoard: () => void }) {
  const { team, kind, send, openPage, fresh } = useTeam()
  const { notify } = useApp()
  const [query, search] = useState('')
  const [folder, move] = useState('Inbox')
  const [compose, toggle] = useState(false)
  const mail = kind === 'mail'
  const { work, done, open } = teamSummary(team, team.active)
  const entries = team.items
    .filter(
      (i) =>
        (mail ? i.type === 'Mail' && i.folder === folder : i.type === 'Message') &&
        [i.title, i.history.at(-1)!.text, ...i.replies.map((r) => r.text)]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .reverse()
  const docs = team.items.filter((i) => i.type === 'Document')
  return (
    <div className="tsSplit">
      <section className="stack">
        <div className="tsLine">
          <div className="filter row">
            <Search size={15} />
            <input
              type="search"
              placeholder="Search messages and replies"
              aria-label="Search messages"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          {team.canEdit && (
            <button className="btn primary" onClick={() => toggle(!compose)}>
              <Plus />
              {mail ? 'Compose' : 'New message'}
            </button>
          )}
        </div>
        {mail && (
          <>
            <div className="row wrap">
              {['Inbox', 'Follow up', 'Archive'].map((name) => (
                <button
                  key={name}
                  className={'btn thin ' + (folder === name ? 'tint' : '')}
                  onClick={() => move(name)}
                >
                  {name} · {team.items.filter((i) => i.folder === name).length}
                  {team.items.some((i) => i.folder === name && i.unread > 0) && ' · unread'}
                </button>
              ))}
            </div>
            <small>Internal mailbox only. No mail leaves this installation.</small>
          </>
        )}
        {compose && (
          <Compose
            type={mail ? 'Mail' : 'Message'}
            done={() => {
              toggle(false)
              move('Inbox')
              search('')
            }}
          />
        )}
        {!entries.length && (
          <p className="tsEmpty">{query ? 'No matching conversations.' : 'No messages here yet.'}</p>
        )}
        {entries.map((i) => {
          const r = i.history.at(-1)!
          return (
            <article className="tsPost" key={i.id}>
              <div className="tsLine">
                <div className="row">
                  <Avatar name={r.author} />
                  <div>
                    <strong>{r.author}</strong>
                    <br />
                    <small>{r.date}</small>
                  </div>
                </div>
                <span className="badge blue">
                  {i.audience === 'Guests' ? 'Shared with guests' : 'Team only'}
                </span>
              </div>
              <h2>{i.title}</h2>
              <p>{r.text}</p>
              <div className="row wrap">
                <TaskLink item={i} />
                <FileLink hash={r.file} />
                {mail && (
                  <button
                    className="link"
                    onClick={async () => {
                      try {
                        const current = (await fresh()).items.find((m) => m.id === i.id)
                        if (!current || current.type !== 'Mail') throw Error('Message unavailable')
                        download(
                          i.id + '.eml',
                          mailCopy(current.title, current.history.at(-1)!.text),
                          'message/rfc822',
                        )
                      } catch (e) {
                        notify((e as Error).message, true)
                      }
                    }}
                  >
                    Email text copy
                  </button>
                )}
                {mail && team.canEdit && (
                  <select
                    aria-label={'Folder for ' + i.title}
                    value={i.folder}
                    onChange={(e) => send('fileMail', { item: i.id, folder: e.target.value })}
                  >
                    {['Inbox', 'Follow up', 'Archive'].map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                )}
              </div>
              {mail && team.role !== 'Guest' && (
                <div className="row wrap">
                  {i.acknowledged ? (
                    <small>Receipt confirmed</small>
                  ) : (
                    <button className="link" onClick={() => send('ackMail', { item: i.id })}>
                      Confirm receipt
                    </button>
                  )}
                  {i.receipts?.map((receipt) => (
                    <small key={receipt.name}>
                      {receipt.name} · {stamp(receipt.at)}
                    </small>
                  ))}
                </div>
              )}
              <Thread item={i} />
            </article>
          )
        })}
      </section>
      <div className="tsAside">
        {team.canPlan && (
          <div className="tsSummary">
            <h5>{team.active?.name || 'Follow-ups'}</h5>
            <strong>
              {done.length} of {work.length} complete
            </strong>
            <progress value={done.length} max={work.length || 1} />
            {open.slice(0, 4).map((t) => (
              <div className="tsTaskName" key={t.id}>
                {t.title}
              </div>
            ))}
            <button className="link" onClick={onBoard}>
              Open board <ArrowRight size={14} />
            </button>
          </div>
        )}
        <h5>Shared pages</h5>
        {docs
          .slice(-5)
          .reverse()
          .map((d) => (
            <button className="tsPageLink" key={d.id} onClick={() => openPage(d.id)}>
              <FileText size={17} />
              {d.title}
            </button>
          ))}
        {!docs.length && <small>No pages yet.</small>}
        <hr />
        <small>Owned by {team.owner}</small>
      </div>
    </div>
  )
}

function Calendar() {
  const { team, send, fresh } = useTeam()
  const { notify } = useApp()
  const [create, toggle] = useState(false)
  const events = team.items
    .filter((i) => i.type === 'Meeting')
    .sort((a, b) => (a.startsOn || a.history[0].date).localeCompare(b.startsOn || b.history[0].date))
  return (
    <section className="stack">
      <div className="tsLine">
        <h2>Shared calendar</h2>
        {team.canEdit && (
          <button className="btn primary" onClick={() => toggle(!create)}>
            New meeting
          </button>
        )}
      </div>
      {create && <Compose type="Meeting" done={() => toggle(false)} />}
      {!events.length && <p>No meetings yet.</p>}
      {events.map((i) => (
        <article className="tsPost" key={i.id}>
          <div className="tsLine">
            <h2>{i.title}</h2>
            <button
              className="link"
              onClick={async () => {
                try {
                  const current = (await fresh()).items.find((m) => m.id === i.id)
                  if (!current) throw Error('Meeting unavailable')
                  download(i.id + '.ics', calendarText(current, team.code), 'text/calendar')
                } catch (e) {
                  notify((e as Error).message, true)
                }
              }}
            >
              <Download size={15} />
              Calendar file
            </button>
          </div>
          <p>{i.history.at(-1)!.text}</p>
          <div className="tsDates">{i.calendar}</div>
          <FileLink hash={i.history.at(-1)?.file} />
          {team.role !== 'Guest' && (
            <div className="row wrap">
              {['Accepted', 'Tentative', 'Declined'].map((r) => (
                <button
                  key={r}
                  className={
                    'btn thin ' +
                    (i.responses?.some((a) => a.name === team.actor && a.response === r) ? 'tint' : '')
                  }
                  onClick={() => send('rsvp', { item: i.id, response: r })}
                >
                  {r} · {i.responses?.filter((a) => a.response === r).length}
                </button>
              ))}
            </div>
          )}
          {team.canEdit && (
            <details>
              <summary>Move or cancel a date</summary>
              <form
                className="tsInline"
                onSubmit={async (e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  if (
                    await send('move', {
                      item: i.id,
                      ...(Object.fromEntries(new FormData(form)) as Record<string, string>),
                    })
                  )
                    form.reset()
                }}
              >
                <label>
                  Original date
                  <input type="date" name="occurrence" required />
                </label>
                <label>
                  New date · blank cancels
                  <input type="date" name="moved" />
                </label>
                <button className="btn thin">Update series</button>
              </form>
            </details>
          )}
          <TaskLink item={i} />
          <Thread item={i} />
        </article>
      ))}
    </section>
  )
}

function Members() {
  const { team, send } = useTeam()
  const { directory } = useApp()
  return (
    <div className="stack">
      <h2>People with access</h2>
      <p>
        Delegates can edit. Readers can reply and suggest changes. Guests see the latest version of
        explicitly shared items. Team replies, suggestions, reports and budgets stay private.
      </p>
      <div className="row">
        <Avatar name={team.owner} />
        {team.owner}
        <span className="badge blue">Owner</span>
      </div>
      {team.members?.map((m) => (
        <div key={m.name} className="row wrap">
          <Avatar name={m.name} />
          <strong>{m.name}</strong>
          <span className="badge">{m.role}</span>
          <button className="link" onClick={() => send('revoke', { name: m.name })}>
            Remove access
          </button>
        </div>
      ))}
      <form
        className="tsInline"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget
          if (await send('delegate', Object.fromEntries(new FormData(form)) as Record<string, string>))
            form.reset()
        }}
      >
        <label>
          Account
          <input list="tsPeople" required name="name" maxLength={180} placeholder="Internal account" />
        </label>
        <datalist id="tsPeople">
          {directory
            .filter((m) => !m.external && m.name !== team.owner)
            .map((m) => (
              <option key={m.name}>{m.name}</option>
            ))}
        </datalist>
        <label>
          Role
          <select name="role">
            <option>Reader</option>
            <option>Delegate</option>
            <option>Guest</option>
          </select>
        </label>
        <button className="btn primary">Grant or update</button>
      </form>
    </div>
  )
}
