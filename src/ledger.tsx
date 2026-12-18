import { useState } from 'react'
import { Subscriptions } from './subscriptions'
import { Receivables, BillingEvidence } from './receivables'
import { Plus, Download, Trash2 } from 'lucide-react'
import { useApp, Heading, Select, download, stamp } from './common'
import { useResource } from './data'
import { chart, controllerAccess, displayAmount, minor, postingLine, scale } from '../shared/ledger'
import type { Book, Ledger, Entry, Line, Currency } from '../shared/ledger'

export function Books() {
  const { user, save, busy, directory } = useApp()
  const books = useResource<Book[]>('ledger')
  const [selected, pick] = useState(new URLSearchParams(location.hash.split('?')[1]).get('book') || ''),
    [period, choose] = useState(''),
    [creating, toggle] = useState(false)
  const book = books?.data?.find((b) => b.code === selected) ?? books?.data?.[0]
  const state = useResource<Ledger>(book ? 'ledger?book=' + book.code + '&period=' + period : '')
  const view = state?.data
  const [tab, switchTab] = useState(new URLSearchParams(location.hash.split('?')[1]).get('tab') || '')
  const billing = tab === 'billing',
    subscriptions = tab === 'subscriptions'
  const admin = user.role === 'admin'
  return (
    <div className="enterprise stack">
      <Heading
        title="General ledger"
        sub="Review balanced entries and close one month at a time. Use synthetic data only."
      >
        {admin && book && (
          <button className="btn" onClick={() => toggle(!creating)}>
            <Plus />
            New book
          </button>
        )}
      </Heading>
      {admin && books?.data && (!book || creating) && (
        <form
          className="card pad stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const result = await save(
              'ledger',
              { action: 'create', ...Object.fromEntries(new FormData(e.currentTarget)) },
              'Book created',
            )
            if (result) {
              pick(result.book)
              choose('')
              toggle(false)
            }
          }}
        >
          <h2>Create a book</h2>
          <p>
            You prepare the journals. A separate controller posts or declines them and closes each month.
            The reporting currency and reviewer are fixed at creation.
          </p>
          <div className="formgrid">
            <label>
              Book code
              <input name="book" placeholder="WEST" required maxLength={32} />
            </label>
            <label>
              Book name
              <input name="title" placeholder="West division" required />
            </label>
            <label>
              First period
              <input
                name="period"
                type="month"
                required
                defaultValue={new Date().toISOString().slice(0, 7)}
              />
            </label>
            <label>
              Currency
              <select name="currency">
                {Object.keys(scale).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Controller
              <select required name="controller">
                <option value="">Select reviewer</option>
                {directory
                  .filter((u) => controllerAccess(u) && u.name !== user.name)
                  .map((u) => (
                    <option key={u.name}>{u.name}</option>
                  ))}
              </select>
            </label>
          </div>
          <div>
            <button className="btn primary" disabled={busy}>
              Create book
            </button>
          </div>
        </form>
      )}
      {books?.data && !admin && !book && <p>No books have been assigned to you.</p>}
      {book && (
        <div className="appLine">
          <div className="chipRow">
            <Select
              label="Book"
              value={book.code}
              options={books!.data!.map((b) => [b.code, b.title + ' · ' + b.currency])}
              onChange={(v) => {
                pick(v)
                choose('')
              }}
            />
            {view && (
              <Select
                label="Accounting period"
                value={view.period}
                options={[
                  [view.current, view.current + ' · Open'],
                  ...view.closes.map((c) => [c.period, c.period + ' · Closed'] as [string, string]),
                ]}
                onChange={choose}
              />
            )}
          </div>
          {view && (
            <button
              className="btn"
              onClick={() =>
                download(book.code + '-' + view.period + '.json', JSON.stringify(view, null, 2))
              }
            >
              <Download />
              Export period
            </button>
          )}
        </div>
      )}
      {(state?.error || books?.error) && <p role="alert">{state?.error || books?.error}</p>}
      {view && (
        <div className="tabs">
          <button className={billing || subscriptions ? '' : 'on'} onClick={() => switchTab('')}>
            Journals &amp; close
          </button>
          <button className={billing ? 'on' : ''} onClick={() => switchTab('billing')}>
            Customer billing
          </button>
          <button className={subscriptions ? 'on' : ''} onClick={() => switchTab('subscriptions')}>
            Subscriptions
          </button>
        </div>
      )}
      {view &&
        (subscriptions ? (
          <Subscriptions view={view} key={view.book.code + view.period} review={() => switchTab('')} />
        ) : billing ? (
          <Receivables view={view} key={view.book.code + view.period} review={() => switchTab('')} />
        ) : (
          <Period key={view.book.code + view.period} view={view} showCurrent={() => choose('')} />
        ))}
    </div>
  )
}
function Period({ view, showCurrent }: { view: Ledger; showCurrent: () => void }) {
  const { user, save, busy } = useApp()
  const { book, totals, entries, current, period } = view,
    unit = book.currency
  const prepare = book.owner === user.name
  const active = period === current
  const pending = entries.filter((e) => !e.decision).length
  const closed = view.closes.find((c) => c.period === period)
  const [confirm, ask] = useState('')
  return (
    <>
      <section className="card pad stack">
        <div className="appLine">
          <h2>Trial balance · {unit}</h2>
          <span className="badge blue">{pending} pending</span>
        </div>
        <p>
          Prepared by {book.owner} · Reviewed by {book.controller} · Credits have negative balances.
        </p>
        <div className="enterpriseStats">
          <div>
            <small>Posted debits</small>
            <strong>{displayAmount(totals.debit, unit)}</strong>
          </div>
          <div>
            <small>Posted credits</small>
            <strong>{displayAmount(totals.credit, unit)}</strong>
          </div>
        </div>
        {!!totals.accounts.length && (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Opening</th>
                  <th>Debits</th>
                  <th>Credits</th>
                  <th>Closing</th>
                </tr>
              </thead>
              <tbody>
                {totals.accounts.map((a) => (
                  <tr key={a.account}>
                    <td>
                      {a.account} · {chart[a.account as keyof typeof chart]}
                    </td>
                    {[a.opening, a.debit, a.credit, a.balance].map((n, i) => (
                      <td key={i}>{displayAmount(n, unit)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {closed && (
          <p>
            Closed by {closed.actor} · {stamp(closed.at)} · Balance verified
          </p>
        )}
        {!prepare && active && !pending && (
          <details>
            <summary>Close {period}</summary>
            <p>Closing locks this period permanently. Type {period} to confirm.</p>
            <div className="chipRow">
              <input aria-label="Confirm period" value={confirm} onChange={(e) => ask(e.target.value)} />
              <button
                className="btn"
                disabled={busy || confirm !== period}
                onClick={async () => {
                  if (
                    await save(
                      'ledger',
                      { action: 'close', book: book.code, period, signature: view.signature },
                      'Period closed',
                    )
                  ) {
                    ask('')
                    showCurrent()
                  }
                }}
              >
                Close period
              </button>
            </div>
          </details>
        )}
      </section>
      {prepare && active && <Draft book={book} period={period} />}
      <section className="card pad stack">
        <h2>Journal register · {period}</h2>
        {!entries.length && <p>No journals for this period.</p>}
        {entries.map((e) => (
          <Journal
            key={e.id}
            entry={e}
            view={view}
            currency={unit}
            prepare={prepare}
            current={current}
            showCurrent={showCurrent}
          />
        ))}
      </section>
    </>
  )
}
function Draft({ book, period }: { book: Book; period: string }) {
  const { save, busy } = useApp()
  const empty: Line[] = [
    { account: '6000', side: 'Debit', amount: '' },
    { account: '2000', side: 'Credit', amount: '' },
  ]
  const [lines, set] = useState(empty)
  const unit = book.currency
  function update(i: number, patch: Partial<Line>) {
    set(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)))
  }
  function difference() {
    try {
      return lines.reduce((n, line) => {
        const value = minor(postingLine.parse(line).amount, unit)
        if (value === 0n) throw Error()
        return n + (line.side === 'Debit' ? value : -value)
      }, 0n)
    } catch {
      return
    }
  }
  const delta = difference()
  return (
    <form
      className="card pad stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        if (
          await save(
            'ledger',
            {
              action: 'submit',
              book: book.code,
              period,
              lines,
              ...Object.fromEntries(new FormData(form)),
            },
            'Journal sent for review',
          )
        ) {
          form.reset()
          set(empty)
        }
      }}
    >
      <h2>Prepare journal</h2>
      <div className="formgrid">
        <label>
          Source reference
          <input name="reference" required maxLength={80} />
        </label>
        <label>
          Business reason
          <input name="memo" required maxLength={240} />
        </label>
      </div>
      {lines.map((line, i) => (
        <div className="posting" key={i}>
          <Select
            label={'Account ' + (i + 1)}
            options={Object.entries(chart).map(([k, name]) => [k, k + ' · ' + name])}
            value={line.account}
            onChange={(v) => update(i, { account: v as Line['account'] })}
          />
          <Select
            label={'Side ' + (i + 1)}
            options={['Debit', 'Credit']}
            value={line.side}
            onChange={(v) => update(i, { side: v as Line['side'] })}
          />
          <input
            required
            inputMode="decimal"
            aria-label={'Amount ' + (i + 1)}
            placeholder={unit}
            value={line.amount}
            onChange={(e) => update(i, { amount: e.target.value })}
          />
          <button
            className="btn"
            type="button"
            aria-label={'Remove line ' + (i + 1)}
            disabled={lines.length <= 2}
            onClick={() => set(lines.filter((_, n) => n !== i))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <div className="appLine">
        <button
          className="btn"
          type="button"
          disabled={lines.length >= 100}
          onClick={() => set([...lines, empty[0]])}
        >
          <Plus />
          Add line
        </button>
        <strong>
          {delta === undefined
            ? 'Use positive amounts with up to ' + scale[unit] + ' decimals'
            : delta === 0n
              ? 'Balanced'
              : 'Difference · ' + displayAmount(delta, unit)}
        </strong>
        <button className="btn primary" disabled={busy || delta !== 0n}>
          Submit journal
        </button>
      </div>
    </form>
  )
}
function Journal({
  entry: e,
  view,
  currency,
  prepare,
  current,
  showCurrent,
}: {
  entry: Entry
  view: Ledger
  currency: Currency
  prepare: boolean
  current: string
  showCurrent: () => void
}) {
  const { save, busy } = useApp()
  const [reason, edit] = useState('')
  const decide = (approved: boolean) =>
    save(
      'ledger',
      { action: 'decide', book: e.book, period: e.period, id: e.id, approved, reason },
      approved ? 'Journal posted' : 'Journal declined',
    )
  return (
    <div className="enterpriseLine stack">
      <div className="appLine">
        <strong>
          {e.reference} · {e.memo}
        </strong>
        <span className={'badge ' + (e.decision?.approved ? 'green' : 'orange')}>
          {e.decision ? (e.decision.approved ? 'Posted' : 'Declined') : 'Pending'}
        </span>
      </div>
      <small>
        {e.author} · {stamp(e.created)} · {e.id}
      </small>
      <BillingEvidence entry={e} view={view} />
      {e.original && <small>Reverses {e.original}</small>}
      {e.reversedBy && <small>Reversed by {e.reversedBy}</small>}
      {e.lines.map((l, i) => (
        <div className="appLine" key={i}>
          <span>
            {l.account} · {chart[l.account]}
          </span>
          <strong>
            {l.side} · {displayAmount(minor(l.amount, currency), currency)}
          </strong>
        </div>
      ))}
      {e.decision && (
        <p>
          {e.decision.actor} · {stamp(e.decision.at)} · {e.decision.reason}
        </p>
      )}
      {!e.decision && !prepare && (
        <div className="chipRow">
          <input
            aria-label={'Review ' + e.reference}
            placeholder="Reason for decision"
            value={reason}
            onChange={(e) => edit(e.target.value)}
          />
          <button className="btn" disabled={!reason.trim() || busy} onClick={() => decide(false)}>
            Decline
          </button>
          <button className="btn primary" disabled={!reason.trim() || busy} onClick={() => decide(true)}>
            Post journal
          </button>
        </div>
      )}
      {prepare && e.decision?.approved && !e.original && !e.reversedBy && (
        <details>
          <summary>Reverse in {current}</summary>
          <form
            className="chipRow"
            onSubmit={async (event) => {
              event.preventDefault()
              const form = event.currentTarget
              if (
                await save(
                  'ledger',
                  {
                    action: 'reverse',
                    period: current,
                    book: e.book,
                    original: e.id,
                    ...Object.fromEntries(new FormData(form)),
                  },
                  'Reversal sent for review',
                )
              ) {
                form.reset()
                showCurrent()
              }
            }}
          >
            <input
              name="reference"
              aria-label="Reversal reference"
              placeholder="New reference"
              required
            />
            <input name="memo" aria-label="Reversal reason" placeholder="Reason for reversal" required />
            <button className="btn" disabled={busy}>
              Submit reversal
            </button>
          </form>
        </details>
      )}
    </div>
  )
}
