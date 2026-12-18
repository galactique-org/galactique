import { useState } from 'react'
import { Download, ReceiptText } from 'lucide-react'
import { displayAmount, scale } from '../shared/ledger'
import type { Currency } from '../shared/ledger'
import { splitReceipt } from '../shared/expenses'
import type { Receipt, ExpenseView, Claim, Charge } from '../shared/expenses'
import { digest } from '../shared/staging'
import { Select, api, download, useApp } from './common'
import { useResource } from './data'

const blank = (date: string, unit: Currency): Receipt => ({
  merchant: '',
  date,
  unit,
  total: '',
  converted: '',
})
const fields = (r: Receipt) => ({
  merchant: r.merchant,
  date: r.date,
  unit: r.unit,
  total: r.total,
  converted: r.converted,
})
function ReceiptFields({
  r,
  update,
  today,
  unit,
  locked,
}: {
  r: Receipt
  update: (r: Receipt) => void
  today: string
  unit: Currency
  locked?: boolean
}) {
  const step = 10 ** -scale[r.unit],
    second = 10 ** -scale[unit]
  return (
    <>
      <label>
        Merchant
        <input
          required
          maxLength={160}
          value={r.merchant}
          readOnly={locked}
          onChange={(e) => update({ ...r, merchant: e.target.value })}
        />
      </label>
      <label>
        Expense date
        <input
          required
          type="date"
          value={r.date}
          max={today}
          readOnly={locked}
          onChange={(e) => update({ ...r, date: e.target.value })}
        />
      </label>
      <Select
        label="Receipt currency"
        options={Object.keys(scale)}
        value={r.unit}
        disabled={locked}
        onChange={(val) => update({ ...r, unit: val as Currency })}
      />
      <label>
        Receipt total in {r.unit}
        <input
          required
          type="number"
          step={step}
          min={step}
          value={r.total}
          readOnly={locked}
          onChange={(e) => update({ ...r, total: e.target.value })}
        />
      </label>
      <label>
        Statement total in {unit}
        <input
          required
          type="number"
          step={second}
          min={second}
          value={r.converted}
          readOnly={locked}
          onChange={(e) => update({ ...r, converted: e.target.value })}
        />
      </label>
    </>
  )
}
function Assign({ data }: { data: ExpenseView }) {
  const { busy, save } = useApp()
  const [code, set] = useState(data.owned[0].code),
    [worker, choose] = useState('')
  const book = data.owned.find((b) => b.code === code) ?? data.owned[0]
  const [card, mode] = useState(false),
    [receipt, update] = useState(blank(data.today, book.currency))
  return (
    <section className="card pad stack">
      <h2>Expense access and card charges</h2>
      <p>
        Enable claims for a worker or enter an individual company card transaction. Use the transaction
        reference only. Keep card numbers out of this workspace.
      </p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const reference = new FormData(e.currentTarget).get('reference')
          if (
            await save(
              'expenses',
              {
                book: book.code,
                worker,
                ...(card ? { action: 'charge', receipt, reference } : { action: 'enroll' }),
              },
              card ? 'Charge assigned' : 'Claims enabled',
            )
          ) {
            choose('')
            mode(false)
            update(blank(data.today, book.currency))
          }
        }}
      >
        <div className="formgrid">
          <Select
            label="Expense book"
            options={data.owned.map((b) => [b.code, b.code + ' · ' + b.currency])}
            value={book.code}
            onChange={(v) => {
              set(v)
              update(blank(data.today, data.owned.find((b) => b.code === v)!.currency))
            }}
          />
          <Select
            label="Expense worker"
            required
            value={worker}
            onChange={choose}
            options={data.workers.map((w) => [w.id, w.account])}
            placeholder="Choose a worker"
          />
          <Select
            label="Setup"
            value={card ? 'card' : 'enroll'}
            onChange={(v) => mode(v === 'card')}
            options={[
              ['enroll', 'Enable reimbursements'],
              ['card', 'Assign card transaction'],
            ]}
          />
          {card && (
            <>
              <label>
                Statement reference
                <input name="reference" maxLength={64} required />
              </label>
              <ReceiptFields r={receipt} update={update} today={data.today} unit={book.currency} />
            </>
          )}
        </div>
        <div>
          <button className="btn primary" disabled={busy || !worker}>
            {card ? 'Assign charge' : 'Enable claims'}
          </button>
        </div>
      </form>
    </section>
  )
}
function Submit({
  book,
  today,
  charge,
  previous,
}: {
  book: { code: string; currency: Currency }
  today: string
  charge?: Charge
  previous?: Claim
}) {
  const { save, busy, notify } = useApp()
  const [r, update] = useState<Receipt>(
    charge || previous ? fields((charge ?? previous)!) : blank(today, book.currency),
  )
  const [personal, portion] = useState(previous?.personalInput ?? '0'),
    [id, reset] = useState(() => crypto.randomUUID())
  const [loading, setLoading] = useState(false)
  const locked = !!(charge || previous?.charge)
  let preview: ReturnType<typeof splitReceipt> | undefined
  try {
    preview = splitReceipt(r, personal, book.currency)
  } catch {}
  return (
    <form
      className="stack"
      key={id}
      onSubmit={async (e) => {
        e.preventDefault()
        if (!preview) return
        setLoading(true)
        try {
          const f = new FormData(e.currentTarget)
          const file = f.get('receipt') as File
          if (file.size > 375000) throw Error('Choose a receipt up to 375 KB.')
          let bytes: string | undefined
          if (file.size) {
            const a = new Uint8Array(await file.arrayBuffer())
            let body = ''
            for (let j = 0; j < a.length; j += 16384)
              body += String.fromCharCode(...a.subarray(j, j + 16384))
            bytes = btoa(body)
          }
          const result = await save(
            'expenses',
            {
              action: 'submit',
              id: previous?.id ?? id,
              book: book.code,
              version: previous?.version ?? 0,
              charge: previous?.charge ?? charge?.reference,
              receipt: r,
              personal,
              purpose: f.get('purpose'),
              bytes,
            },
            'Claim submitted',
          )
          if (result && !previous && !charge) {
            reset(crypto.randomUUID())
            portion('0')
            update(blank(today, book.currency))
          }
        } catch (e) {
          notify((e as Error).message, true)
        } finally {
          setLoading(false)
        }
      }}
    >
      <div className="formgrid">
        <ReceiptFields r={r} update={update} unit={book.currency} today={today} locked={locked} />
        <label>
          Personal portion in {r.unit}
          <input
            required
            type="number"
            min={0}
            step={10 ** -scale[r.unit]}
            value={personal}
            onChange={(e) => portion(e.target.value)}
          />
        </label>
        <label>
          Business purpose
          <input name="purpose" maxLength={240} required defaultValue={previous?.purpose} />
        </label>
        <label>
          {previous ? 'Replace receipt (optional)' : 'Receipt file · up to 375 KB'}
          <input type="file" name="receipt" required={!previous} />
        </label>
      </div>
      {preview ? (
        <strong>
          {locked ? 'Company expense' : 'Reimbursement'} · {displayAmount(preview.net, book.currency)}{' '}
          {book.currency} · Personal {displayAmount(preview.personal, book.currency)} {book.currency}
        </strong>
      ) : (
        <p>Enter both totals. For the same currency the amounts must agree.</p>
      )}
      <div>
        <button className="btn primary" disabled={busy || loading || !preview}>
          {previous ? 'Resubmit claim' : 'Submit claim'}
        </button>
      </div>
    </form>
  )
}
function ClaimRow({ claim: c, today }: { claim: ExpenseView['claims'][number]; today: string }) {
  const { save, busy, user, notify } = useApp()
  const [note, reason] = useState(''),
    [proof, set] = useState('')
  const ref = { id: c.id, version: c.version }
  const review = (approve: boolean) =>
    save(
      'expenses',
      { action: 'review', ...ref, approve, reason: note },
      approve ? 'Approved for finance' : 'Returned for correction',
    )
  async function receipt() {
    try {
      const file = await api('expenses?receipt=' + c.id)
      const bytes = Uint8Array.from(atob(file.bytes), (v) => v.charCodeAt(0))
      if ((await digest(bytes)) !== c.digest) throw Error('Receipt digest differs. Refresh the claim.')
      download('receipt-' + c.id + '.bin', bytes, 'application/octet-stream')
    } catch (e) {
      notify((e as Error).message, true)
    }
  }
  return (
    <div className="enterpriseLine stack">
      <div className="appLine">
        <strong>
          {c.account} · {c.merchant} · {c.book}
        </strong>
        <span
          className={
            'badge ' + (c.status === 'Posted' ? 'green' : c.status === 'Returned' ? 'orange' : 'blue')
          }
        >
          {c.status}
        </span>
      </div>
      <p>
        {c.date} · {c.purpose} · {c.charge ? 'Company card ' + c.charge : 'Personal payment'}
      </p>
      <p>
        Receipt {c.total} {c.unit} · Personal {c.personalInput} {c.unit} · Statement {c.converted}{' '}
        {c.currency} · Business {displayAmount(c.net, c.currency)} {c.currency}
      </p>
      <div>
        <button className="btn" onClick={receipt}>
          <Download />
          Receipt · {c.digest.slice(0, 12)}
        </button>
      </div>
      {c.status === 'Posted' && <small>Expense ID · {c.id}</small>}
      {c.reviewed && (
        <small>
          Manager · {c.reviewed.manager} · {c.reviewed.reason}
        </small>
      )}
      {c.posting && (
        <small>
          Journal · {c.posting.reference} · {c.posting.period}{' '}
          {c.posting.proof && ' · ' + c.posting.proof}
        </small>
      )}
      {c.decision && (
        <small>
          Finance · {c.decision.actor} · {c.decision.reason}
        </small>
      )}
      {c.canReview && c.status === 'Submitted' && (
        <div className="chipRow">
          <label>
            Review note
            <input value={note} onChange={(e) => reason(e.target.value)} maxLength={240} />
          </label>
          <button className="btn primary" disabled={busy || !note.trim()} onClick={() => review(true)}>
            Approve claim
          </button>
          <button className="btn" disabled={busy || !note.trim()} onClick={() => review(false)}>
            Return claim
          </button>
        </div>
      )}
      {c.canPost && c.status === 'Approved' && (
        <>
          <p>
            {c.charge
              ? 'Prepare a payable for the card balance and track any personal share as due from the employee.'
              : 'Enter evidence of a completed reimbursement. This action records a proposed journal. It cannot send a payment.'}
          </p>
          <div className="chipRow">
            {!c.charge && (
              <label>
                Payment reference
                <input value={proof} maxLength={64} onChange={(e) => set(e.target.value)} />
              </label>
            )}
            <button
              className="btn primary"
              disabled={busy || (!c.charge && !proof.trim())}
              onClick={() =>
                save(
                  'expenses',
                  { action: 'post', ...ref, ...(!c.charge ? { proof } : {}) },
                  'Journal ready for controller review',
                )
              }
            >
              Prepare expense journal
            </button>
          </div>
        </>
      )}
      {c.status === 'Returned' && user.name === c.account && (
        <Submit book={{ code: c.book, currency: c.currency }} today={today} previous={c} />
      )}
    </div>
  )
}
export function Expenses() {
  const { user } = useApp()
  const state = useResource<ExpenseView>('expenses')
  const [selection, set] = useState('')
  if (!state?.data) return <p>{state?.error || 'Loading expenses…'}</p>
  const data = state.data
  const options = [
    ...data.charges.map((c) => ({
      key: c.book + ':' + c.reference,
      label: c.book + ' · Card ' + c.reference + ' · ' + c.merchant,
      book: { code: c.book, currency: c.currency },
      charge: c,
    })),
    ...data.books.map((book) => ({
      key: book.code,
      label: book.code + ' · Personal payment',
      book,
      charge: undefined,
    })),
  ]
  const option = options.find((o) => o.key === selection) ?? options[0]
  return (
    <>
      {data.owned.length > 0 && <Assign data={data} />}
      {option && (
        <section className="card pad stack">
          <div className="chipRow">
            <ReceiptText />
            <h2>Report an expense</h2>
          </div>
          <p>
            Use synthetic receipts only. The business share uses the ratio between the statement and
            receipt amounts, rounded to the nearest minor unit.
          </p>
          <Select
            label="Payment source"
            value={option.key}
            options={options.map((o) => [o.key, o.label])}
            onChange={set}
          />
          <Submit key={option.key} book={option.book} today={data.today} charge={option.charge} />
        </section>
      )}
      <section className="card pad stack">
        <h2>Expense claims · {data.claims.length}</h2>
        {data.worker && !option && <p>Ask the book owner to enable claims for {user.name}.</p>}
        {!data.claims.length && <p>No expense claims to review.</p>}
        {data.claims.map((c) => (
          <ClaimRow claim={c} key={c.id + c.version} today={data.today} />
        ))}
      </section>
    </>
  )
}
