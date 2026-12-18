import { portfolioDeck } from './portfolio-export'
import { useRef, useState } from 'react'
import { Plus, ArrowRight, LockKeyhole, ShieldCheck, ChevronDown } from 'lucide-react'
import { useData } from './data'
import { useApp, Heading, Empty, stamp } from './common'
import { money } from '../shared/logic'
import { actions } from '../shared/participation'
import type { Planning, Scenario } from '../server/planning'
import type { inspectAccess } from '../server/access-review'
const cash = (n: number) => money(n / 100)
type Plans = Awaited<ReturnType<Planning['list']>>
const ref = ({ id, version }: { id: string; version: number }) => ({ id, version })
export function PlanningPage() {
  const { show, save, busy, create, user, notify } = useApp()
  const [title, name] = useState('')
  const [year, when] = useState(new Date().getFullYear() + 1)
  const [goal, set] = useState('')
  const [limit, budget] = useState('100000')
  const [ids, pick] = useState<string[]>([])
  const [active, select] = useState('')
  const [confirm, verify] = useState('')
  const [exporting, exportNow] = useState(false)
  const data = useData<Plans>('planning')
  if (!data) return <p>Loading scenarios…</p>
  const g = data.goals.find((g) => g.id === goal) || data.goals[0]
  const chosen = data.demands.filter((r) => ids.includes(r.id))
  const sum = (k: string) => chosen.reduce((n, r) => n + Math.round(Number(r.fields[k] || 0) * 100), 0)
  const cost = sum('Budget'),
    benefit = sum('Benefit')
  const left = Math.round(Number(limit) * 100) - cost
  const selected = data.plans.find((p) => p.id === active) || data.plans[0]
  const funded =
    selected &&
    data.plans.some((p) => p.funded && p.year === selected.year && p.goal.id === selected.goal.id)
  const outdated =
    selected &&
    (!data.goals.some((g) => g.id === selected.goal.id && g.version === selected.goal.version) ||
      selected.items.some((i) => !data.demands.some((d) => d.id === i.id && d.version === i.version)))
  const decision = (p: Scenario) =>
    p.funded ? 'Funded' : p.cost > p.limit ? 'Over budget' : 'Within budget'
  return (
    <div className="stack planPage">
      <Heading
        title="Portfolio planning"
        sub="Compare investments against an annual goal. Saving a scenario leaves the demands unchanged."
      >
        <button className="btn" onClick={() => create('goal')}>
          <Plus />
          Goal
        </button>
        <button className="btn" onClick={() => create('demand')}>
          <Plus />
          Demand
        </button>
      </Heading>
      <form
        className="card pad stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!g) return
          const p = await save(
            'planning',
            { action: 'save', year, title, goal: ref(g), items: chosen.map(ref), limit: Number(limit) },
            'Scenario saved',
          )
          if (p) {
            select(p.id)
            name('')
            verify('')
          }
        }}
      >
        <div className="formgrid">
          <label>
            Strategic goal
            <select value={g?.id || ''} required onChange={(e) => set(e.target.value)}>
              {data.goals.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Planning year
            <input
              required
              type="number"
              min="2000"
              max="2200"
              value={year || ''}
              onChange={(e) => when(+e.target.value)}
            />
          </label>
          <label>
            Scenario name
            <input
              maxLength={90}
              required
              placeholder="e.g. Service expansion"
              value={title}
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <label>
            Budget in USD
            <input
              required
              type="number"
              min="0.01"
              max="100000000000"
              step="0.01"
              value={limit}
              onChange={(e) => budget(e.target.value)}
            />
          </label>
        </div>
        {g && data.plans.some((p) => p.funded && p.year === year && p.goal.id === g.id) && (
          <p role="status">
            This goal has a funded plan for {year}. New scenarios for this year are for comparison only.
          </p>
        )}
        {!g && <p>Activate a strategic goal before building a scenario.</p>}
        <div className="responseSplit">
          <div className="casePick">
            <h3>Approved demands</h3>
            {data.demands.map((r) => (
              <div key={r.id} className="pickRow">
                <label>
                  <input
                    type="checkbox"
                    disabled={!r.fields.Budget}
                    checked={ids.includes(r.id)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...ids, r.id] : ids.filter((i) => i !== r.id))
                    }
                  />
                  <span>
                    {r.title}
                    <small>
                      {r.fields.Budget
                        ? money(Number(r.fields.Budget)) +
                          ' · ' +
                          money(Number(r.fields.Benefit || 0)) +
                          ' benefit'
                        : 'Missing budget'}
                    </small>
                  </span>
                </label>
                <button type="button" className="link" onClick={() => show(r)}>
                  {r.id}
                </button>
              </div>
            ))}
            {!data.demands.length && <Empty>No approved demands yet</Empty>}
          </div>
          <div className="opsFocus stack">
            <div className="opsStats">
              <div>
                <small>Planned cost</small>
                <strong>{cash(cost)}</strong>
              </div>
              <div>
                <small>Expected benefit</small>
                <strong>{cash(benefit)}</strong>
              </div>
            </div>
            <div className="opsBar">
              <i
                className={left < 0 ? 'over' : ''}
                style={{ width: Math.min(100, cost / Math.max(1, Number(limit))) + '%' }}
              />
            </div>
            <b className={left < 0 ? 'breach' : ''}>
              {cash(Math.abs(left))} {left < 0 ? 'over budget' : 'available'}
            </b>
            <small>
              {chosen.length} selected · Expected net benefit {cash(benefit - cost)}
            </small>
            <button className="btn primary" disabled={!g || !chosen.length || !title.trim() || busy}>
              Save scenario
            </button>
          </div>
        </div>
      </form>
      <section className="card pad stack">
        <h2>Compare scenarios</h2>
        {!selected ? (
          <Empty>Save a scenario to start comparing options.</Empty>
        ) : (
          <div className="responseSplit">
            <div className="casePick">
              {data.plans.map((p) => (
                <button
                  key={p.id}
                  className="svcRow"
                  aria-pressed={p.id === selected.id}
                  onClick={() => {
                    select(p.id)
                    verify('')
                  }}
                >
                  <span>
                    <b>{p.title}</b>
                    <small>{decision(p)}</small>
                  </span>
                  <small>
                    {p.goal.title} · {p.year}
                  </small>
                  <span>
                    {cash(p.cost)} of {cash(p.limit)}
                    <small>{cash(p.benefit)} benefit</small>
                  </span>
                </button>
              ))}
            </div>
            <div className="opsFocus stack">
              <div className="between wrap">
                <h3>{selected.title}</h3>
                <button
                  className="btn thin"
                  disabled={exporting}
                  onClick={async () => {
                    exportNow(true)
                    try {
                      await portfolioDeck(selected).writeFile({
                        fileName: 'Portfolio-' + selected.year + '-' + selected.id.slice(0, 8) + '.pptx',
                      })
                    } catch {
                      notify('Could not export the portfolio. Try again.', true)
                    } finally {
                      exportNow(false)
                    }
                  }}
                >
                  {exporting ? 'Exporting…' : 'Export PowerPoint'}
                </button>
              </div>
              <small>
                {selected.creator} · {stamp(selected.created)}
              </small>
              {selected.items.map((r, i) => (
                <button
                  className="opsLink"
                  key={r.id}
                  onClick={() => show(selected.projects?.[i] || r.id)}
                >
                  <b>{r.title}</b>
                  <small>
                    {selected.projects?.[i] || r.id} · {cash(r.cost)}
                  </small>
                </button>
              ))}
              {selected.funded ? (
                <b>
                  Funded by {selected.approver} · {stamp(selected.funded)}
                </b>
              ) : (
                <>
                  <button
                    className="link"
                    onClick={() => {
                      set(selected.goal.id)
                      when(selected.year)
                      budget(String(selected.limit / 100))
                      name((selected.title + ' alternative').slice(0, 90))
                      pick(selected.items.map((i) => i.id))
                      verify('')
                      window.scrollTo(0, 0)
                    }}
                  >
                    Use as a starting point
                  </button>
                  {funded ? (
                    <p>This goal already has a funded plan for the year.</p>
                  ) : outdated ? (
                    <p>Source records changed. Save a new scenario using current amounts.</p>
                  ) : selected.cost > selected.limit ? (
                    <p>Reduce planned cost before funding.</p>
                  ) : !data.reviewer || (user.managed && user.name === selected.creator) ? (
                    <p>Waiting for an independent demand reviewer.</p>
                  ) : confirm === selected.id ? (
                    <>
                      <p>
                        This creates {selected.items.length} projects totaling {cash(selected.cost)},
                        completes their demands and locks funding for this goal and year.
                      </p>
                      <button
                        className="btn primary"
                        disabled={busy}
                        onClick={async () => {
                          if (
                            await save(
                              'planning',
                              { action: 'fund', id: selected.id },
                              'Projects created',
                            )
                          )
                            verify('')
                        }}
                      >
                        Confirm funding
                      </button>
                      <button className="link" onClick={() => verify('')}>
                        Back
                      </button>
                    </>
                  ) : (
                    <button className="btn" onClick={() => verify(selected.id)}>
                      Review funding <ArrowRight />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

function PersonPicker({ value, change }: { value: string; change: (v: string) => void }) {
  const { directory } = useApp()
  const [open, toggle] = useState(false)
  const [active, move] = useState(-1)
  const input = useRef<HTMLInputElement>(null)
  const choices = directory.filter((p) =>
    [p.name, p.group].some((t) => t.toLowerCase().includes(value.toLowerCase())),
  )
  const pick = (name: string) => {
    change(name)
    toggle(false)
    move(-1)
    input.current?.focus()
  }
  return (
    <div className="stack" style={{ gap: 7 }}>
      <label htmlFor="access-person">Person</label>
      <div
        className="personLookup"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            toggle(false)
            move(-1)
          }
        }}
      >
        <input
          id="access-person"
          ref={input}
          required
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-controls={open ? 'access-people' : undefined}
          aria-expanded={open}
          aria-activedescendant={open && active >= 0 ? 'person-' + active : undefined}
          value={value}
          placeholder="Account name"
          onClick={() => toggle(true)}
          onChange={(e) => {
            const typed = e.target.value
            change(typed)
            move(-1)
            // A completed account name must leave the Analyze access button reachable.
            toggle(!directory.some((p) => p.name === typed.trim()))
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              toggle(true)
              if (!choices.length) return
              const next =
                e.key === 'ArrowDown'
                  ? (active + 1) % choices.length
                  : active <= 0
                    ? choices.length - 1
                    : active - 1
              move(next)
              requestAnimationFrame(() =>
                document.getElementById('person-' + next)?.scrollIntoView({ block: 'nearest' }),
              )
            } else if (e.key === 'Enter' && open && choices[active]) {
              e.preventDefault()
              pick(choices[active].name)
            } else if (e.key === 'Escape') {
              toggle(false)
              move(-1)
            }
          }}
        />
        <button
          type="button"
          className="personToggle"
          aria-label="Show people"
          aria-expanded={open}
          onClick={() => {
            toggle(!open)
            move(-1)
            input.current?.focus()
          }}
        >
          <ChevronDown size={18} />
        </button>
        {open && (
          <div className="card personOptions" id="access-people" role="listbox" aria-label="People">
            {choices.map((p, i) => (
              <button
                key={p.name}
                type="button"
                className="choice"
                role="option"
                id={'person-' + i}
                aria-selected={i === active}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p.name)}
              >
                <span>
                  {p.name}
                  <small>{p.group}</small>
                </span>
              </button>
            ))}
            {!choices.length && <small>Enter an exact account name to check access.</small>}
          </div>
        )}
      </div>
    </div>
  )
}

