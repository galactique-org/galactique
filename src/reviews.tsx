import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Heading, Filter, Empty, useApp } from './common'
import { subjects } from '../shared/reviews'
import type { Subject } from '../shared/reviews'
import type { review } from '../server/reviews'
import { useResource } from './data'
type Summary = Awaited<ReturnType<typeof review>>
function Review({ table }: { table: Subject }) {
  const { show, save, busy, create } = useApp()
  const [q, filter] = useState('')
  const [candidate, select] = useState<Summary['entries'][number]>()
  const [year, choose] = useState(new Date().getUTCFullYear())
  const [budget, cost] = useState('')
  const [reason, write] = useState('')
  const response = useResource<Summary>(
    'reviews/' + table + '?' + new URLSearchParams({ q, year: String(year) }),
    120,
  )
  const data = response?.data
  return (
    <div className="pad stack">
      <div className="appLine">
        <Filter
          value={q}
          change={(v) => {
            filter(v)
            select(undefined)
          }}
          hint="Filter records…"
        />
        {table === 'energy' && (
          <label>
            Report year
            <select value={year} onChange={(e) => choose(+e.target.value)}>
              {Array.from(
                { length: new Date().getUTCFullYear() - 1998 },
                (_, i) => new Date().getUTCFullYear() + 1 - i,
              ).map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
        )}
        <button className="btn" onClick={() => create(table)}>
          <Plus />
          New record
        </button>
      </div>
      <p>{subjects[table][2]}</p>
      {response?.error ? (
        <p role="alert">{response.error}</p>
      ) : !data ? (
        <p>Loading report…</p>
      ) : (
        <>
          {data.partial && (
            <p role="alert">
              Partial report. Only the latest {data.reviewed} of {data.total} records are included.
              Narrow your search before using the totals.
            </p>
          )}
          {!!data.excluded && (
            <p role="alert">Excluded from totals · {data.excluded} records need review.</p>
          )}
          <div className="opsStats">
            {Object.entries(data.totals).map(([label, n]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          {table === 'energy' && (
            <small>
              Compare site and period coverage before interpreting a change. Reports use supplied
              emissions without conversion factors.
            </small>
          )}
          {candidate && (
            <form
              className="opsFocus stack"
              onSubmit={async (e) => {
                e.preventDefault()
                const result = await save(
                  'reviews/application',
                  { id: candidate.id, version: candidate.version, reason, budget },
                  'Demand created',
                )
                if (result) {
                  select(undefined)
                  show(result.id)
                }
              }}
            >
              <h2>New demand · {candidate.title}</h2>
              <p>{candidate.detail}</p>
              <label>
                Implementation budget in USD
                <input
                  required
                  min="0"
                  max="100000000000"
                  step="0.01"
                  type="number"
                  value={budget}
                  onChange={(e) => cost(e.target.value)}
                />
              </label>
              <label>
                Business case
                <textarea
                  rows={3}
                  required
                  maxLength={1200}
                  value={reason}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              <div className="row wrap">
                <button className="btn primary" disabled={busy || !reason.trim()}>
                  Create draft demand
                </button>
                <button type="button" className="btn" onClick={() => select(undefined)}>
                  Cancel
                </button>
              </div>
            </form>
          )}
          {data.entries.map((r) => (
            <div className="workloadLine" key={r.id}>
              <div>
                <button className="link" onClick={() => show(r.id)}>
                  {r.title}
                </button>
                <small>
                  {r.id} · {r.state}
                </small>
              </div>
              <span>{r.detail}</span>
              {r.candidate ? (
                <button
                  className="btn tint"
                  disabled={!!candidate}
                  onClick={() => {
                    cost('')
                    write('')
                    select(r)
                  }}
                >
                  Plan demand
                </button>
              ) : (
                r.alert && <b>Review</b>
              )}
            </div>
          ))}
          {!data.entries.length && <Empty>No matching records in this report</Empty>}
        </>
      )}
    </div>
  )
}
export function ReviewReports({ choices }: { choices: Subject[] }) {
  const [table, set] = useState<Subject>(choices[0])
  const active = choices.includes(table) ? table : choices[0]
  return (
    <>
      <Heading
        title="Operational reports"
        sub="Review exceptions and open the records behind each total."
      />
      <div className="card responsePage">
        <div className="productTabs">
          {choices.map((t) => (
            <button key={t} aria-pressed={t === active} onClick={() => set(t)}>
              {subjects[t][0]}
            </button>
          ))}
        </div>
        <Review key={active} table={active} />
      </div>
    </>
  )
}
