import { useState } from 'react'
import { displayAmount, minor, scale } from '../shared/ledger'
import type { Ledger, Entry } from '../shared/ledger'
import { decimal, periodEnd } from '../shared/receivables'
import type { BillingInput } from '../shared/receivables'
import { Select, useApp } from './common'
import { useData, type Page } from './data'

export function BillingEvidence({ entry, view }: { entry: Entry; view: Ledger }) {
  const doc = entry.billing
  if (!doc) return null
  const s = view.receivables
  const source = (id: string) => [...s.invoices, ...s.receipts].find((i) => i.id === id)?.reference ?? id
  return (
    <div className="notice">
      <strong>
        {doc.kind} · {doc.name} ({doc.customer})
      </strong>
      {doc.kind === 'Invoice' && (
        <p>
          Due {doc.due} · {doc.months} service months from {doc.start}
        </p>
      )}
      {doc.kind === 'Invoice' && doc.terms && (
        <p>
          {doc.terms.action} · {doc.terms.product} · {doc.terms.seats} seats × {doc.terms.rate} per month
          · Agreement {doc.terms.agreement}
          {doc.terms.previous ? ' · From ' + source(doc.terms.previous) : ''}
        </p>
      )}
      {doc.kind === 'Credit' && doc.reduction && (
        <p>
          Reduce by {doc.reduction.seats} seats from {doc.reduction.effective} · Agreement{' '}
          {doc.reduction.agreement}
        </p>
      )}
      {doc.kind === 'Apply' && (
        <p>
          Receipt {source(doc.receipt)} ·{' '}
          {doc.allocations.map((a) => source(a.invoice) + ' → ' + a.amount).join(' · ')}
        </p>
      )}
      {(doc.kind === 'Credit' || doc.kind === 'Earn') && <p>Invoice {source(doc.invoice)}</p>}
    </div>
  )
}
export function Receivables({ view, review }: { view: Ledger; review: () => void }) {
  const { user, save, busy } = useApp()
  const [kind, operation] = useState<BillingInput['kind']>('Invoice')
  const [id, choose] = useState(''),
    [customer, pick] = useState(''),
    [term, search] = useState('')
  const { book, period, receivables: s } = view
  const owner = book.owner === user.name
  const accounts = useData<Page>(
    owner && period === view.current
      ? 'query?' + new URLSearchParams({ table: 'account', state: 'Active', q: term, limit: '100' })
      : '',
    term ? 150 : 0,
  )
  const account = accounts?.rows.find((a) => a.id === customer)
  const pending = view.entries.filter((e) => e.billing && !e.decision).length
  const unit = book.currency
  const show = (n: string) => displayAmount(n, unit)
  const apply = s.receipts.find((r) => r.id === id)
  const selected = s.invoices.find((i) => i.id === id)
  const amountProps = { type: 'number', min: 10 ** -scale[unit], step: 10 ** -scale[unit] }
  const [splits, change] = useState<Record<string, string>>({})
  const reset = () => {
    choose('')
    pick('')
    search('')
    change({})
  }
  const matches = s.invoices.filter((i) => i.customer === apply?.customer && BigInt(i.open) > 0n)
  const allocations = matches
    .filter((i) => splits[i.id])
    .map((i) => ({ invoice: i.id, amount: splits[i.id] }))
  let remainder = 0n
  if (apply)
    try {
      remainder = BigInt(apply.available) - allocations.reduce((n, a) => n + minor(a.amount, unit), 0n)
    } catch {
      remainder = -1n
    }
  return (
    <>
      <section className="card pad stack">
        <div className="appLine">
          <h2>Customer balances · {unit}</h2>
          <span className={'badge ' + (s.reconciled ? 'green' : 'orange')}>
            {s.reconciled ? 'Reconciled' : 'Control accounts differ'}
          </span>
        </div>
        <p>
          Posted amounts through {s.asOf}. Aging uses the final day of the selected month. Receipts stay
          unapplied until a controller posts the allocation.
        </p>
        <div className="enterpriseStats">
          {Object.entries({
            'Open invoices': s.open,
            'Past due': s.overdue,
            'Unapplied cash': s.available,
            Deferred: s.deferred,
            'Eligible to earn': s.ready,
          }).map(([label, n]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{show(n)}</strong>
            </div>
          ))}
        </div>
        {!!pending && (
          <button className="link" onClick={review}>
            Review pending billing journals · {pending}
          </button>
        )}
      </section>
      {owner && period === view.current && (
        <form
          key={kind}
          className="card pad stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const f = Object.fromEntries(new FormData(e.currentTarget))
            const base = {
              account: account && { id: account.id, version: account.version },
              amount: f.amount,
            }
            const document =
              kind === 'Invoice'
                ? { kind, ...base, due: f.due, start: f.start, months: Number(f.months) }
                : kind === 'Receipt'
                  ? { kind, ...base }
                  : kind === 'Apply'
                    ? { kind, receipt: id, allocations }
                    : {
                        kind,
                        invoice: id,
                        amount: kind === 'Earn' ? decimal(selected!.ready, unit) : f.amount,
                      }
            if (
              await save(
                'ledger',
                {
                  action: 'bill',
                  book: book.code,
                  period,
                  reference: f.reference,
                  memo: f.memo,
                  document,
                },
                'Journal submitted for controller review',
              )
            ) {
              reset()
              review()
            }
          }}
        >
          <div className="appLine">
            <h2>Prepare billing journal</h2>
            <Select
              label="Billing action"
              value={kind}
              onChange={(v) => {
                reset()
                operation(v as BillingInput['kind'])
              }}
              options={[
                ['Invoice', 'Issue invoice'],
                ['Receipt', 'Record customer receipt'],
                ['Apply', 'Allocate cash'],
                ['Credit', 'Issue credit memo'],
                ['Earn', 'Recognize revenue'],
              ]}
            />
          </div>
          <div className="formgrid">
            <label>
              Document reference
              <input required name="reference" maxLength={80} placeholder="INV-001" />
            </label>
            <label>
              Evidence or reason
              <input required name="memo" maxLength={240} />
            </label>
            {(kind === 'Invoice' || kind === 'Receipt') && (
              <>
                {(term || Number(accounts?.total) > 100) && (
                  <label>
                    Find active account
                    <input
                      value={term}
                      onChange={(e) => {
                        search(e.target.value)
                        pick('')
                      }}
                    />
                  </label>
                )}
                <label>
                  Customer
                  <Select
                    label="Billing customer"
                    required
                    value={customer}
                    onChange={pick}
                    placeholder="Select active account"
                    options={(accounts?.rows ?? []).map((a) => [a.id, a.title + ' · ' + a.id])}
                  />
                </label>
              </>
            )}
            {kind === 'Invoice' && (
              <>
                <label>
                  Due date
                  <input
                    required
                    type="date"
                    min={period + '-01'}
                    defaultValue={periodEnd(period)}
                    name="due"
                  />
                </label>
                <label>
                  Service start
                  <input required type="month" min={period} defaultValue={period} name="start" />
                </label>
                <label>
                  Service months
                  <input type="number" name="months" defaultValue={1} min={1} max={120} required />
                </label>
              </>
            )}
            {(kind === 'Credit' || kind === 'Earn') && (
              <label>
                Invoice
                <Select
                  label="Posted invoice"
                  value={id}
                  required
                  onChange={choose}
                  placeholder="Select invoice"
                  options={s.invoices
                    .filter((i) =>
                      kind === 'Earn'
                        ? BigInt(i.ready) > 0n
                        : !i.plan && BigInt(i.open) > 0n && BigInt(i.deferred) > 0n,
                    )
                    .map((i) => [i.id, i.reference + ' · ' + i.name])}
                />
              </label>
            )}
            {kind === 'Apply' && (
              <label>
                Receipt
                <Select
                  label="Posted receipt"
                  value={id}
                  required
                  onChange={(v) => {
                    choose(v)
                    change({})
                  }}
                  placeholder="Select receipt"
                  options={s.receipts
                    .filter((r) => BigInt(r.available) > 0n)
                    .map((r) => [r.id, r.reference + ' · ' + r.name + ' · ' + show(r.available)])}
                />
              </label>
            )}
            {kind !== 'Apply' && kind !== 'Earn' && (
              <label>
                Amount in {unit}
                <input required name="amount" {...amountProps} />
              </label>
            )}
          </div>
          {kind === 'Apply' && apply && (
            <>
              <p>Split the receipt among open invoices for {apply.name}. Leave unused amounts blank.</p>
              {matches.map((i) => (
                <div className="appLine" key={i.id}>
                  <strong>
                    {i.reference} · {show(i.open)} open
                  </strong>
                  <input
                    aria-label={'Allocate to ' + i.reference}
                    {...amountProps}
                    max={decimal(i.open, unit)}
                    value={splits[i.id] ?? ''}
                    onChange={(e) => change({ ...splits, [i.id]: e.target.value })}
                  />
                </div>
              ))}
              <strong>
                {remainder < 0n
                  ? 'Check amounts against the receipt'
                  : displayAmount(remainder, unit) + ' remains unapplied'}
              </strong>
            </>
          )}
          {kind === 'Earn' && selected && (
            <p>
              Recognize {show(selected.ready)} through {period} against {show(selected.deferred)}{' '}
              deferred. Review the performance evidence first.
            </p>
          )}
          {kind === 'Credit' && selected && (
            <p>
              Limit the credit to both the open balance ({show(selected.open)}) and the unearned balance
              ({show(selected.deferred)}).
            </p>
          )}
          <div>
            <button
              className="btn primary"
              disabled={
                busy ||
                !s.reconciled ||
                (kind === 'Apply' && (!allocations.length || remainder < 0n)) ||
                ((kind === 'Invoice' || kind === 'Receipt') && !account)
              }
            >
              Submit billing journal
            </button>
          </div>
        </form>
      )}
      <section className="card pad stack">
        <h2>Customer invoices · {s.invoices.length}</h2>
        {!s.invoices.length && <p>Posted invoices will appear here.</p>}
        {s.invoices.map((i) => (
          <div className="enterpriseLine" key={i.id}>
            <div className="appLine">
              <strong>
                {i.reference} · {i.name}
              </strong>
              <span className={'badge ' + (!BigInt(i.open) ? 'green' : i.aging ? 'orange' : 'blue')}>
                {BigInt(i.open) === 0n
                  ? 'Settled'
                  : show(i.open) + ' open' + (i.aging ? ' · ' + i.aging + ' days late' : '')}
              </span>
            </div>
            <p>
              Due {i.due} · Billed {show(i.amount)} · Credit {show(i.credit)} · Applied {show(i.paid)}
            </p>
            <p>
              {i.months} months from {i.start} · Earned {show(i.earned)} · Deferred {show(i.deferred)} ·
              Eligible {show(i.ready)}
            </p>
          </div>
        ))}
        <h2>Receipts · {s.receipts.length}</h2>
        {s.receipts.map((r) => (
          <div className="appLine enterpriseLine" key={r.id}>
            <strong>
              {r.reference} · {r.name}
            </strong>
            {show(r.available)} of {show(r.amount)} unapplied
          </div>
        ))}
      </section>
    </>
  )
}
