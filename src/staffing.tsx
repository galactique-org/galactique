import { useState } from 'react'
import { Expenses } from './expenses'
import { TimeDesk } from './timekeeping'
import { HiringDesk } from './hiring'
import { CalendarDays, ArrowRight, Check } from 'lucide-react'
import { balance, hrAccess, leaveDays } from '../shared/staffing'
import type { Workforce, WorkRef, Position } from '../shared/staffing'
import { groups, mayWork } from '../shared/model'
import { isExternal } from '../shared/participation'
import { Heading, Select, stamp, useApp } from './common'
import { useResource } from './data'

type Props = { data: Workforce }
const vacant = (d: Workforce) =>
  d.positions.filter(
    (p) =>
      !d.workers.some((w) => w.seat === p.code) &&
      !d.moves.some((m) => m.status === 'Pending' && m.destination.code === p.code),
  )
const seatName = (p: Position) => p.code + ' · ' + p.title + ' · ' + p.team
function timeline(data: Workforce, id: string) {
  return data.postings
    .filter((p) => p.worker === id)
    .map((p) => {
      const position = data.positions.find((s) => s.code === p.seat)!
      return (
        <div className="enterpriseLine" key={p.version}>
          <strong>{seatName(position)}</strong>
          <p>
            From {p.effective} · Reports to {position.manager}
          </p>
          <small>
            Recorded by {p.actor} · {stamp(p.recorded)}
          </small>
        </div>
      )
    })
}
export function Staffing({ tab = 'leave' }: { tab?: string }) {
  const { user } = useApp()
  const resource = useResource<Workforce>('staffing')
  if (!resource?.data) return <p>{resource?.error || 'Loading assignments…'}</p>
  const data = resource.data
  const hr = hrAccess(user)
  const count = data.requests.filter((r) => r.reviewable).length
  return (
    <div className="enterprise stack" key={user.name}>
      <Heading title="People & leave" sub="Hiring, assignments, schedules, leave and time approvals." />
      <div className="tabs">
        {Object.entries({
          leave: 'My leave',
          review: 'Leave decisions' + (count ? ' · ' + count : ''),
          moves: 'Transfers',
          hiring: 'Hiring',
          time: 'Shifts & time',
          expenses: 'Expenses',
          ...(hr ? { positions: 'Positions', allowances: 'Allowances' } : {}),
        }).map(([key, title]) => (
          <a key={key} className={tab === key ? 'on' : ''} href={'#staffing/' + key}>
            {title}
          </a>
        ))}
      </div>
      {tab === 'expenses' ? (
        <Expenses />
      ) : tab === 'time' ? (
        <TimeDesk />
      ) : tab === 'hiring' ? (
        <HiringDesk />
      ) : tab === 'positions' && hr ? (
        <Positions data={data} />
      ) : tab === 'allowances' && hr ? (
        <Allowances data={data} />
      ) : tab === 'moves' ? (
        <Moves data={data} />
      ) : tab === 'review' ? (
        <Requests data={data} review />
      ) : (
        <Leave data={data} />
      )}
    </div>
  )
}
function Leave({ data }: Props) {
  const { user, save, busy } = useApp()
  const worker = data.workers.find((w) => w.account === user.name)
  const [start, from] = useState(data.today),
    [end, to] = useState(data.today)
  const [id, reset] = useState(() => crypto.randomUUID())
  const year = Number(start.slice(0, 4))
  const grant = data.allowances.find((a) => a.worker === worker?.id && a.year === year)
  const days = grant ? leaveDays(start, end, grant.holidays) : 0
  if (!worker)
    return (
      <section className="card pad stack">
        <h2>Set up your assignment</h2>
        <p>
          People Ops can register you in a position and assign your annual allowance. Managers can still
          review their teams’ requests and transfers.
        </p>
        {hrAccess(user) && (
          <div>
            <a className="btn primary" href="#staffing/positions">
              Manage positions <ArrowRight />
            </a>
          </div>
        )}
      </section>
    )
  const totals = grant && balance(grant, data.requests)
  return (
    <>
      <section className="card pad stack">
        <div className="chipRow">
          <CalendarDays />
          <h2>Annual leave · {year || 'Select dates'}</h2>
        </div>
        {grant && totals ? (
          <div className="enterpriseStats">
            {Object.entries({
              Available: totals.available,
              Pending: totals.reserved,
              Approved: totals.approved,
              Allowance: grant.days,
            }).map(([k, n]) => (
              <div key={k}>
                <small>{k}</small>
                <strong>{n} days</strong>
              </div>
            ))}
          </div>
        ) : (
          <p>No allowance for this year. Check your dates or contact People Ops.</p>
        )}
        <div className="formgrid">
          <label>
            First day
            <input
              type="date"
              min={data.today}
              value={start}
              onChange={(e) => {
                from(e.target.value)
                if (end < e.target.value) to(e.target.value)
              }}
            />
          </label>
          <label>
            Last day
            <input type="date" min={start} value={end} onChange={(e) => to(e.target.value)} />
          </label>
        </div>
        <p>
          Include both dates in one calendar year. Weekends and holidays are excluded. Pending requests
          reserve days immediately.
        </p>
        {!!grant?.holidays.length && <small>Holidays · {grant.holidays.join(', ')}</small>}
        <div className="chipRow">
          <button
            className="btn primary"
            disabled={busy || !days || days > (totals?.available || 0)}
            onClick={async () => {
              if (await save('staffing', { action: 'request', id, start, end }, 'Leave requested'))
                reset(crypto.randomUUID())
            }}
          >
            Request leave
          </button>
          <strong>{days} working days</strong>
          {totals && days > totals.available && <span className="danger">Exceeds your balance</span>}
        </div>
      </section>
      <Requests data={data} />
      <section className="card pad stack">
        <h2>Assignment history</h2>
        {timeline(data, worker.id)}
      </section>
    </>
  )
}
function Requests({ data, review = false }: Props & { review?: boolean }) {
  const { user, save, busy } = useApp()
  const rows = data.requests.filter((r) => (review ? r.reviewable : r.account === user.name))
  return (
    <section className="card pad stack">
      <h2>{review ? 'Awaiting your decision' : 'My requests'}</h2>
      {!rows.length && (
        <p>{review ? 'No leave decisions are waiting for you.' : 'Your requests will appear here.'}</p>
      )}
      {rows.map((r) => {
        const act = (action: string) =>
          save('staffing', { action, id: r.id, version: r.version }, 'Leave updated')
        return (
          <div key={r.id} className="enterpriseLine appLine">
            <div>
              <strong>
                {r.account} · {r.days} days
              </strong>
              <p>
                {r.start} – {r.end}
              </p>
              {r.decidedBy && (
                <small>
                  {r.decidedBy} · {stamp(r.decidedAt!)}
                </small>
              )}
            </div>
            <div className="chipRow">
              <span className="badge blue">{r.status}</span>
              {review ? (
                <>
                  <button className="btn" disabled={busy} onClick={() => act('declineLeave')}>
                    Decline
                  </button>
                  <button className="btn primary" disabled={busy} onClick={() => act('acceptLeave')}>
                    Approve leave
                  </button>
                </>
              ) : (
                (r.status === 'Pending' || (r.status === 'Approved' && data.today < r.start)) && (
                  <button className="btn" disabled={busy} onClick={() => act('withdraw')}>
                    Withdraw leave
                  </button>
                )
              )}
            </div>
          </div>
        )
      })}
    </section>
  )
}
function Positions({ data }: Props) {
  const { directory, save, user, busy } = useApp()
  const [selected, choose] = useState('')
  const open = vacant(data)
  const position = open.find((p) => p.code === selected) ?? open[0]
  const internal = directory.filter((p) => !isExternal(p))
  return (
    <>
      <form
        className="card pad stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget
          const row = await save(
            'staffing',
            { action: 'position', ...Object.fromEntries(new FormData(form)) },
            'Position opened',
          )
          if (row) {
            choose(row.code)
            form.reset()
          }
        }}
      >
        <h2>Open a position</h2>
        <div className="formgrid">
          <label>
            Position code
            <input
              name="code"
              placeholder="SAL-101"
              pattern="[A-Za-z0-9_.\-]+"
              maxLength={48}
              required
            />
          </label>
          <label>
            Job title
            <input name="title" placeholder="Account executive" required />
          </label>
          <label>
            Department
            <select name="team">
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label>
            Reports to
            <select name="manager" required>
              <option value="">Select a manager</option>
              {internal.map((p) => (
                <option key={p.name}>{p.name}</option>
              ))}
            </select>
          </label>
        </div>
        <div>
          <button className="btn primary" disabled={busy}>
            Open position
          </button>
        </div>
      </form>
      <section className="card pad stack">
        <h2>Assign a worker · {open.length} vacant</h2>
        <p>
          Assignments control leave routing. Access rights are managed separately in the account
          directory.
        </p>
        {position && (
          <form
            className="stack"
            key={position.code}
            onSubmit={async (e) => {
              e.preventDefault()
              await save(
                'staffing',
                {
                  action: 'hire',
                  seat: position.code,
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                },
                'Worker registered',
              )
            }}
          >
            <div className="formgrid">
              <label>
                Vacancy
                <Select
                  value={position.code}
                  options={open.map((p) => [p.code, seatName(p)])}
                  onChange={choose}
                />
              </label>
              <label>
                Worker account
                <select name="account" required>
                  <option value="">Choose an account</option>
                  {internal
                    .filter(
                      (p) =>
                        p.name !== user.name &&
                        p.name !== position.manager &&
                        !data.workers.some((w) => w.account === p.name),
                    )
                    .map((p) => (
                      <option key={p.name}>{p.name}</option>
                    ))}
                </select>
              </label>
              <label>
                Start date
                <input type="date" name="since" max={data.today} defaultValue={data.today} required />
              </label>
            </div>
            <div className="chipRow">
              <button className="btn" disabled={busy}>
                Register worker
              </button>
              Reports to {position.manager}
            </div>
          </form>
        )}
      </section>
      <section className="card pad stack">
        <h2>Workers · {data.workers.length}</h2>
        {data.workers.map((w) => (
          <details key={w.id}>
            <summary>
              {w.account} · {w.seat} · Since {w.since}
            </summary>
            {timeline(data, w.id)}
          </details>
        ))}
      </section>
    </>
  )
}
function Allowances({ data }: Props) {
  const { user, busy, save } = useApp()
  return (
    <>
      <form
        className="card pad stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const f = Object.fromEntries(new FormData(e.currentTarget))
          await save(
            'staffing',
            {
              action: 'grant',
              year: Number(f.year),
              days: Number(f.days),
              worker: f.worker,
              holidays: String(f.holidays)
                .split(/[\s,]+/)
                .filter(Boolean),
            },
            'Annual allowance assigned',
          )
        }}
      >
        <h2>Assign annual leave</h2>
        <p>
          Check the balance and holiday list before saving. Each worker can receive one fixed allowance
          per year.
        </p>
        <div className="formgrid">
          <label>
            Worker
            <select name="worker" required>
              <option value="">Choose worker</option>
              {data.workers
                .filter((w) => w.account !== user.name)
                .map((w) => (
                  <option value={w.id} key={w.id}>
                    {w.account}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Allowance year
            <input
              name="year"
              type="number"
              defaultValue={data.today.slice(0, 4)}
              min={2000}
              max={2200}
              required
            />
          </label>
          <label>
            Working days
            <input name="days" type="number" min={1} max={366} required />
          </label>
          <label>
            Holidays
            <input name="holidays" placeholder="YYYY-MM-DD, YYYY-MM-DD" />
          </label>
        </div>
        <div>
          <button className="btn primary" disabled={busy}>
            Assign allowance
          </button>
        </div>
      </form>
      <section className="card pad stack">
        <h2>Leave balances</h2>
        {data.allowances.map((a) => {
          const b = balance(a, data.requests)
          return (
            <div className="enterpriseLine appLine" key={a.worker + a.year}>
              <strong>
                {data.workers.find((w) => w.id === a.worker)?.account} · {a.year}
              </strong>
              {b.available} of {a.days} available · {b.reserved} pending · {b.approved} approved
            </div>
          )
        })}
      </section>
    </>
  )
}
function Moves({ data }: Props) {
  const { user, save, busy, show } = useApp()
  const admin = user.role === 'admin'
  return (
    <>
      {admin && <Propose data={data} />}
      <section className="card pad stack">
        <h2>Transfers · {data.moves.length}</h2>
        {!data.moves.length && <p>No transfers to review.</p>}
        {data.moves.map((m) => {
          const act = (action: string) =>
            save('staffing', { action, id: m.id, version: m.version }, 'Transfer updated')
          const managers = [m.origin.manager, m.destination.manager]
          const review = managers.includes(user.name) && !m.approvals.some((a) => a.actor === user.name)
          return (
            <div key={m.id} className="enterpriseLine stack">
              <div className="appLine">
                <strong>
                  {m.account} · Effective {m.effective}
                </strong>
                <span className="badge blue">{m.status}</span>
              </div>
              <div className="chipRow">
                {seatName(m.origin)} <ArrowRight size={16} />
                {seatName(m.destination)}
              </div>
              <div className="chipRow">
                {managers.map((name) => (
                  <span className="chipRow" key={name}>
                    {m.approvals.some((a) => a.actor === name) && <Check size={15} />}
                    {name}
                  </span>
                ))}{' '}
                · {m.approvals.length}/2 approved
              </div>
              <p>
                Proposed by {m.author} · {m.count} open items{m.successor ? ' to ' + m.successor : ''}
              </p>
              {m.items?.map((r) => (
                <button className="link" key={r.id} onClick={() => show(r.id)}>
                  {r.id} · {r.title} · v{r.version}
                </button>
              ))}
              {m.status === 'Pending' && (
                <div className="chipRow">
                  {review && (
                    <>
                      <button className="btn primary" disabled={busy} onClick={() => act('approve')}>
                        Approve transfer
                      </button>
                      <button className="btn" disabled={busy} onClick={() => act('decline')}>
                        Decline
                      </button>
                    </>
                  )}
                  {admin && (
                    <>
                      <button className="btn" disabled={busy} onClick={() => act('cancel')}>
                        Cancel transfer
                      </button>
                      <button
                        className="btn primary"
                        disabled={
                          busy ||
                          m.account === user.name ||
                          m.approvals.length !== 2 ||
                          m.effective > data.today
                        }
                        onClick={() => act('apply')}
                      >
                        Apply transfer
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </section>
    </>
  )
}
function Propose({ data }: Props) {
  const { save, busy, directory, byKey, user } = useApp()
  const [id, choose] = useState('')
  const workers = data.workers.filter(
    (w) =>
      w.account !== user.name && !data.moves.some((m) => m.worker === w.id && m.status === 'Pending'),
  )
  const worker = workers.find((w) => w.id === id) ?? workers[0]
  const resource = useResource<WorkRef[]>(worker ? 'staffing?handoff=' + worker.id : '')
  const items = resource?.data
  const open = vacant(data)
  return (
    <form
      className="card pad stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!items) return
        const fields = Object.fromEntries(new FormData(e.currentTarget))
        await save(
          'staffing',
          {
            action: 'move',
            worker: worker.id,
            version: worker.version,
            items: items.map(({ id, version }) => ({ id, version })),
            ...fields,
          },
          'Transfer sent for manager review',
        )
      }}
    >
      <h2>Propose a team change</h2>
      <p>
        Both managers must approve before an administrator applies the change on or after its effective
        date in UTC. All open tasks and opportunities move together. Permissions are unchanged.
      </p>
      {worker && open.length ? (
        <div className="formgrid" key={worker.id}>
          <label>
            Moving worker
            <Select
              options={workers.map((w) => [w.id, w.account + ' · ' + w.seat])}
              value={worker.id}
              onChange={choose}
            />
          </label>
          <label>
            New position
            <select name="destination" required>
              <option value="">Choose position</option>
              {open.map((p) => (
                <option key={p.code} value={p.code}>
                  {seatName(p)} · {p.manager}
                </option>
              ))}
            </select>
          </label>
          <label>
            Effective date
            <input type="date" name="effective" min={data.today} required />
          </label>
          {!!items?.length && (
            <label>
              Successor
              <select name="successor" required>
                <option value="">Choose successor</option>
                {directory
                  .filter(
                    (p) => p.name !== worker.account && items.every((i) => mayWork(byKey[i.table], p)),
                  )
                  .map((p) => (
                    <option key={p.name}>{p.name}</option>
                  ))}
              </select>
            </label>
          )}
        </div>
      ) : (
        <a className="link" href="#staffing/positions">
          Register a worker and open a destination position
        </a>
      )}
      {resource?.error && <p role="alert">{resource.error}</p>}
      {worker && !!open.length && items && (
        <>
          <details>
            <summary>Review {items.length} open items</summary>
            {items.map((i) => (
              <p key={i.id}>
                {i.id} · {i.title} · v{i.version}
              </p>
            ))}
          </details>
          <div>
            <button className="btn primary" disabled={busy || resource?.refreshing}>
              Request both approvals
            </button>
          </div>
        </>
      )}
    </form>
  )
}
