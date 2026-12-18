import { useState } from 'react'
import { download } from './common'
import type { StudioStats } from '../shared/specialists'
import { statement, type Rate } from '../shared/costs'

export function Costs({ monthly }: { monthly: StudioStats['monthly'] }) {
  const current = new Date().toISOString().slice(0, 7)
  const [month, choose] = useState(current)
  const months = [...new Set([current, ...monthly.map((u) => u.month)])]
  return (
    <section className="stack">
      <h2>Monthly costs</h2>
      <p>
        Installation totals by UTC request month, starting when metering was installed. Only aggregate
        counts are kept here. Deleting a conversation leaves these totals intact.
      </p>
      <label>
        Usage month
        <select value={month} onChange={(e) => choose(e.target.value)}>
          {months.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <Estimate key={month} month={month} usage={monthly.filter((u) => u.month === month)} />
    </section>
  )
}
function Estimate({ month, usage }: { month: string; usage: StudioStats['monthly'] }) {
  const [rates, set] = useState<Record<string, Rate>>({})
  const [hosting, host] = useState('')
  const [storage, store] = useState('')
  let result
  let issue = ''
  try {
    result = statement(month, usage, rates, hosting, storage)
  } catch (e) {
    issue = (e as Error).message
  }
  const missing = usage.reduce((n, u) => n + u.missing, 0)
  return (
    <>
      <div className="formgrid">
        <label>
          Hosting USD
          <input
            inputMode="decimal"
            value={hosting}
            onChange={(e) => host(e.target.value)}
            placeholder="0.00"
          />
        </label>
        <label>
          Storage USD
          <input
            inputMode="decimal"
            value={storage}
            onChange={(e) => store(e.target.value)}
            placeholder="0.00"
          />
        </label>
      </div>
      {!usage.length && <p>No metered provider requests for this month.</p>}
      {usage.map((u) => (
        <article className="opsFocus stack" key={u.model}>
          <h3>
            {u.model} · {u.requests} request attempts
          </h3>
          <p>
            {u.input.toLocaleString()} input tokens including {u.cached.toLocaleString()} cached ·{' '}
            {u.output.toLocaleString()} output tokens
          </p>
          <div className="formgrid">
            {(['input', 'cached', 'output'] as const).map((key, i) => (
              <label key={key}>
                {['Input', 'Cached input', 'Output'][i]} USD / million
                <input
                  inputMode="decimal"
                  value={Object.hasOwn(rates, u.model) ? rates[u.model][key] || '' : ''}
                  onChange={(e) =>
                    set({ ...rates, [u.model]: { ...rates[u.model], [key]: e.target.value } })
                  }
                />
              </label>
            ))}
          </div>
        </article>
      ))}
      {!!missing && (
        <p className="tsWarn" role="status">
          Partial estimate. {missing} request attempts have no counts yet, including failures and
          requests in flight. Their costs are unknown.
        </p>
      )}
      {result ? (
        <div className="opsFocus stack">
          <strong>Estimated cost · ${result.estimatedUSD}</strong>
          <span>Includes ${result.tokenUSD} in recorded token usage.</span>
          <div>
            <button
              className="btn"
              onClick={() => download('costs-' + month + '.json', JSON.stringify(result, null, 2))}
            >
              Download estimate
            </button>
          </div>
        </div>
      ) : (
        <small>{issue}</small>
      )}
      <small>
        Enter actual expenses and rates from your provider. Use 0 when included elsewhere. Values stay in
        this view and reset when you switch months. No markup or automatic charges. Compare the estimate
        with the provider invoice.
      </small>
    </>
  )
}
