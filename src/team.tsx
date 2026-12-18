import { useState, useRef, useEffect, useMemo } from 'react'
import {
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
  Table2,
  Settings2,
  Maximize2,
  Minimize2,
  BellOff,
  Bell,
  Download,
  RefreshCw,
} from 'lucide-react'
import { api, Avatar, download, stamp, useApp } from './common'
import { useResource } from './data'
import type { Workspace } from '../shared/company'
import type { WorkItem, TeamView } from '../shared/team'
import { Chat, Mailbox } from './team-messages'
import { Calendar } from './team-calendar'
import { SheetView } from './team-grid'
import { CommandForm } from './company'
import { TeamContext, useTeam, useRoomDraft } from './team-context'
import { Board, Reports } from './team-work'
import { Pages } from './team-pages'
import { spaceArchive, attachment } from './team-files'
import './team.css'
import './team-tools.css'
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
      <div className="tsPicker">
        <div className="tsKinds">
          {['channels', 'mail'].map((k, i) => (
            <a key={k} className={kind === k ? 'current' : ''} href={'#' + path(k)}>
              {i ? <Mail size={15} /> : <Hash size={15} />}
              {i ? 'Mail & calendar' : 'Channels'}
            </a>
          ))}
        </div>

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
        <button className="btn" onClick={() => toggle(!creating)} aria-expanded={creating}>
          <Plus />
          {mail ? 'New mailbox' : 'New channel'}
        </button>
        <a href={'#company?kind=' + kind + (selected ? '&code=' + selected : '')} className="link">
          <Settings2 size={15} />
          Access &amp; imports
        </a>
      </div>
      {(creating || !selected) && list?.data?.module.start && (
        <section className="stack card pad">
          <h2>{mail ? 'Create a shared mailbox' : 'Start a channel'}</h2>
          <p>
            {mail
              ? 'Share mail, events and files with internal accounts.'
              : 'Chat, write pages and work in Sheets or Budget.'}{' '}
            Give this space a name. Keep the suggested code or enter your own. Invite teammates in People
            after creation.
          </p>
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
  const [expanded, expand] = useState(false)
  const drafts = useMemo(() => new Map<string, unknown>(), [team?.actor, team?.role])
  useEffect(() => {
    if (!expanded) return
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [expanded])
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
    const timer = setInterval(check, tab === 'feed' && !window.harbor && !window.portable ? 2500 : 6000)
    document.addEventListener('visibilitychange', check)
    return () => {
      sequence.current++
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [url, counts, tab])
  if (!team) return <p role="status">{error || 'Opening team space…'}</p>
  const mail = kind === 'mail'
  const guest = team.role === 'Guest'
  const version = team.version
  async function send(action: string, values: Record<string, string> = {}) {
    if (saving.current || error) {
      notify(
        error
          ? 'Reconnect before saving. Your draft is still here.'
          : 'A change is still saving. Try again in a moment.',
        true,
      )
      return false
    }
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
    ...(!guest ? [['grid', 'Sheets', Table2] as const] : []),
    ...(team.canPlan ? [['board', 'Board', Kanban] as const] : []),
    ...(!guest ? [['sheet', 'Budget', Sheet] as const] : []),
    ...(team.canPlan ? [['reports', 'Reports', ChartNoAxesCombined] as const] : []),
    ...(team.members ? [['members', 'People', Users] as const] : []),
  ] as const
  const visible = tabs.some((t) => t[0] === tab) ? tab : 'feed'
  function openPage(id: string) {
    drafts.delete('creating')
    select(id)
    choose('pages')
  }
  return (
    <TeamContext.Provider value={{ team, kind, send, fresh, openPage, drafts }}>
      <section className={'card tsRoom' + (expanded ? ' tsExpanded' : '')}>
        <div className="tsTop">
          <div className="row wrap">
            <span className="tsMark">{mail ? <Mail size={19} /> : <Hash size={19} />}</span>
            <h2>{team.name}</h2>
            <span className="badge blue">{team.role}</span>
          </div>
          <div className="row wrap">
            <small className="tsSignal" data-offline={!!error}>
              {error ? 'Offline' : pending ? 'Saving…' : 'Synced'}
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
            <button
              className="icon"
              title={expanded ? 'Exit focus mode' : 'Focus mode'}
              onClick={() => expand(!expanded)}
            >
              {expanded ? <Minimize2 /> : <Maximize2 />}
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
        <div className="tsBody" data-view={visible} aria-busy={pending} key={team.role}>
          {visible === 'members' ? (
            <Members />
          ) : visible === 'board' ? (
            <Board />
          ) : visible === 'pages' ? (
            <Pages id={page} select={select} />
          ) : visible === 'reports' ? (
            <Reports />
          ) : visible === 'sheet' || visible === 'grid' ? (
            <SheetView key={visible} general={visible === 'grid'} />
          ) : visible === 'calendar' ? (
            <Calendar />
          ) : mail ? (
            <Mailbox />
          ) : (
            <Chat onBoard={() => choose('board')} />
          )}
        </div>
      </section>
    </TeamContext.Provider>
  )
}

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
  const [reply, write] = useRoomDraft('reply:' + item.id, '')
  const [posting, wait] = useState(false)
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
          if (posting || !reply.trim()) return
          wait(true)
          if (await send('reply', { item: item.id, text: reply })) write('')
          wait(false)
        }}
      >
        <textarea
          rows={2}
          value={reply}
          onChange={(e) => write(e.target.value)}
          readOnly={posting}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
          }}
          name="text"
          required
          maxLength={8000}
          aria-label="Team reply"
          placeholder="Reply to the team · hidden from guests"
        />
        <button className="btn thin primary" disabled={posting || !reply.trim()}>
          Reply
        </button>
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
