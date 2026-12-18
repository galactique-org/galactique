import { useState } from 'react'
import { Plus, BriefcaseBusiness } from 'lucide-react'
import { groups } from '../shared/model'
import { hrAccess } from '../shared/staffing'
import { isExternal } from '../shared/participation'
import { headcount } from '../shared/hiring'
import type { Hiring, Vacancy, Application } from '../shared/hiring'
import { useApp, stamp, Select } from './common'
import { useResource } from './data'

const salary = (n: string | bigint) => '$' + BigInt(n).toLocaleString('en-US')
export function HiringDesk() {
  const resource = useResource<Hiring>('hiring')
  const { save, busy, user, directory } = useApp()
  const [open, toggle] = useState(false),
    [code, pick] = useState('')
  const [year, choose] = useState(new Date().getUTCFullYear())
  const data = resource?.data
  if (!data) return <p>{resource?.error || 'Loading positions…'}</p>
  const hr = hrAccess(user)
  const role = data.roles.find((r) => r.code === code) ?? data.roles[0]
  const plan = headcount(data.roles, year)
  return (
    <>
      <section className="card pad stack">
        <div className="appLine">
          <div className="chipRow">
            <BriefcaseBusiness />
            <h2>Hiring</h2>
          </div>
          {hr && (
            <button className="btn primary" onClick={() => toggle(!open)}>
              <Plus />
              Propose position
            </button>
          )}
        </div>
        {hr && (
          <>
            <div className="enterpriseStats">
              <div>
                <small>Approved vacancies</small>
                <strong>{plan.open}</strong>
              </div>
              <div>
                <small>Filled requisitions</small>
                <strong>{plan.filled}</strong>
              </div>
              <div>
                <small>Annual ceilings</small>
                <strong>{salary(plan.planned)}</strong>
              </div>
              <div>
                <small>Accepted annual pay</small>
                <strong>{salary(plan.committed)}</strong>
              </div>
            </div>
            <div className="appLine">
              <strong>Estimated salary cost · {salary(plan.inYear)}</strong>
              <Select
                label="Cost year"
                options={[-1, 0, 1, 2].map((n) => String(Number(data.today.slice(0, 4)) + n))}
                value={String(year)}
                onChange={(v) => choose(+v)}
              />
            </div>
            <p>
              Calendar-year estimate in USD for approved requisitions only. Vacancies use the planned
              start and annual ceiling. Accepted and filled roles use the agreed salary and start date,
              prorated by calendar days.
            </p>
          </>
        )}
        {!hr && (
          <p>
            Internal postings are for people with an account and no current assignment. Existing workers
            can move through Transfers.
          </p>
        )}
      </section>
      {hr && open && (
        <form
          className="card pad stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const result = await save(
              'hiring',
              { action: 'propose', ...Object.fromEntries(new FormData(e.currentTarget)) },
              'Position sent for headcount approval',
            )
            if (result) {
              toggle(false)
              pick(result.code)
            }
          }}
        >
          <h2>Request headcount</h2>
          <div className="formgrid">
            <label>
              Requisition code
              <input name="code" placeholder="SAL-201" required maxLength={48} />
            </label>
            <label>
              Position title
              <input name="title" required maxLength={120} />
            </label>
            <label>
              Team
              <select name="team">
                {groups.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label>
              Hiring manager
              <select name="manager" required>
                <option value="">Choose an independent reviewer</option>
                {directory
                  .filter((p) => p.name !== user.name && !isExternal(p))
                  .map((p) => (
                    <option key={p.name}>{p.name}</option>
                  ))}
              </select>
            </label>
            <label>
              Planned start
              <input name="planned" type="date" defaultValue={data.today} required />
            </label>
            <label>
              Annual ceiling in USD
              <input type="number" name="budget" min={1} max={9999999999} required />
            </label>
          </div>
          <label>
            Posting description
            <textarea required name="description" maxLength={2000} />
          </label>
          <div>
            <button className="btn primary" disabled={busy}>
              Request headcount approval
            </button>
          </div>
        </form>
      )}
      {role ? (
        <section className="card pad stack">
          <div className="appLine">
            <h2>Positions · {data.roles.length}</h2>
            <Select
              label="Requisition"
              value={role.code}
              options={data.roles.map((r) => [r.code, r.code + ' · ' + r.title + ' · ' + r.status])}
              onChange={pick}
            />
          </div>
          <Posting key={role.code} role={role} today={data.today} />
        </section>
      ) : (
        <p className="card pad">No positions to review yet.</p>
      )}
    </>
  )
}
function Posting({ role: r, today }: { role: Vacancy; today: string }) {
  const { save, user, busy, show } = useApp()
  const act = (action: string) =>
    save('hiring', { action, code: r.code, version: r.version }, 'Position updated')
  const accepted = r.applications.find((a) => a.status === 'Accepted')?.offers.at(-1)
  const hr = hrAccess(user)
  return (
    <>
      <div className="appLine">
        <strong>
          {r.title} · {r.team}
        </strong>
        <span className="badge blue">{r.status}</span>
      </div>
      <div>
        <p>{r.description}</p>
        <small>
          Manager · {r.manager} · Planned start {r.planned}
          {r.budget ? ' · Annual ceiling ' + salary(r.budget) : ''}
        </small>
      </div>
      {r.manager === user.name && r.status === 'Proposed' && (
        <div className="chipRow">
          <button className="btn primary" disabled={busy} onClick={() => act('approve')}>
            Approve and post position
          </button>
          <button className="btn" disabled={busy} onClick={() => act('reject')}>
            Reject request
          </button>
        </div>
      )}
      {r.canApply && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            await save(
              'hiring',
              {
                action: 'apply',
                code: r.code,
                statement: new FormData(e.currentTarget).get('statement'),
              },
              'Application submitted',
            )
          }}
        >
          <label>
            Application statement
            <textarea name="statement" required maxLength={2000} />
          </label>
          <div>
            <button className="btn primary" disabled={busy}>
              Apply for position
            </button>
          </div>
        </form>
      )}
      {r.applications.map((a) => (
        <Applicant key={a.account + a.revision} role={r} a={a} today={today} />
      ))}
      {hr && r.status === 'Accepted' && accepted && (
        <div className="chipRow">
          <button
            className="btn primary"
            disabled={busy || accepted.start > today}
            onClick={() => act('start')}
          >
            Hire and start onboarding
          </button>
          <small>
            Available {accepted.start} UTC · Registers the assignment and creates an onboarding journey
            with three tasks.
          </small>
        </div>
      )}
      {r.journey && (
        <button className="link" onClick={() => show(r.journey!)}>
          Open onboarding journey · {r.journey}
        </button>
      )}
      {hr && ['Proposed', 'Open'].includes(r.status) && (
        <details>
          <summary>Cancel requisition</summary>
          <p>This closes all active applications for this position.</p>
          <button className="btn" disabled={busy} onClick={() => act('cancel')}>
            Confirm cancellation
          </button>
        </details>
      )}
    </>
  )
}
function Applicant({ role: r, a, today }: { role: Vacancy; a: Application; today: string }) {
  const { user, save, busy } = useApp()
  const current = a.offers.at(-1)
  const own = user.name === a.account
  const act = (action: string, extra?: object) =>
    save(
      'hiring',
      {
        action,
        code: r.code,
        ...(own ? { revision: a.revision } : { account: a.account, version: r.version }),
        ...extra,
      },
      'Application updated',
    )
  const open = r.status === 'Open' && ['Applied', 'Screened', 'Interview', 'Offered'].includes(a.status)
  return (
    <div className="stack enterpriseLine">
      <div className="appLine">
        <strong>{own ? 'Your application' : a.account}</strong>
        <span className="badge blue">{a.status}</span>
      </div>
      <div>
        <p>{a.statement}</p>
        <small>
          Applied {stamp(a.submitted)}
          {a.interview ? ' · Interview ' + a.interview : ''}
        </small>
      </div>
      {current && (
        <div className="notice">
          <strong>
            Offer {current.revision} · {salary(current.salary)} per year · Starts {current.start}
          </strong>
          {a.offers.length > 1 && (
            <details>
              <summary>Superseded offers</summary>
              {a.offers.slice(0, -1).map((o) => (
                <p key={o.revision}>
                  {o.revision} · {salary(o.salary)} · Start {o.start} · {o.author}
                </p>
              ))}
            </details>
          )}
        </div>
      )}
      {own && open && (
        <div className="chipRow">
          {a.status === 'Offered' && current && (
            <button
              className="btn primary"
              disabled={busy || current.start < today}
              onClick={() => act('accept')}
            >
              Accept offer {current.revision}
            </button>
          )}
          <button className="btn" disabled={busy} onClick={() => act('withdraw')}>
            Withdraw application
          </button>
        </div>
      )}
      {!own && r.manage && open && (
        <>
          {a.status === 'Applied' && (
            <div>
              <button className="btn" disabled={busy} onClick={() => act('screen')}>
                Advance to screening
              </button>
            </div>
          )}
          {['Screened', 'Interview'].includes(a.status) && (
            <form
              className="chipRow"
              onSubmit={(e) => {
                e.preventDefault()
                act('interview', { date: new FormData(e.currentTarget).get('date') })
              }}
            >
              <input
                aria-label="Interview date"
                type="date"
                name="date"
                defaultValue={a.interview || today}
                min={today}
                required
              />
              <button className="btn" disabled={busy}>
                Schedule interview
              </button>
            </form>
          )}
          {hrAccess(user) && ['Interview', 'Offered'].includes(a.status) && a.interview! <= today && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                act('offer', Object.fromEntries(new FormData(e.currentTarget)))
              }}
            >
              <div className="formgrid">
                <label>
                  Annual salary in USD
                  <input
                    name="salary"
                    type="number"
                    required
                    min="1"
                    max={r.budget}
                    defaultValue={current?.salary}
                  />
                </label>
                <label>
                  Employment start
                  <input
                    name="start"
                    type="date"
                    required
                    min={today}
                    defaultValue={current?.start ?? (r.planned < today ? today : r.planned)}
                  />
                </label>
              </div>
              <div>
                <button className="btn primary" disabled={busy}>
                  {current ? 'Replace previous offer' : 'Issue offer'}
                </button>
              </div>
            </form>
          )}
          <div>
            <button className="link" disabled={busy} onClick={() => act('decline')}>
              Decline application
            </button>
          </div>
        </>
      )}
    </div>
  )
}