export function AccessPage() {
  const { workspace, externalLogin, save, busy } = useApp()
  const [who, person] = useState(''),
    [id, record] = useState('')
  const [data, show] = useState<Awaited<ReturnType<typeof inspectAccess>>>()
  return (
    <div className="chatPage">
      <Heading
        title="Access analyzer"
        sub="Check a person’s current permissions on a record without signing in as them."
      >
        {workspace && !externalLogin && (
          <a className="btn" href="#users">
            Manage users
          </a>
        )}
      </Heading>
      <form
        className="card pad stack"
        onSubmit={async (e) => {
          e.preventDefault()
          show(undefined)
          show(await save('access-review', { name: who, id: id.trim().toUpperCase() }, ''))
        }}
      >
        <div className="formgrid">
          <PersonPicker
            value={who}
            change={(name) => {
              person(name)
              show(undefined)
            }}
          />
          <label>
            Record ID
            <input
              required
              value={id}
              placeholder="INC…"
              onChange={(e) => {
                record(e.target.value)
                show(undefined)
              }}
            />
          </label>
        </div>
        <small>
          Each check writes an administrator audit entry. Results describe the current record and
          workflow stage.
        </small>
        <div>
          <button disabled={busy} className="btn primary">
            <LockKeyhole />
            Analyze access
          </button>
        </div>
      </form>
      {data && (
        <section className="card pad stack">
          <h2>
            {data.name} · {data.id}
          </h2>
          <div className="row wrap">
            <ShieldCheck size={19} />
            <b>{data.read ? 'Read allowed' : 'Read denied'}</b>
            <span>{data.reason}</span>
          </div>
          <div className="opsFocus stack">
            <b>{data.staff ? 'Staff scope' : 'No staff grant'}</b>
            <span>Approval · {data.approve ? 'Allowed' : data.approvalReason}</span>
            <span>Participant actions · {data.actions.map((a) => actions[a]).join(', ') || 'None'}</span>
            <span>Visible model fields · {data.fields.join(', ') || 'None'}</span>
          </div>
          <small>
            Assignment, validation, changes to linked records and authorizations are rechecked when a
            command runs.
          </small>
        </section>
      )}
    </div>
  )
}
