import { useState } from 'react'
import { ArrowRight, CalendarPlus, Plus, RadioTower, ShieldCheck } from 'lucide-react'
import { useApp, Heading, Select, Empty, Filter, stamp } from './common'
import { useData } from './data'
import { groups } from '../shared/model'
import type { Item } from '../shared/model'
import { tabsFor, views } from '../shared/response'
import type { ResponseDesk } from '../server/response'

type Result<K extends 'services' | 'shifts' | 'problems' | 'drills'> = Awaited<
  ReturnType<ResponseDesk[K]>
>
const ref = ({ id, version }: { id: string; version: number }) => ({ id, version })
const minutes = (n: number) => Math.round(n / 6000) / 10 + ' min'
const clock = (n: number) => new Date(n).toISOString().slice(5, 16).replace('T', ' ')
function Services() {
  const { show, create } = useApp()
  const [days, set] = useState('30')
  const data = useData<Result<'services'>>('response/services?days=' + days)
  const [selected, pick] = useState('')
  if (!data) return <p>Checking service records…</p>
  const active = data.services.find((s) => s.id === selected) || data.services[0]
  return (
    <>
      <div className="appLine">
        <h2>Availability</h2>
        <div className="row wrap">
          <Select
            label="Observation window"
            options={['7', '30', '90'].map((n) => [n, n + ' days'])}
            value={days}
            onChange={set}
          />
          <button className="btn" onClick={() => create('service')}>
            <Plus />
            Service
          </button>
        </div>
      </div>
      <p>
        Based on logged outage intervals through {clock(data.now)} UTC. Overlapping outages count once.
      </p>
      {!active && <Empty>Activate a business service to start monitoring.</Empty>}
      <div className="responseSplit">
        <div>
          {data.services.map((s) => (
            <button
              className="svcRow"
              key={s.id}
              aria-pressed={s.id === active?.id}
              onClick={() => pick(s.id)}
            >
              <span>
                <b>{s.title}</b>
                <strong className={s.invalid ? 'warn' : (s.remaining ?? 0) < 0 ? 'breach' : ''}>
                  {s.invalid ? 'Incomplete' : s.percent.toFixed(3) + '%'}
                </strong>
              </span>
              <span>
                <small>{s.target ? 'Target ' + s.target + '%' : 'No target'}</small>
                <small>
                  {s.incidents} {s.incidents === 1 ? 'outage' : 'outages'}
                </small>
              </span>
            </button>
          ))}
          {data.total > data.services.length && (
            <small>
              Showing {data.services.length} of {data.total} services.
            </small>
          )}
        </div>
        {active && (
          <div className="opsFocus stack">
            <button className="link" onClick={() => show(active.id)}>
              {active.id} · {active.title} ↗
            </button>
            <div className="opsStats">
              <div>
                <small>Recorded downtime</small>
                <strong>{minutes(active.loss)}</strong>
              </div>
              <div>
                <small>Allowed downtime</small>
                <strong>{active.budget === null ? 'No target' : minutes(active.budget)}</strong>
              </div>
            </div>
            {active.invalid ? (
              <p className="notice">
                {active.invalid} incomplete outage intervals. Correct the dates before evaluating the
                target.
              </p>
            ) : active.remaining !== null ? (
              <div>
                <div className="opsBar">
                  <i
                    className={active.remaining < 0 ? 'over' : ''}
                    style={{
                      width: Math.min(100, (active.loss / Math.max(1, active.budget!)) * 100) + '%',
                    }}
                  />
                </div>
                <p>
                  {minutes(Math.abs(active.remaining))}{' '}
                  {active.remaining < 0
                    ? 'over the downtime budget'
                    : 'remaining in the downtime budget'}
                </p>
              </div>
            ) : (
              <p>Set the availability target on the service.</p>
            )}
            <div className="appLine">
              <b>Outages</b>
              <button
                className="btn thin"
                onClick={() =>
                  create('outage', {
                    fields: { Service: active.id, Start: new Date().toISOString().slice(0, 16) },
                  })
                }
              >
                <RadioTower />
                Log outage
              </button>
            </div>
            {data.outages
              .filter((o) => o.service === active.id)
              .map((o) => (
                <button className="opsLink" key={o.id} onClick={() => show(o.id)}>
                  <b>{o.title}</b>
                  <small>
                    {o.start?.replace('T', ' ')} · {o.state}
                  </small>
                </button>
              ))}
          </div>
        )}
      </div>
    </>
  )
}
function Shifts() {
  const { show, create, busy, save } = useApp()
  const [group, set] = useState('Service Desk')
  const data = useData<Result<'shifts'>>('response/shifts?group=' + encodeURIComponent(group))
  const current = data?.windows[0].people
  const person = current?.length === 1 ? current[0] : undefined
  const go = async (r: Item, backup = false) => {
    if (!person) return
    await save(
      'response',
      { action: 'route', shift: ref(person), incident: ref(r), backup },
      'Incident assigned',
    )
  }
  return (
    <>
      <div className="appLine">
        <h2>Next 24 hours · UTC</h2>
        <div className="row wrap">
          <Select label="On-call team" options={groups} value={group} onChange={set} />
          <button className="btn" onClick={() => create('rotation', { group })}>
            <CalendarPlus />
            Schedule shift
          </button>
        </div>
      </div>
      {data && (
        <>
          <div className="shiftStrip" aria-hidden>
            {data.windows.map((s) => (
              <span
                key={s.start}
                className={s.people.length === 1 ? 'covered' : s.people.length ? 'overlap' : 'gap'}
                style={{ flex: s.end - s.start }}
              />
            ))}
          </div>
          {data.windows.map((s) => (
            <div className="workloadLine" key={s.start}>
              <b>
                {clock(s.start)} – {clock(s.end)}
              </b>
              {s.people.length === 0 ? (
                <button
                  className="link"
                  onClick={() =>
                    create('rotation', {
                      group,
                      fields: {
                        Start: new Date(s.start).toISOString().slice(0, 16),
                        End: new Date(s.end).toISOString().slice(0, 16),
                      },
                    })
                  }
                >
                  Schedule coverage
                </button>
              ) : (
                <div className="row wrap">
                  {s.people.length > 1 && <b className="breach">Overlap</b>}
                  {s.people.map((p) => (
                    <button key={p.id} className="link" onClick={() => show(p.id)}>
                      {p.name} ↗
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          <hr />
          <h2>Unassigned incidents · {data.issues.total}</h2>
          <p>
            {person
              ? 'Primary · ' + person.name + (person.backup ? ' / Escalation · ' + person.backup : '')
              : 'Choose a single eligible responder by resolving gaps or overlaps.'}
          </p>
          {data.issues.rows.map((r) => (
            <div className="workloadLine" key={r.id}>
              <b>
                <button className="link" onClick={() => show(r)}>
                  {r.id} · {r.title}
                </button>
              </b>
              {person && (
                <div className="row wrap">
                  <button className="btn tint" disabled={busy} onClick={() => go(r)}>
                    Assign primary
                  </button>
                  {person.backup && (
                    <button className="btn" disabled={busy} onClick={() => go(r, true)}>
                      Escalate
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </>
  )
}
function Problems() {
  const { show, busy, save } = useApp()
  const [q, set] = useState(''),
    [ids, choose] = useState<string[]>([]),
    [id, pick] = useState(''),
    [title, name] = useState(''),
    [message, write] = useState(''),
    [preview, review] = useState('')
  const data = useData<Result<'problems'>>('response/problems?q=' + encodeURIComponent(q), 140)
  const problem = data?.problems.rows.find((p) => p.id === id)
  const selected = data?.cases.rows.filter((r) => ids.includes(r.id)) || []
  const linked = !!problem && selected.length > 0 && selected.every((r) => r.related.includes(id))
  const snapshot = JSON.stringify({
    problem: problem && ref(problem),
    cases: selected.map(ref),
    message,
  })
  const run = async (action: 'link' | 'update') => {
    if (action === 'update' && preview !== snapshot) return
    const result = await save(
      'response',
      {
        action,
        cases: selected.map(ref),
        problem: problem && ref(problem),
        ...(action === 'link' ? (problem ? {} : { title }) : { message }),
      },
      action === 'link' ? 'Cases linked' : 'Public update posted',
    )
    if (result) {
      pick(result.id)
      review('')
      name('')
      write('')
      if (action === 'update') choose([])
    }
  }
  return (
    <>
      <div className="appLine">
        <h2>Open customer cases</h2>
        <Filter
          value={q}
          change={(v) => {
            set(v)
            choose([])
            review('')
          }}
          hint="Find a case…"
        />
      </div>
      <p>
        Connect cases to one investigation. Customers see only their case and the updates you publish.
      </p>
      <div className="responseSplit">
        <div className="casePick">
          {data?.cases.rows.map((r) => (
            <div className="pickRow" key={r.id}>
              <label>
                <input
                  type="checkbox"
                  checked={ids.includes(r.id)}
                  onChange={(e) => {
                    choose(e.target.checked ? [...ids, r.id] : ids.filter((x) => x !== r.id))
                    review('')
                  }}
                />
                <span>
                  {r.title}
                  <small>
                    {r.requester} · {id && r.related.includes(id) ? 'Linked' : r.state}
                  </small>
                </span>
              </label>
              <button className="link" onClick={() => show(r)}>
                {r.id}
              </button>
            </div>
          ))}
          {data && !data.cases.rows.length && <Empty>No matching cases</Empty>}
        </div>
        <div className="opsFocus stack">
          <b>{selected.length} selected</b>
          <label>
            Investigation
            <select
              value={id}
              onChange={(e) => {
                pick(e.target.value)
                review('')
              }}
            >
              <option value="">Create a problem</option>
              {data?.problems.rows.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.title}
                </option>
              ))}
            </select>
          </label>
          {problem ? (
            <button className="link" onClick={() => show(problem)}>
              Open {id} ↗
            </button>
          ) : (
            <label>
              Problem title
              <input value={title} onChange={(e) => name(e.target.value)} maxLength={180} />
            </label>
          )}
          {linked ? (
            <>
              <label>
                Public update
                <textarea
                  rows={4}
                  value={message}
                  readOnly={!!preview}
                  onChange={(e) => write(e.target.value)}
                  maxLength={2000}
                />
              </label>
              {preview ? (
                <>
                  <p>
                    Post this message to{' '}
                    {selected.map((c) => c.id + ' (' + c.requester + ')').join(', ')}?
                  </p>
                  {snapshot !== preview && (
                    <p role="alert">Selection changed. Review these recipients again.</p>
                  )}
                  <button
                    className="btn primary"
                    disabled={busy || snapshot !== preview}
                    onClick={() => run('update')}
                  >
                    Publish update
                  </button>
                  <button className="link" onClick={() => review('')}>
                    Edit message
                  </button>
                </>
              ) : (
                <button
                  className="btn primary"
                  disabled={!message.trim()}
                  onClick={() => review(snapshot)}
                >
                  Review update
                </button>
              )}
            </>
          ) : (
            <button
              className="btn primary"
              disabled={
                busy ||
                !selected.length ||
                (!problem && !title.trim()) ||
                selected.some((c) => c.related.includes(id))
              }
              onClick={() => run('link')}
            >
              Link cases <ArrowRight />
            </button>
          )}
        </div>
      </div>
    </>
  )
}
function Drills() {
  const { save, show, busy, create } = useApp()
  const data = useData<Result<'drills'>>('response/drills')
  const [id, pick] = useState('')
  const plan = data?.rows.find((r) => r.id === id) || data?.rows[0]
  return (
    <>
      <div className="appLine">
        <h2>Approved continuity plans</h2>
        <button className="btn" onClick={() => create('continuity')}>
          <Plus />
          New plan
        </button>
      </div>
      <div className="responseSplit">
        <div>
          {data?.rows.map((r) => (
            <button
              className="svcRow"
              key={r.id}
              onClick={() => pick(r.id)}
              aria-pressed={r.id === plan?.id}
            >
              <b>{r.title}</b>
              <small>
                {r.exercise
                  ? (r.exercise.passed ? 'Passed' : 'Target missed') + ' · ' + stamp(r.exercise.at)
                  : 'Awaiting exercise'}
              </small>
            </button>
          ))}
          {data && !plan && <Empty>Approve a plan to log a recovery exercise.</Empty>}
        </div>
        {plan && (
          <form
            key={plan.id + plan.version}
            className="opsFocus stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              const result = await save(
                'response',
                {
                  action: 'exercise',
                  plan: ref(plan),
                  notes: f.get('notes'),
                  hours: Number(f.get('hours')),
                  loss: Number(f.get('loss')),
                },
                'Exercise recorded',
              )
              if (result?.risk) show(result.risk)
            }}
          >
            <button type="button" className="link" onClick={() => show(plan)}>
              {plan.title} ↗
            </button>
            <p>{plan.fields['Recovery steps']}</p>
            <label>
              Recovery time in hours · target {plan.fields['Recovery time (hours)']}
              <input required type="number" name="hours" min="0" step="any" max="8760" />
            </label>
            <label>
              Data loss in hours · target {plan.fields['Recovery point (hours)']}
              <input required type="number" name="loss" min="0" step="any" max="8760" />
            </label>
            <label>
              Exercise notes
              <textarea name="notes" required maxLength={2000} />
            </label>
            <small>Missing either target opens or reuses a risk for this plan.</small>
            <button className="btn primary" disabled={busy}>
              <ShieldCheck />
              Record exercise
            </button>
          </form>
        )}
      </div>
    </>
  )
}
export function ResponsePage() {
  const { user, schemas } = useApp()
  const tabs = tabsFor(user, schemas)
  const [tab, set] = useState(tabs[0])
  if (!tabs.includes(tab)) return <Empty>Response access required</Empty>
  return (
    <>
      <Heading
        title="Service response"
        sub="Coordinate service interruptions and follow up on customer impact."
      />
      <section className="card responsePage">
        <div className="productTabs">
          {tabs.map((k) => (
            <button key={k} aria-pressed={tab === k} onClick={() => set(k)}>
              {views[k][0]}
            </button>
          ))}
        </div>
        <div className="pad stack">
          {tab === 'services' ? (
            <Services />
          ) : tab === 'shifts' ? (
            <Shifts />
          ) : tab === 'drills' ? (
            <Drills />
          ) : (
            <Problems />
          )}
        </div>
      </section>
    </>
  )
}
