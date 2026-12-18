import { useEffect, useState, useRef } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Forward,
  Mail,
  MailOpen,
  Minus,
  Paperclip,
  PenLine,
  RefreshCw,
  Reply,
  Search,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { api, Avatar, download, useApp } from './common'
import { draftError, folders, maxUpload, providerNames } from '../shared/mail'
import type {
  Letter,
  MailAccount,
  MailFolder,
  MailPage,
  MailRow,
  MailStatus,
  Operation,
  Outbox,
} from '../shared/mail'
import { sampleMail } from './mail-sample'
import './mail.css'

const initial = (): Outbox => ({ to: '', cc: '', subject: '', text: '', files: [] })
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Mail unavailable. Try again.')
const short = (s: string) => s.replace(/\s*<[^>]+>$/, '').trim() || s
const date = (n: number, full = false) =>
  !n
    ? ''
    : new Date(n).toLocaleString(
        [],
        full
          ? { dateStyle: 'medium', timeStyle: 'short' }
          : new Date(n).toDateString() === new Date().toDateString()
            ? { timeStyle: 'short' }
            : { month: 'short', day: 'numeric' },
      )

export function PersonalMail() {
  const { user } = useApp()
  const practice = !!(window.harbor || window.portable)
  const [sample] = useState(() => (practice ? sampleMail(user.name) : null))
  const [status, show] = useState<MailStatus>()
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  async function load(body: object = { action: 'status' }) {
    wait(true)
    fail('')
    try {
      const res = await api('mail', body)
      if (res.url) {
        location.assign(res.url)
        return
      }
      if ('providers' in res) show(res)
      else show(await api('mail', { action: 'status' }))
    } catch (e) {
      fail(errorText(e))
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    if (!sample) void load()
  }, [sample])
  const account = sample?.account || status?.account
  if (account)
    return (
      <Inbox
        key={account.connection}
        account={account}
        run={(cmd) =>
          sample
            ? sample.run(cmd)
            : api('mail', { action: 'mail', connection: account.connection, command: cmd })
        }
        disconnect={async () => {
          if (!sample) {
            await api('mail', { action: 'disconnect', connection: account.connection })
            show(undefined)
            await load()
          }
        }}
      />
    )
  return (
    <div className="mcSetup card stack">
      <span className="mcLogo">
        <Mail />
      </span>
      <h1>Connect your mailbox</h1>
      <p>
        Read, organize and send mail from your existing address. Your mail stays separate from Team
        space. Reconnect after signing out or a server restart.
      </p>
      {error && <p role="alert">{error}</p>}
      {!status &&
        (busy ? (
          <p>Checking available services…</p>
        ) : (
          <button className="btn" onClick={() => load()}>
            Try again
          </button>
        ))}
      {status?.providers.includes('standard') && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const fields = new FormData(e.currentTarget)
            e.currentTarget.reset()
            void load({
              action: 'connect',
              address: fields.get('address'),
              password: fields.get('password'),
            })
          }}
        >
          <h2>Company mail server</h2>
          <label>
            Email address
            <input
              name="address"
              type="email"
              placeholder={'you@' + status.domain}
              required
              autoComplete="username"
            />
          </label>
          <label>
            Mail app password
            <input name="password" type="password" required maxLength={512} autoComplete="off" />
          </label>
          <small>
            Use a password issued by your mail server. This workspace holds it in memory during your
            session.
          </small>
          <button disabled={busy} className="btn primary">
            Connect mailbox
          </button>
        </form>
      )}
      {status?.providers
        .filter((p) => p !== 'standard')
        .map((p) => (
          <button
            key={p}
            className="btn"
            disabled={busy}
            onClick={() => load({ action: 'authorize', provider: p })}
          >
            Connect {providerNames[p]}
          </button>
        ))}
      <a href="#team?kind=mail" className="link">
        Open the internal team inbox
      </a>
    </div>
  )
}
type Run = (cmd: Operation) => Promise<any>
function Inbox({
  account,
  run,
  disconnect,
}: {
  account: MailAccount
  run: Run
  disconnect: () => Promise<void>
}) {
  const { notify } = useApp()
  const sample = account.provider === 'sample'
  const [folder, choose] = useState<MailFolder>('Inbox')
  const [rows, list] = useState<MailRow[]>([])
  const [query, type] = useState('')
  const [search, find] = useState('')
  const [history, turn] = useState<string[]>([])
  const [next, more] = useState('')
  const [selected, select] = useState('')
  const [letter, read] = useState<Letter>()
  const [draft, edit] = useState<Outbox>()
  const [writing, compose] = useState(false)
  const [busy, wait] = useState(false)
  const [loading, load] = useState(false)
  const [reading, open] = useState(false)
  const [error, fail] = useState('')
  const [tick, reload] = useState(0)
  const request = useRef(0),
    viewer = useRef(0)
  const current = rows.find((m) => m.id === selected)
  const chosen = writing || !!current
  const refresh = () => reload((t) => t + 1)
  function close() {
    viewer.current++
    select('')
    read(undefined)
    compose(false)
    open(false)
  }
  useEffect(() => {
    if (!draft) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [draft])
  useEffect(() => {
    const id = ++request.current
    load(true)
    run({ action: 'list', folder, query: search, cursor: history.at(-1) })
      .then((page: MailPage) => {
        if (request.current !== id) return
        list(page.rows)
        more(page.more || '')
      })
      .catch((e) => {
        if (request.current === id) fail(errorText(e))
      })
      .finally(() => {
        if (request.current === id) load(false)
      })
    return () => {
      request.current++
    }
  }, [folder, search, history, tick])
  useEffect(() => {
    if (sample || busy || writing || reading || error) return
    const timer = setInterval(() => {
      if (!document.hidden) refresh()
    }, 60000)
    return () => clearInterval(timer)
  }, [busy, writing, reading, error, sample])
  function visit(dest: MailFolder, text = '', cursors: string[] = []) {
    close()
    list([])
    more('')
    fail('')
    choose(dest)
    type(text)
    find(text)
    turn(cursors)
  }
  async function change(row: MailRow, field: 'read' | 'flagged' | 'archived', value: boolean) {
    if (busy) return
    wait(true)
    fail('')
    try {
      await run({ action: 'change', folder, id: row.id, field, value })
      if (field === 'archived') {
        visit(folder)
        notify(value ? 'Moved to Archive' : 'Moved to Inbox')
      } else list((previous) => previous.map((m) => (m.id === row.id ? { ...m, [field]: value } : m)))
    } catch (e) {
      fail(errorText(e))
    } finally {
      wait(false)
    }
  }
  async function view(row: MailRow) {
    const id = ++viewer.current
    select(row.id)
    read(undefined)
    compose(false)
    open(true)
    fail('')
    try {
      const message = await run({ action: 'open', folder, id: row.id })
      if (viewer.current !== id) return
      read(message)
      if (!row.read) await change(row, 'read', true)
    } catch (e) {
      if (viewer.current === id) fail(errorText(e))
    } finally {
      if (viewer.current === id) open(false)
    }
  }
  function start(d?: Outbox) {
    if (d && draft) return fail('Resume your current draft and send or discard it first.')
    fail('')
    close()
    edit(d || draft || initial())
    compose(true)
  }
  const [uncertain, verify] = useState(false)
  const sending = useRef(false)
  async function send() {
    if (!draft || busy || sending.current) return
    const issue = draftError(draft)
    if (issue) return fail(issue)
    if (uncertain && !confirm('A previous attempt may have succeeded. Send another copy?')) return
    sending.current = true
    wait(true)
    fail('')
    try {
      const result = await run({ action: 'send', draft, receipt: crypto.randomUUID() })
      edit(undefined)
      verify(false)
      visit('Sent')
      if (result.warning) fail(result.warning)
      else notify(sample ? 'Practice message saved in Sent. No delivery.' : 'Accepted by mail server')
    } catch (e) {
      verify(true)
      fail(errorText(e) + ' Check Sent before trying again.')
    } finally {
      sending.current = false
      wait(false)
    }
  }
  return (
    <section className="mc">
      <div className="mcTop">
        <div className="row">
          <h1>Mail</h1>
          <span className="badge blue">{providerNames[account.provider]}</span>
        </div>
        <div className="row wrap">
          <span className="mcAddress">{account.address}</span>
          {sample ? (
            <small>No external delivery</small>
          ) : (
            <button
              disabled={busy}
              className="link"
              onClick={async () => {
                if (!confirm('Disconnect this mailbox and discard any unsent draft?')) return
                try {
                  await disconnect()
                } catch (e) {
                  fail(errorText(e))
                }
              }}
            >
              Disconnect
            </button>
          )}
          <button
            className="icon"
            title="Refresh mail"
            disabled={busy || loading}
            onClick={() => {
              fail('')
              refresh()
            }}
          >
            <RefreshCw />
          </button>
          <button className="btn primary" onClick={() => start()} disabled={busy || writing}>
            <PenLine />
            {draft && !writing ? 'Resume draft' : 'Compose'}
          </button>
        </div>
      </div>
      {error && (
        <div className="mcError" role="alert">
          {error}{' '}
          {draft ? (
            <button className="link" onClick={() => fail('')}>
              Dismiss
            </button>
          ) : (
            <button className="link" onClick={() => location.reload()}>
              Reopen Mail
            </button>
          )}
        </div>
      )}
      <div className={'mcSplit card' + (chosen ? ' mcSelected' : '')}>
        <section className="mcList">
          <div className="mcFolders">
            {folders.map((f) => (
              <button key={f} aria-pressed={folder === f} disabled={busy} onClick={() => visit(f)}>
                {f}
              </button>
            ))}
          </div>
          <form
            className="mcFind row"
            onSubmit={(e) => {
              e.preventDefault()
              if (!busy) visit(folder, query.trim())
            }}
          >
            <input
              type="search"
              aria-label="Search folder"
              value={query}
              maxLength={180}
              onChange={(e) => {
                type(e.target.value)
                if (!e.target.value && search && !busy) visit(folder)
              }}
              placeholder={'Search ' + folder}
            />
            <button className="icon" title="Search folder" disabled={busy}>
              <Search />
            </button>
          </form>
          <div className="mcRows" aria-busy={loading}>
            {!rows.length && (
              <p className="mcZero">
                {loading
                  ? 'Fetching mail…'
                  : error
                    ? 'Mail unavailable'
                    : search
                      ? 'No matching messages'
                      : 'No messages in ' + folder}
              </p>
            )}
            {rows.map((m, i) => {
              const name = short(folder === 'Sent' ? m.to : m.from)
              return (
                <button
                  key={m.id}
                  className={'mcRow' + (m.read ? '' : ' mcNew')}
                  aria-pressed={m.id === selected}
                  disabled={busy}
                  onClick={() => view(m)}
                  onKeyDown={(e) => {
                    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
                    e.preventDefault()
                    const j = i + (e.key === 'ArrowDown' ? 1 : -1)
                    if (rows[j]) {
                      ;(e.currentTarget.parentElement!.children[j] as HTMLElement).focus()
                      void view(rows[j])
                    }
                  }}
                >
                  <Avatar name={name || '?'} />
                  <span className="mcLines">
                    <span className="row">
                      <b className="grow clip">{name || 'Unknown sender'}</b>
                      <small>{date(m.when)}</small>
                    </span>
                    <span className="row">
                      <span className="clip grow">{m.subject || '(no subject)'}</span>
                      {m.attached && <Paperclip size={14} />}
                      {m.flagged && <Star size={15} color="#b87309" fill="#ffca59" />}
                    </span>
                    {m.snippet && <small className="clip">{m.snippet}</small>}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="mcPager row">
            <small className="grow">
              {loading
                ? 'Updating…'
                : 'Page ' + (history.length + 1) + ' · ' + rows.length + ' messages'}
            </small>
            <button
              className="icon"
              title="Previous messages"
              disabled={!history.length || busy}
              onClick={() => visit(folder, search, history.slice(0, -1))}
            >
              <ChevronLeft />
            </button>
            <button
              className="icon"
              title="More messages"
              disabled={!next || busy}
              onClick={() => visit(folder, search, [...history, next])}
            >
              <ChevronRight />
            </button>
          </div>
        </section>
        <section className="mcPane">
          {writing && draft ? (
            <Compose
              draft={draft}
              edit={edit}
              busy={busy}
              sample={sample}
              sender={account.address}
              minimize={() => compose(false)}
              discard={() => {
                edit(undefined)
                verify(false)
                close()
                fail('')
              }}
              send={send}
            />
          ) : current ? (
            <div key={current.id} className="mcReader">
              <div className="mcTools row">
                <button className="icon mcBack" onClick={close} title="Back to mail">
                  <ArrowLeft />
                </button>
                <button
                  className="icon"
                  title={current.flagged ? 'Remove star' : 'Star message'}
                  disabled={busy}
                  onClick={() => change(current, 'flagged', !current.flagged)}
                >
                  <Star fill={current.flagged ? '#ffcd61' : 'none'} />
                </button>
                <button
                  className="icon"
                  title={current.read ? 'Mark unread' : 'Mark read'}
                  disabled={busy}
                  onClick={() => change(current, 'read', !current.read)}
                >
                  {current.read ? <Mail /> : <MailOpen />}
                </button>
                {folder !== 'Sent' && (
                  <button
                    className="icon"
                    title={folder === 'Inbox' ? 'Archive message' : 'Move to Inbox'}
                    disabled={busy}
                    onClick={() => change(current, 'archived', folder === 'Inbox')}
                  >
                    {folder === 'Inbox' ? <Archive /> : <ArchiveRestore />}
                  </button>
                )}
                <span className="grow" />
                <small>{date(current.when, true)}</small>
              </div>
              {letter ? (
                <div className="mcContent stack">
                  <h1>{letter.subject || '(no subject)'}</h1>
                  <div className="row">
                    <Avatar name={short(letter.from) || '?'} />
                    <div className="stack mcWho">
                      <strong>{letter.from}</strong>
                      <small>To {letter.to}</small>
                      {letter.cc && <small>Cc {letter.cc}</small>}
                    </div>
                  </div>
                  <div className="mcText">{letter.text || 'No text content'}</div>
                  {!!letter.files.length && (
                    <div className="row wrap">
                      {letter.files.map((f, i) => (
                        <button
                          className="btn thin"
                          key={i}
                          onClick={() =>
                            download(
                              f.name,
                              Uint8Array.from(atob(f.data), (ch) => ch.charCodeAt(0)),
                              'application/octet-stream',
                            )
                          }
                        >
                          <Paperclip />
                          {f.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="row">
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        start({
                          ...initial(),
                          to:
                            folder === 'Sent'
                              ? letter.to.replace(/[^,<>]*<([^>]+)>/g, '$1')
                              : letter.replyTo,
                          subject: /^re:/i.test(letter.subject)
                            ? letter.subject
                            : 'Re: ' + letter.subject,
                          reply: letter.messageId,
                          thread: letter.thread,
                        })
                      }
                    >
                      <Reply />
                      Reply
                    </button>
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        start({
                          ...initial(),
                          subject: 'Fwd: ' + letter.subject,
                          text: '\n\nForwarded message from ' + letter.from + '\n' + letter.text,
                        })
                      }
                    >
                      <Forward />
                      Forward text
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mcZero">{reading ? 'Opening…' : 'Could not open this message.'}</p>
              )}
            </div>
          ) : (
            <div className="mcBlank stack">
              <span className="mcLogo">
                <MailOpen />
              </span>
              <h2>{draft ? 'Draft minimized' : 'Select a message'}</h2>
              {draft ? (
                <button className="link" onClick={() => start()}>
                  Continue writing
                </button>
              ) : (
                <p>Choose a conversation in {folder} to read or reply.</p>
              )}
              <a className="link" href="#team?kind=mail">
                Open the internal team inbox
              </a>
            </div>
          )}
        </section>
      </div>
    </section>
  )
}
function Compose({
  draft,
  edit,
  busy,
  sample,
  sender,
  minimize,
  discard,
  send,
}: {
  draft: Outbox
  edit: (value: Outbox) => void
  busy: boolean
  sample: boolean
  sender: string
  minimize: () => void
  discard: () => void
  send: () => void
}) {
  const [loading, set] = useState(false)
  const [confirmDiscard, ask] = useState(false)
  const { notify } = useApp()
  const locked = busy || loading
  async function attach(files: File[]) {
    if (!files.length) return
    set(true)
    try {
      if (
        files.length + draft.files.length > 5 ||
        files.reduce((n, f) => n + f.size, 0) +
          draft.files.reduce((n, f) => n + f.data.length * 0.75, 0) >
          maxUpload
      )
        return notify('Choose up to five files totaling 1.5 MB.', true)
      const added = await Promise.all(
        files.map(async (file) => {
          const bytes = new Uint8Array(await file.arrayBuffer())
          let binary = ''
          for (let i = 0; i < bytes.length; i += 16000)
            binary += String.fromCharCode(...bytes.subarray(i, i + 16000))
          return { name: file.name, data: btoa(binary) }
        }),
      )
      edit({ ...draft, files: [...draft.files, ...added] })
    } catch {
      notify('Could not load file.', true)
    } finally {
      set(false)
    }
  }
  return (
    <div className="mcCompose stack">
      <div className="row">
        <h2 className="grow">{draft.reply ? 'Reply' : 'New message'}</h2>
        <button className="icon" title="Minimize draft" disabled={locked} onClick={minimize}>
          <Minus />
        </button>
        <button className="icon" title="Discard draft" disabled={locked} onClick={() => ask(true)}>
          <Trash2 />
        </button>
      </div>
      {confirmDiscard && (
        <div className="mcError row wrap" role="alert">
          Discard this draft?
          <button className="btn thin" disabled={locked} onClick={() => ask(false)}>
            Keep writing
          </button>
          <button className="link" disabled={locked} onClick={discard}>
            Confirm discard
          </button>
        </div>
      )}
      <small>From {sender}</small>
      {(['to', 'cc', 'subject'] as const).map((k) => (
        <label className="mcField" key={k}>
          {{ to: 'To', cc: 'Cc', subject: 'Subject' }[k]}
          <input
            disabled={locked}
            autoFocus={k === 'to' && !draft.to}
            value={draft[k]}
            maxLength={k === 'subject' ? 300 : 1024}
            onChange={(e) => edit({ ...draft, [k]: e.target.value })}
            placeholder={k === 'to' ? 'Email addresses, separated by commas' : ''}
          />
        </label>
      ))}
      <textarea
        aria-label="Message body"
        disabled={locked}
        autoFocus={!!draft.to}
        value={draft.text}
        onChange={(e) => edit({ ...draft, text: e.target.value })}
        placeholder="Write your message…"
        maxLength={50000}
      />
      <div className="row wrap">
        {draft.files.map((f, i) => (
          <button
            disabled={locked}
            key={i}
            className="btn thin"
            onClick={() => edit({ ...draft, files: draft.files.filter((_, j) => j !== i) })}
          >
            {f.name}
            <X />
          </button>
        ))}
      </div>
      <small>
        {sample
          ? 'Practice only. Messages stay in this tab.'
          : 'Sends from your connected mailbox. Unsent drafts last until you leave Mail.'}
      </small>
      <div className="row wrap">
        <button className="btn primary" disabled={locked} onClick={send}>
          <Send />
          {busy ? 'Sending…' : sample ? 'Simulate send' : 'Send'}
        </button>
        <label className="btn mcAttach">
          <Paperclip />
          Attach files
          <input
            aria-label="Attach files"
            type="file"
            multiple
            disabled={locked}
            onChange={(e) => {
              void attach(Array.from(e.target.files || []))
              e.target.value = ''
            }}
          />
        </label>
        <small>1.5 MB total</small>
      </div>
    </div>
  )
}
