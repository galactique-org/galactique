import { useState, useEffect, useRef } from 'react'
import { ArrowUpRight, MessageCircle, Send, Plus, RefreshCw } from 'lucide-react'
import { api, Heading, Empty, useApp, elapsed, stamp } from './common'
import { useData } from './data'
import type { Support } from '../server/support'
import { mayWork } from '../shared/model'

type Room = Awaited<ReturnType<Support['transcript']>>
type List = Awaited<ReturnType<Support['list']>>
type Load = {
  entity: string
  assignee: string
  active: number
  finished: number
  response: number | null
  score: number | null
}

function useLive<T>(path: string) {
  const { counts } = useApp()
  const [result, set] = useState<{ path: string; value?: T; error?: string }>()
  const [v, refresh] = useState(0)
  useEffect(() => {
    if (!path) return
    let live = true
    let timer = 0
    async function pull() {
      try {
        const value = await api(path)
        if (live) set({ path, value })
      } catch {
        if (live) set({ path, error: 'Conversation unavailable. Refresh or return to the queue.' })
      } finally {
        if (live) timer = window.setTimeout(pull, document.hidden ? 30000 : 4000)
      }
    }
    pull()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [path, counts, v])
  return {
    data: result?.path === path ? result.value : undefined,
    error: result?.path === path ? result.error : undefined,
    refresh: () => refresh((v) => v + 1),
  }
}
export function StartChat({ prompt = '', answer = '' }: { prompt?: string; answer?: string }) {
  const { user, busy, save, go } = useApp()
  const [title, name] = useState(prompt.slice(0, 120)),
    [message, write] = useState(prompt.slice(0, 2000))
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const result = await save('support', { title, message, fromAgent: !!prompt }, 'Sent to support')
        if (result) go('support/' + result.id)
      }}
    >
      <label>
        Subject
        <input value={title} onChange={(e) => name(e.target.value)} required maxLength={180} />
      </label>
      <label>
        Message to support
        <textarea
          rows={4}
          required
          maxLength={2000}
          value={message}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      {answer && (
        <button
          type="button"
          className="link"
          onClick={() => write((message + '\n\nAgent response\n' + answer).slice(0, 2000))}
        >
          Include last agent response
        </button>
      )}
      <p>
        Review before sending. Only the text above goes to{' '}
        {user.external?.kind === 'consumer'
          ? 'Customer support as a personal case'
          : user.external
            ? 'Customer support as a case, visible to your account administrators'
            : 'the service desk as an incident'}
        . Leave out passwords and private details.
      </p>
      <div>
        <button className="btn primary" disabled={busy || !message.trim() || !title.trim()}>
          <Send />
          Send to support
        </button>
      </div>
    </form>
  )
}
export function Handoff({ prompt, answer }: { prompt: string; answer: string }) {
  const [open, set] = useState(false)
  return (
    <section className="handoff">
      <button className="link row" aria-expanded={open} onClick={() => set(!open)}>
        <MessageCircle size={16} />
        {open ? 'Cancel handoff' : 'Talk to a person'}
      </button>
      {open && <StartChat prompt={prompt} answer={answer} />}
    </section>
  )
}
function Capacity() {
  const { user, busy, byKey, save, notify } = useApp()
  const live = useLive<Awaited<ReturnType<Support['availability']>>>('support/capacity')
  const [amount, set] = useState(2)
  return (
    <div className="opsFocus stack">
      <div className="appLine">
        <h2>Automatic assignment</h2>
        <label className="row">
          My capacity
          <select aria-label="My capacity" value={amount} onChange={(e) => set(+e.target.value)}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <p>
        Set your availability per queue for an hour. Route next assigns the oldest waiting chat to the
        available agent with the lowest share of capacity in use.
      </p>
      {['incident', 'case']
        .filter((k) => byKey[k] && mayWork(byKey[k], user))
        .map((table) => {
          const rows = live.data?.filter((x) => x.table === table) || []
          const me = rows.find((x) => x.name === user.name)
          return (
            <div className="stack" key={table}>
              <div className="appLine">
                <b>{table === 'incident' ? 'IT service desk' : 'Customer service'}</b>
                <div className="row wrap">
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() =>
                      save(
                        'support/capacity',
                        { table, capacity: me ? 0 : amount },
                        me ? 'Availability paused' : 'Available for an hour',
                      )
                    }
                  >
                    {me ? 'Pause' : 'Go available'}
                  </button>
                  <button
                    className="btn tint"
                    disabled={busy || !rows.some((x) => x.capacity > x.active)}
                    onClick={async () => {
                      const result = await save('support/route', { table }, '')
                      if (result) notify(result.id + ' assigned to ' + result.owner)
                    }}
                  >
                    Route next
                  </button>
                </div>
              </div>
              {rows.map((row) => (
                <div key={row.name} className="between">
                  <span>
                    {row.name} · until {stamp(row.until)}
                  </span>
                  <b>
                    {row.active} / {row.capacity}
                  </b>
                </div>
              ))}
            </div>
          )
        })}
    </div>
  )
}
export function SupportPage({ id }: { id?: string }) {
  const { user, byKey, show, busy, save } = useApp()
  const desk = ['incident', 'case'].some((k) => byKey[k] && mayWork(byKey[k], user))
  const [mode, select] = useState(desk ? 'waiting' : 'personal')
  const [offset, turn] = useState(0)
  const [message, write] = useState('')
  const path = id && /^[A-Z]{2,8}[0-9]+$/.test(id) ? 'support/' + id : ''
  const room = useLive<Room>(path)
  const list = useLive<List>(
    !id && mode !== 'workload' ? 'support?mode=' + mode + '&offset=' + offset : '',
  )
  const load = useData<Load[]>(!id && mode === 'workload' ? 'support/workload' : '')
  const r = room.data
  const stream = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (stream.current) stream.current.scrollTop = stream.current.scrollHeight
  }, [r?.messages.at(-1)?.id])
  const action = async (action: string, score?: number) => {
    if (!r) return
    const result = await save(
      'support/' + r.id,
      { action, score, message: action === 'send' ? message : undefined, version: r.version },
      action === 'rate' ? 'Feedback sent' : '',
    )
    if (result) write('')
    room.refresh()
  }
  if (id)
    return (
      <div className="chatPage">
        <a href="#support" className="link">
          ← Support conversations
        </a>
        <section className="card pad stack">
          {id === 'new' ? (
            <>
              <h1>Start a support chat</h1>
              <StartChat />
            </>
          ) : r ? (
            <>
              <div className="appLine">
                <div>
                  <small>
                    {r.label} · {r.requester}
                  </small>
                  <h2>{r.title}</h2>
                </div>
                <button className="link" onClick={() => show(r.id)}>
                  {r.id} <ArrowUpRight size={14} />
                </button>
              </div>
              {r.chat?.source === 'Agent' && (
                <small>Started from the agent · Reviewed message shared</small>
              )}
              <div ref={stream} className="chatLog" role="log" aria-label="Conversation">
                {r.earlier && <p>Earlier messages are in record activity.</p>}
                {r.messages.map((line) => (
                  <div className={line.mine ? 'mine' : ''} key={line.id}>
                    <b>{line.actor}</b>
                    <p>{line.text}</p>
                    <small>{stamp(line.at)}</small>
                  </div>
                ))}
              </div>
              {r.ended ? (
                <>
                  <b>Conversation ended</b>
                  {r.own && !r.chat?.score ? (
                    <div className="row wrap">
                      Rate the support you received{' '}
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          className="btn"
                          key={n}
                          disabled={busy}
                          onClick={() => action('rate', n)}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  ) : r.chat?.score ? (
                    <p>Rating · {r.chat.score} / 5</p>
                  ) : null}
                </>
              ) : r.own || r.assigned ? (
                <>
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      e.preventDefault()
                      action('send')
                    }}
                  >
                    <textarea
                      rows={2}
                      aria-label="Chat message"
                      placeholder="Write a public message…"
                      maxLength={2000}
                      value={message}
                      onChange={(e) => write(e.target.value)}
                    />
                    <div className="row wrap">
                      <button className="btn primary" disabled={busy || !message.trim()}>
                        <Send />
                        Send message
                      </button>
                      {r.assigned && !r.own && (
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() => action('leave')}
                        >
                          Return to queue
                        </button>
                      )}
                      <button
                        type="button"
                        className="link"
                        disabled={busy}
                        onClick={() => action('end')}
                      >
                        End chat
                      </button>
                    </div>
                  </form>
                  <small>
                    Updates every few seconds. Ending this chat keeps the service record open.
                  </small>
                </>
              ) : !r.owner && r.staff ? (
                <button className="btn primary" disabled={busy} onClick={() => action('claim')}>
                  Take chat
                </button>
              ) : (
                <small>Only the assigned agent and requester can reply.</small>
              )}
            </>
          ) : (
            <p>{room.error || (!path ? 'Unknown conversation' : 'Opening conversation…')}</p>
          )}
        </section>
      </div>
    )
  return (
    <>
      <Heading
        title="Support conversations"
        sub={
          desk
            ? 'Pick up a request or continue a conversation with your team.'
            : 'Message a person and follow the work on the linked record.'
        }
      >
        <a className="btn primary" href="#support/new">
          <Plus />
          Start chat
        </a>
      </Heading>
      <div className="card">
        {desk && (
          <div className="productTabs">
            {[
              ['waiting', 'Waiting'],
              ['mine', 'My queue'],
              ['team', 'All active'],
              ['ended', 'Ended'],
              ['workload', 'Team workload'],
              ['personal', 'My requests'],
            ].map(([key, title]) => (
              <button
                key={key}
                aria-pressed={key === mode}
                onClick={() => {
                  select(key)
                  turn(0)
                }}
              >
                {title}
              </button>
            ))}
          </div>
        )}
        {mode === 'workload' ? (
          <section className="pad stack">
            <Capacity />
            <h2>Active chats and last 30 days of activity</h2>
            <p>Average time to the first reply in minutes. Ratings use a five-point scale.</p>
            {load?.map((l) => (
              <div className="workloadLine" key={l.entity + l.assignee}>
                <b>
                  {l.assignee || 'Unassigned'} · {byKey[l.entity]?.label}
                </b>
                <span>{l.active} active</span>
                <span>{l.finished} ended</span>
                <span>{l.response === null ? 'No reply' : l.response + ' min'}</span>
                <span>{l.score === null ? 'Unrated' : l.score + ' / 5'}</span>
              </div>
            ))}
            {load && !load.length && <Empty>No support activity yet</Empty>}
          </section>
        ) : (
          <>
            <div className="appLine pad">
              <h2>{mode === 'personal' ? 'Your conversations' : 'Support queue'}</h2>
              <button className="link row" onClick={list.refresh}>
                <RefreshCw size={14} />
                Refresh
              </button>
            </div>
            {list.data?.rows.map((item) => (
              <a className="productItem" href={'#support/' + item.id} key={item.id}>
                <div className="recordLead">
                  <small>
                    {item.id} · {item.requester}
                  </small>
                  <b>{item.title}</b>
                  <p>{item.chat?.source === 'Agent' ? 'Agent handoff' : 'Direct chat'}</p>
                </div>
                <span>{item.label}</span>
                <small>{elapsed(item.updated)}</small>
              </a>
            ))}
            {list.data ? (
              !list.data.rows.length && <Empty>No conversations in this queue</Empty>
            ) : (
              <p className="pad">{list.error || 'Loading…'}</p>
            )}
            {(!!offset || list.data?.more) && (
              <div className="pad row">
                <button className="btn" disabled={!offset} onClick={() => turn(offset - 30)}>
                  Previous
                </button>
                <button className="btn" disabled={!list.data?.more} onClick={() => turn(offset + 30)}>
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}
