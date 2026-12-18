import { useState } from 'react'
import { displayAmount, scale } from '../shared/ledger'
import type { Ledger } from '../shared/ledger'
import { decimal, monthIndex, periodEnd, seatPrice, shiftMonth } from '../shared/receivables'
import type { Terms, OpenInvoice } from '../shared/receivables'
import type { Item } from '../shared/model'
import { Select, useApp } from './common'
import { useData, type Page } from './data'

type Line = OpenInvoice & { plan: NonNullable<OpenInvoice['plan']> }
type Action = Terms['action'] | 'Reduce'
type Props = { view: Ledger; review: () => void }
export function Subscriptions({ view, review }: Props) {
  const { user } = useApp()
  const [action, mode] = useState<Action>('New'),
    [id, choose] = useState('')
  const lines = view.receivables.invoices.filter((r): r is Line => !!r.plan)
  const options = lines.filter(
    (r) =>
      !r.plan.renewed &&
      r.plan.remaining > 0 &&
      (action === 'Renew' ? r.plan.until >= view.period : r.plan.until > view.period),
  )
  const selected = action === 'New' ? undefined : (options.find((r) => r.id === id) ?? options[0])
  return (
    <>
      <section className="card pad stack">
        <div className="appLine">
          <h2>Service terms · {view.book.currency}</h2>
          <span className="badge blue">{lines.length} posted lines</span>
        </div>
        <p>
          Each invoice carries one line from an agreement. Expansions share its end date. Reductions
          credit unused whole months on the selected line. Only seats remaining at the end of a term can
          renew.
        </p>
        {lines.map((i) => (
          <div key={i.id} className="enterpriseLine stack">
            <div className="appLine">
              <strong>
                {i.name} · {i.plan.terms.product} · {i.reference}
              </strong>
              <span className="badge blue">
                {i.plan.renewed
                  ? 'Renewed on ' + i.plan.renewed
                  : i.plan.remaining + ' seats at term end'}
              </span>
            </div>
            <p>
              {i.start} through {shiftMonth(i.plan.until, -1)} · {i.plan.terms.seats} seats ×{' '}
              {i.plan.terms.rate} per month · Agreement {i.plan.terms.agreement}
            </p>
            {i.plan.reductions.map((r, k) => (
              <p key={k}>
                −{r.seats} seats from {r.effective} · Agreement {r.agreement}
              </p>
            ))}
            <small>
              Open {displayAmount(i.open, view.book.currency)} · Deferred{' '}
              {displayAmount(i.deferred, view.book.currency)} · Earned{' '}
              {displayAmount(i.earned, view.book.currency)}
            </small>
          </div>
        ))}
        <div>
          <button className="btn" onClick={review}>
            Review journals
          </button>
        </div>
      </section>
      {user.name === view.book.owner && view.period === view.current && (
        <section className="card pad stack">
          <h2>Price a subscription change</h2>
          <div className="formgrid">
            <Select
              label="Contract change"
              value={action}
              options={[
                ['New', 'New line'],
                ['Expand', 'Add seats'],
                ['Reduce', 'Reduce seats'],
                ['Renew', 'Renew remaining seats'],
              ]}
              onChange={(k) => {
                mode(k as Action)
                choose('')
              }}
            />
            {action !== 'New' &&
              (selected ? (
                <Select
                  label="Original invoice"
                  value={selected.id}
                  options={options.map((i) => [
                    i.id,
                    i.reference + ' · ' + i.name + ' · ' + i.plan.terms.product,
                  ])}
                  onChange={choose}
                />
              ) : (
                <p>No eligible lines.</p>
              ))}
          </div>
          {(action === 'New' || selected) && (
            <Price
              key={action + selected?.id}
              action={action}
              original={selected}
              view={view}
              review={review}
            />
          )}
        </section>
      )}
    </>
  )
}
function Price({ view, review, action, original: i }: Props & { action: Action; original?: Line }) {
  const { busy, save } = useApp()
  const { period, book } = view,
    unit = book.currency
  const [query, search] = useState(''),
    [customer, pick] = useState('')
  const accounts = useData<Page>(
    !i
      ? 'query?' + new URLSearchParams({ table: 'account', state: 'Active', limit: '100', q: query })
      : '',
    query ? 150 : 0,
  )
  const parent = useData<Item>(i && action !== 'Reduce' ? 'records/' + i.customer : '')
  const account = i ? parent : accounts?.rows.find((r) => r.id === customer)
  const renew = action === 'Renew',
    cut = action === 'Reduce',
    fixed = cut || action === 'Expand'
  const min = i && i.start > period ? i.start : period
  const [start, begin] = useState(renew ? i!.plan.until : min)
  const [rate, price] = useState(i?.plan.terms.rate ?? '')
  const [seats, count] = useState(renew ? i!.plan.remaining : 1)
  const [duration, resize] = useState(12)
  const months = fixed && start ? monthIndex(i!.plan.until) - monthIndex(start) : duration
  let total = 0n
  try {
    if (rate && months > 0 && seats > 0) total = seatPrice(rate, unit, seats, months)
  } catch {
    total = 0n
  }
  const excessive = cut && (total > BigInt(i!.open) || total > BigInt(i!.deferred))
  const acceptable =
    total > 0n && !excessive && view.receivables.reconciled && (cut || account?.state === 'Active')
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!acceptable) return
        const f = Object.fromEntries(new FormData(e.currentTarget))
        const amount = decimal(total, unit)
        const agreement = f.agreement
        const document = cut
          ? { kind: 'Credit', invoice: i!.id, amount, reduction: { seats, effective: start, agreement } }
          : {
              kind: 'Invoice',
              amount,
              months,
              start,
              due: f.due,
              account: { id: account!.id, version: account!.version },
              terms: {
                action,
                ...(i ? { previous: i.id } : {}),
                product: i?.plan.terms.product || f.product,
                agreement,
                rate,
                seats,
              },
            }
        if (
          await save(
            'ledger',
            { action: 'bill', book: book.code, period, reference: f.reference, memo: f.memo, document },
            'Sent for controller review',
          )
        )
          review()
      }}
    >
      <div className="formgrid">
        {!i && (
          <>
            {(query || Number(accounts?.total) > 100) && (
              <label>
                Find customer
                <input
                  value={query}
                  onChange={(e) => {
                    search(e.target.value)
                    pick('')
                  }}
                />
              </label>
            )}
            <Select
              required
              label="Subscription customer"
              value={customer}
              onChange={pick}
              placeholder="Select active customer"
              options={(accounts?.rows ?? []).map((a) => [a.id, a.title + ' · ' + a.id])}
            />
            <label>
              Product or service
              <input required name="product" maxLength={120} />
            </label>
          </>
        )}
        <label>
          Signed agreement reference
          <input name="agreement" required maxLength={120} />
        </label>
        <label>
          {cut ? 'Credit' : 'Invoice'} reference
          <input name="reference" required maxLength={80} />
        </label>
        <label>
          Effective month
          <input
            type="month"
            required
            value={start}
            onChange={(e) => begin(e.target.value)}
            min={min}
            max={fixed ? shiftMonth(i!.plan.until, -1) : undefined}
            readOnly={renew}
          />
        </label>
        <label>
          Service months
          <input
            type="number"
            min={1}
            max={120}
            required
            value={months || ''}
            readOnly={fixed}
            onChange={(e) => resize(+e.target.value)}
          />
        </label>
        <label>
          Seat count
          <input
            type="number"
            required
            value={seats || ''}
            min={1}
            max={cut ? i!.plan.remaining : 1000000}
            readOnly={renew}
            onChange={(e) => count(+e.target.value)}
          />
        </label>
        <label>
          Monthly price per seat
          <input
            type="number"
            required
            min={10 ** -scale[unit]}
            step={10 ** -scale[unit]}
            readOnly={fixed}
            value={rate}
            onChange={(e) => price(e.target.value)}
          />
        </label>
        {!cut && (
          <label>
            Invoice due date
            <input
              type="date"
              name="due"
              min={period + '-01'}
              defaultValue={periodEnd(period)}
              required
            />
          </label>
        )}
        <label>
          Evidence or reason
          <input name="memo" required maxLength={240} />
        </label>
      </div>
      {excessive && (
        <p className="danger">
          The credit exceeds the open or deferred balance. Review posted payments and earnings.
        </p>
      )}
      <div className="appLine">
        <strong>
          {cut ? 'Credit' : 'Invoice'} · {displayAmount(total, unit)} {unit}
        </strong>
        <button className="btn primary" disabled={busy || !acceptable}>
          Submit subscription journal
        </button>
      </div>
    </form>
  )
}
