import { useEffect, useRef, useState } from 'react'
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  CheckCheck,
  Download,
  FileText,
  Flag,
  Inbox,
  MessageCircle,
  Paperclip,
  PenLine,
  Search,
  SmilePlus,
  X,
} from 'lucide-react'
import type { WorkItem } from '../shared/team'
import { teamSummary } from '../shared/team'
import { mailCopy } from '../shared/team-mail'
import { Avatar, download, stamp, useApp } from './common'
import { FileLink, TaskLink, Thread } from './team'
import { Composer } from './team-compose'
import { useTeam } from './team-context'

const latest = (i: WorkItem) => i.history.at(-1)!
const author = (i: WorkItem) => latest(i).author.replace(/^Imported · /, '')
const dateLabel = (i: WorkItem) =>
  latest(i).at
    ? stamp(latest(i).at!)
    : new Date(latest(i).date).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      })
const matches = (i: WorkItem, q: string) =>
  [i.title, latest(i).text, latest(i).author, ...i.replies.flatMap((r) => [r.text, r.author])]
    .join(' ')
    .toLowerCase()
    .includes(q.trim().toLowerCase())
function Find({ query, search }: { query: string; search: (q: string) => void }) {
  return (
    <div className="filter row">
      <Search size={15} />
      <input
        type="search"
        placeholder="Search messages"
        aria-label="Search messages"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
    </div>
  )
}
function Audience({ item }: { item: WorkItem }) {
  return item.audience === 'Guests' ? (
    <span className="badge blue">Shared with guests</span>
  ) : (
    <small>Team only</small>
  )
}
const folders = ['Inbox', 'Follow up', 'Archive']
export function Mailbox() {
  const { team, drafts } = useTeam()
  const [folder, move] = useState('Inbox')
  const [query, search] = useState('')
  const [selected, select] = useState('')
  const [compose, write] = useState(false)
  const [reading, read] = useState(false)
  const mail = team.items.filter((i) => i.type === 'Mail').reverse()
  const rows = mail.filter((i) => i.folder === folder && matches(i, query))
  const item = rows.find((i) => i.id === selected) || rows[0]
  function open(id: string) {
    select(id)
    read(true)
    write(false)
  }
  return (
    <section className={'tm' + (compose || (reading && item) ? ' tmOpen' : '')}>
      <div className="tmList">
        <div className="tsLine">
          <h2>{folder}</h2>
          {team.canEdit && (
            <button className="btn primary" onClick={() => write(true)}>
              <PenLine />
              {!compose && drafts.has('composer') ? 'Resume draft' : 'Compose'}
            </button>
          )}
        </div>
        <Find query={query} search={search} />
        <div className="tsModes">
          {folders.map((f) => (
            <button
              key={f}
              aria-pressed={f === folder}
              onClick={() => {
                move(f)
                select('')
                read(false)
                write(false)
                search('')
              }}
            >
              {f} · {mail.filter((i) => i.folder === f).length}
            </button>
          ))}
        </div>
        <div className="tmRows">
          {rows.map((i) => (
            <button
              className="tmRow"
              key={i.id}
              aria-pressed={item === i && !compose}
              onClick={() => open(i.id)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
                e.preventDefault()
                const next = rows[rows.indexOf(i) + (e.key === 'ArrowDown' ? 1 : -1)]
                if (next) {
                  const target =
                    e.key === 'ArrowDown'
                      ? e.currentTarget.nextElementSibling
                      : e.currentTarget.previousElementSibling
                  open(next.id)
                  ;(target as HTMLElement)?.focus()
                }
              }}
            >
              <Avatar name={author(i)} />
              <span>
                <span className="row">
                  <b className="clip grow">{author(i)}</b>
                  <small>{dateLabel(i)}</small>
                </span>
                <span className="row">
                  <strong className="clip grow">{i.title}</strong>
                  {latest(i).file && <Paperclip size={14} />}
                  {!!i.unread && <b className="tmUnread">{i.unread}</b>}
                  {i.acknowledged && <CheckCheck size={15} />}
                </span>
                <span className="clip">{i.replies.at(-1)?.text || latest(i).text}</span>
              </span>
            </button>
          ))}
          {!rows.length && (
            <p className="tsEmpty">
              {query ? 'No matches in ' + folder + '.' : 'No mail in ' + folder + '.'}
            </p>
          )}
        </div>
        <small>Shared mailbox · Internal delivery only</small>
      </div>
      <div className="tmPane">
        {compose ? (
          <Composer
            close={() => {
              write(false)
              read(false)
            }}
            done={(id) => {
              move('Inbox')
              search('')
              open(id)
            }}
          />
        ) : item ? (
          <MailReader key={item.id} item={item} back={() => read(false)} />
        ) : (
          <div className="empty">
            <Inbox />
            <p>
              {query ? 'Try another name or subject.' : 'Choose another folder or compose a message.'}
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
function MailReader({ item, back }: { item: WorkItem; back: () => void }) {
  const { team, send, fresh } = useTeam()
  const { notify } = useApp()
  const file = async (folder: string) => {
    if (await send('fileMail', { item: item.id, folder })) {
      notify('Moved to ' + folder)
      back()
    }
  }
  return (
    <article className="tmReader">
      <div className="row wrap tmTools">
        <button className="icon tmBack" title="Back to messages" onClick={back}>
          <ArrowLeft />
        </button>
        {team.canEdit && (
          <>
            <button
              className="icon"
              title={item.folder === 'Archive' ? 'Return to inbox' : 'Archive message'}
              onClick={() => file(item.folder === 'Archive' ? 'Inbox' : 'Archive')}
            >
              {item.folder === 'Archive' ? <Inbox /> : <Archive />}
            </button>
            <button
              className="icon"
              aria-pressed={item.folder === 'Follow up'}
              title="Flag for follow up"
              onClick={() => file(item.folder === 'Follow up' ? 'Inbox' : 'Follow up')}
            >
              <Flag />
            </button>
            <select
              aria-label={'Folder for ' + item.title}
              value={item.folder}
              onChange={(e) => file(e.target.value)}
            >
              {folders.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </>
        )}
        <button
          className="link right"
          onClick={async () => {
            try {
              const current = (await fresh()).items.find((m) => m.id === item.id)
              if (!current || current.type !== 'Mail') throw Error('Message unavailable')
              download(item.id + '.eml', mailCopy(current.title, latest(current).text), 'message/rfc822')
            } catch (e) {
              notify((e as Error).message, true)
            }
          }}
        >
          <Download size={14} />
          Email text copy
        </button>
      </div>
      <h2>{item.title}</h2>
      <div className="row wrap">
        <Avatar name={author(item)} />
        <div className="grow">
          <strong>{latest(item).author}</strong>
          <p>To {team.name}</p>
        </div>
        <small>{dateLabel(item)}</small>
      </div>
      <p className="tmText">{latest(item).text}</p>
      <FileLink hash={latest(item).file} />
      <div className="row wrap">
        <Audience item={item} />
        {team.role !== 'Guest' &&
          (item.acknowledged ? (
            <small className="row">
              <CheckCheck size={15} />
              Receipt confirmed
            </small>
          ) : (
            <button className="btn thin tint" onClick={() => send('ackMail', { item: item.id })}>
              Confirm receipt
            </button>
          ))}
        <TaskLink item={item} />
      </div>
      {!!item.receipts?.length && (
        <details>
          <summary>Receipts · {item.receipts.length}</summary>
          {item.receipts.map((r) => (
            <p key={r.name}>
              {r.name} · {stamp(r.at)}
            </p>
          ))}
        </details>
      )}
      <Thread item={item} />
    </article>
  )
}

function Reactions({ item }: { item: WorkItem }) {
  const { team, send } = useTeam()
  const [adding, toggle] = useState(false)
  if (team.role === 'Guest') return null
  const stored = item.reactions || []
  return (
    <>
      <button
        className="icon"
        title="Add reaction"
        aria-expanded={adding}
        onClick={() => toggle(!adding)}
      >
        <SmilePlus />
      </button>
      {['👍', '❤️', '🎉', '👀', '✅'].map((symbol) => {
        const people = stored.filter((r) => r.symbol === symbol).map((r) => r.name)
        return (
          (adding || people.length > 0) && (
            <button
              key={symbol}
              className="tsReaction"
              aria-label={'React ' + symbol}
              title={people.join(', ') || symbol}
              aria-pressed={people.includes(team.actor)}
              onClick={async () => {
                if (await send('react', { item: item.id, symbol })) toggle(false)
              }}
            >
              {symbol} {people.length || ''}
            </button>
          )
        )
      })}
    </>
  )
}
export function Chat({ onBoard }: { onBoard: () => void }) {
  const { team, openPage } = useTeam()
  const [query, search] = useState('')
  const [selected, select] = useState('')
  const [subject, show] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const bottom = useRef(true)
  const [more, setMore] = useState(false)
  const entries = team.items.filter((i) => i.type === 'Message' && matches(i, query))
  const current = entries.find((i) => i.id === selected)
  const { work, done, open } = teamSummary(team, team.active)
  function scroll() {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
    setMore(false)
    bottom.current = true
  }
  useEffect(() => {
    if (bottom.current || query) scroll()
    else setMore(true)
  }, [entries.at(-1)?.id, query])
  return (
    <section className={'tsChat' + (current ? ' tsThreadOpen' : '')}>
      <div className="tsStream">
        <div className="tsLine">
          <Find query={query} search={search} />
          {team.canEdit && (
            <button
              className="link"
              onClick={() => {
                show(!subject)
                scroll()
                list.current?.parentElement?.querySelector('textarea')?.focus()
              }}
            >
              <PenLine size={15} />
              New message
            </button>
          )}
        </div>
        <div
          className="tsLog"
          ref={list}
          role="log"
          aria-label="Channel messages"
          onScroll={(e) => {
            const el = e.currentTarget
            bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32
            if (bottom.current) setMore(false)
          }}
        >
          {!entries.length && (
            <p className="tsEmpty">
              {query ? 'No matching conversations.' : 'Start the conversation in ' + team.name + '.'}
            </p>
          )}
          {entries.map((i, index) => {
            const r = latest(i)
            return (
              <div key={i.id}>
                {(!index || latest(entries[index - 1]).date !== r.date) && (
                  <div className="tsDay">
                    <span>{r.date === team.today ? 'Today' : r.date}</span>
                  </div>
                )}
                <article className={'tsMessage' + (i === current ? ' active' : '')}>
                  <Avatar name={author(i)} />
                  <div className="grow">
                    <div className="row wrap">
                      <strong>{author(i)}</strong>
                      <small>
                        {r.at
                          ? new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : r.author.startsWith('Imported · ')
                            ? 'Imported'
                            : r.date}
                      </small>
                      <Audience item={i} />
                    </div>
                    {!r.text.startsWith(i.title) && <h3>{i.title}</h3>}
                    <p>{r.text}</p>
                    <div className="row wrap">
                      {team.role !== 'Guest' && (
                        <button className="link" onClick={() => select(current === i ? '' : i.id)}>
                          <MessageCircle size={14} />
                          {i.replies.length
                            ? i.replies.length + (i.replies.length === 1 ? ' reply' : ' replies')
                            : 'Reply in thread'}
                          {i.unread > 0 && ' · ' + i.unread + ' new'}
                        </button>
                      )}
                      <Reactions item={i} />
                      <FileLink hash={r.file} />
                      <TaskLink item={i} />
                    </div>
                  </div>
                </article>
              </div>
            )
          })}
        </div>
        {more && (
          <button className="btn tint" onClick={scroll}>
            Jump to latest
          </button>
        )}
        {team.canEdit ? (
          <Composer
            subject={subject}
            done={() => {
              search('')
              show(false)
              select('')
              requestAnimationFrame(() => {
                scroll()
                list.current?.parentElement?.querySelector('textarea')?.focus()
              })
            }}
          />
        ) : (
          <small>
            {team.role === 'Guest'
              ? 'Guest view · Shared messages only'
              : 'Reader · Open a thread to reply'}
          </small>
        )}
      </div>
      <div className="tsAside">
        {current ? (
          <div className="stack" key={current.id}>
            <div className="tsLine">
              <h2>Thread</h2>
              <button className="icon" aria-label="Close thread" onClick={() => select('')}>
                <X />
              </button>
            </div>
            <div>
              <strong>{author(current)}</strong>
              <p>{latest(current).text}</p>
            </div>
            <Thread item={current} />
          </div>
        ) : (
          <>
            {team.canPlan && (
              <div className="tsSummary">
                <h5>{team.active?.name || 'Follow-ups'}</h5>
                {work.length || team.active ? (
                  <>
                    <strong>
                      {done.length} of {work.length} complete
                    </strong>
                    <progress value={done.length} max={work.length || 1} />
                  </>
                ) : (
                  <p>Choose Create task on a message to track it here.</p>
                )}
                {open.slice(0, 4).map((t) => (
                  <div key={t.id}>{t.title}</div>
                ))}
                <button className="link" onClick={onBoard}>
                  Open board <ArrowRight size={14} />
                </button>
              </div>
            )}
            <h5>Shared pages</h5>
            {team.items
              .filter((i) => i.type === 'Document')
              .slice(-5)
              .reverse()
              .map((d) => (
                <button className="tsPageLink" key={d.id} onClick={() => openPage(d.id)}>
                  <FileText size={16} />
                  {d.title}
                </button>
              ))}
            <small>Owned by {team.owner}</small>
          </>
        )}
      </div>
    </section>
  )
}
