import { useState } from 'react'
import { CalendarDays, Clock3, Download } from 'lucide-react'
import { minutes } from '../shared/timekeeping'
import type { Block, Card, Shift, Times, Change, TimeBatch, Interval } from '../shared/timekeeping'
import { hrAccess, utcToday } from '../shared/staffing'
import { Select, stamp, download, useApp } from './common'
import { useResource } from './data'
const label = (t: Interval) =>
  t.start.replace('T', ' ') +
  ' – ' +
  (t.end.startsWith(t.start.slice(0, 10)) ? t.end.slice(11) : t.end.replace('T', ' '))
const net = (changes: Change[]) => changes.reduce((sum, c) => sum + c.delta, 0)
const saveBatch = (b: TimeBatch) =>
  download('worked-minutes-' + b.period + '-' + b.id + '.json', JSON.stringify(b, null, 2))
function TimeFields({ initial }: { initial?: Interval }) {
  return (
    <>
      <label>
        Start UTC
        <input type="datetime-local" name="start" defaultValue={initial?.start} required />
      </label>
      <label>
        End UTC
        <input type="datetime-local" name="end" defaultValue={initial?.end} required />
      </label>
    </>
  )
}
function Schedule({ data }: { data: Times }) {
  const { user, busy, save } = useApp()
  const hr = hrAccess(user)
  const team = data.members.filter((w) => hr || w.manager === user.name)
  const [worker, assign] = useState(''),
    [skill, requireSkill] = useState('')
  const member = team.find((m) => m.id === worker) ?? team[0]
  const chosen = member?.skills.includes(skill) ? skill : member?.skills[0] || ''
  const [id, reset] = useState(() => crypto.randomUUID())
  if (!team.length) return null
  return (
    <section className="card pad stack">
      <div className="chipRow">
        <CalendarDays />
        <h2>Schedule a shift</h2>
      </div>
      <Select
        label="Team member"
        value={member.id}
        options={team.map((w) => [w.id, w.account])}
        onChange={(v) => {
          assign(v)
          requireSkill('')
        }}
      />
      {hr && member.account !== user.name && (
        <form
          className="chipRow"
          key={member.id}
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            if (
              await save(
                'timekeeping',
                { action: 'skill', worker: member.id, skill: new FormData(form).get('skill') },
                'Skill recorded',
              )
            )
              form.reset()
          }}
        >
          <label>
            Verified skill
            <input name="skill" placeholder="Customer support" maxLength={48} required />
          </label>
          <button className="btn" disabled={busy}>
            Attest skill
          </button>
        </form>
      )}
      {!chosen ? (
        <p>People Ops must verify a skill before scheduling this person.</p>
      ) : (
        <form
          key={id}
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (
              await save(
                'timekeeping',
                {
                  action: 'publish',
                  id,
                  worker: member.id,
                  skill: chosen,
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                },
                'Shift published',
              )
            )
              reset(crypto.randomUUID())
          }}
        >
          <div className="formgrid">
            <Select
              label="Required skill"
              value={chosen}
              options={member.skills}
              onChange={requireSkill}
            />
            <TimeFields />
          </div>
          <div>
            <button className="btn primary" disabled={busy}>
              Publish shift
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
function ShiftRow({ s, data, report }: { s: Shift; data: Times; report: (s: Shift) => void }) {
  const { user, busy, save } = useApp()
  const [to, choose] = useState('')
  const mine = data.mine === s.worker
  const managing =
    hrAccess(user) || data.members.some((w) => w.id === s.worker && w.manager === user.name)
  const future = Date.parse(s.start + 'Z') > Date.now()
  const options = data.options.find((o) => o.id === s.id)?.people ?? []
  const act = (action: string, name: string) => (
    <button
      className="btn"
      disabled={busy || (action === 'offer' && !to)}
      onClick={() =>
        save(
          'timekeeping',
          { action, id: s.id, version: s.version, ...(action === 'offer' ? { replacement: to } : {}) },
          'Schedule updated',
        )
      }
    >
      {name}
    </button>
  )
  return (
    <div className="enterpriseLine">
      <div className="appLine">
        <strong>
          {s.account} · {s.skill}
        </strong>
        <span className={'badge ' + (future ? 'blue' : '')}>{label(s)}</span>
      </div>
      <div className="chipRow">
        {future && s.offered && <span>Offered to {s.replacement}</span>}
        {future && s.replacement === user.name && (
          <>
            {act('take', 'Take shift')}
            {act('pass', 'Pass')}
          </>
        )}
        {mine &&
          future &&
          (s.offered ? (
            act('recall', 'Withdraw request')
          ) : options.length ? (
            <>
              <Select
                label="Ask for coverage"
                value={to}
                options={options.map((o) => [o.id, o.account])}
                onChange={choose}
                placeholder="Qualified colleague"
              />
              {act('offer', 'Offer shift')}
            </>
          ) : (
            <small>No other qualified teammates</small>
          ))}
        {future && managing && act('cancelShift', 'Cancel shift')}
        {mine && Date.parse(s.end + 'Z') <= Date.now() && !data.cards.some((c) => c.shift === s.id) && (
          <button className="btn" onClick={() => report(s)}>
            Report this shift
          </button>
        )}
      </div>
    </div>
  )
}
function TimeForm({ card, shift, done }: { card?: Card; shift?: Shift; done?: () => void }) {
  const { busy, save } = useApp()
  const initial = card?.returned ?? card?.approved
  const [id, reset] = useState(() => crypto.randomUUID())
  return (
    <form
      key={id}
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const fields = Object.fromEntries(new FormData(e.currentTarget))
        const block = { ...fields, pause: Number(fields.pause) }
        const command = card
          ? { action: 'correct', id: card.id, version: card.version, block }
          : { action: 'submit', id, block, ...(shift ? { shift: shift.id } : {}) }
        if (await save('timekeeping', command, 'Sent for manager review')) {
          reset(crypto.randomUUID())
          done?.()
        }
      }}
    >
      {shift && (
        <p>
          Reporting {shift.skill} · {label(shift)}
        </p>
      )}
      <div className="formgrid">
        <TimeFields initial={initial ?? shift} />
        <label>
          Unpaid break in minutes
          <input
            name="pause"
            type="number"
            min={0}
            max={1439}
            defaultValue={initial?.pause ?? 0}
            required
          />
        </label>
        <label>
          Work note
          <input name="note" defaultValue={initial?.note} maxLength={240} required />
        </label>
      </div>
      <div className="chipRow">
        <button className="btn primary" disabled={busy}>
          {card ? 'Submit correction' : 'Submit time'}
        </button>
        {done && (
          <button className="btn" type="button" onClick={done}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
function CardRow({ card, canDecide }: { card: Card; canDecide: boolean }) {
  const { user, busy, save } = useApp()
  const [editing, edit] = useState(false),
    [reason, setReason] = useState('')
  const review = (approve: boolean) =>
    save(
      'timekeeping',
      { action: 'decide', id: card.id, version: card.version, approve, reason },
      approve ? 'Hours approved' : 'Entry returned',
    )
  const detail = (b: Block) =>
    label(b) + ' · ' + minutes(b) + ' min worked · ' + b.pause + ' min break · ' + b.note
  return (
    <div className="enterpriseLine stack">
      <div className="appLine">
        <strong>{card.account}</strong>
        <span className={'badge ' + (card.pending ? 'blue' : card.returned ? 'orange' : 'green')}>
          {card.pending
            ? card.approved
              ? 'Correction pending'
              : 'Pending review'
            : card.returned
              ? 'Returned'
              : 'Approved'}
        </span>
      </div>
      {card.approved && <small>Time card ID · {card.id}</small>}
      {card.pending && <p>{detail(card.pending)}</p>}
      {card.returned && <p>Returned · {detail(card.returned)}</p>}
      {card.approved && <p>Approved · {detail(card.approved)}</p>}
      {card.decision && (
        <small>
          Last review by {card.decision.actor} · {stamp(card.decision.at)} · {card.decision.reason}
        </small>
      )}
      {card.pending && canDecide && (
        <div className="chipRow">
          <label>
            Decision note
            <input maxLength={240} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button className="btn primary" disabled={busy || !reason.trim()} onClick={() => review(true)}>
            Approve hours
          </button>
          <button className="btn" disabled={busy || !reason.trim()} onClick={() => review(false)}>
            Return hours
          </button>
        </div>
      )}
      {!card.pending &&
        user.name === card.account &&
        (editing ? (
          <TimeForm card={card} done={() => edit(false)} />
        ) : (
          <div>
            <button className="btn" onClick={() => edit(true)}>
              Correct entry
            </button>
          </div>
        ))}
    </div>
  )
}
function Payroll({ data, select }: { data: Times; select: (s: string) => void }) {
  const { busy, save } = useApp()
  return (
    <section className="card pad stack">
      <div className="appLine">
        <h2>Payroll export</h2>
        <label>
          Work month
          <input
            type="month"
            value={data.period}
            onChange={(e) => {
              if (e.target.value) select(e.target.value)
            }}
          />
        </label>
      </div>
      <p>
        Group approved minutes by UTC start month. Later corrections contribute only the difference. Each
        batch can be downloaded again.
      </p>
      {data.changes.map((c) => (
        <div className="enterpriseLine" key={c.id + c.revision}>
          <strong>
            {c.account} · {label(c.block)}
          </strong>
          <p>
            {c.before} → {c.after} minutes · Approved by {c.manager}
          </p>
        </div>
      ))}
      {data.changes.length ? (
        <div>
          <button
            className="btn primary"
            disabled={busy}
            onClick={async () => {
              const result = await save(
                'timekeeping',
                { action: 'batch', period: data.period, signature: data.signature },
                'Export recorded',
              )
              if (result) saveBatch(result)
            }}
          >
            <Download size={16} />
            Create batch · {net(data.changes)} min
          </button>
        </div>
      ) : (
        <p>No unexported changes in {data.period}.</p>
      )}
      {data.batches.map((b) => (
        <div className="appLine enterpriseLine" key={b.id}>
          <div>
            <strong>
              {net(b.changes)} min · {b.changes.length} changes
            </strong>
            <p>
              {stamp(b.at)} · {b.actor} · {b.id}
            </p>
          </div>
          <button className="btn" onClick={() => saveBatch(b)}>
            Download JSON
          </button>
        </div>
      ))}
    </section>
  )
}
export function TimeDesk() {
  const { user } = useApp()
  const [period, select] = useState(utcToday().slice(0, 7)),
    [shift, setShift] = useState<Shift>()
  const resource = useResource<Times>('timekeeping?period=' + period)
  const data = resource?.data
  if (!data) return <p>{resource?.error || 'Loading schedules…'}</p>
  const hr = hrAccess(user)
  const visible = data.shifts.filter(
    (s) =>
      !s.canceled &&
      (s.worker === data.mine ||
        Date.parse(s.start + 'Z') > Date.now() ||
        data.members.some((m) => m.id === s.worker)),
  )
  const review = (c: Card) =>
    user.name !== c.account && data.members.some((w) => w.id === c.worker && w.manager === user.name)
  const waiting = data.cards.filter((c) => c.pending && review(c))
  return (
    <>
      <section className="card pad stack">
        <div className="chipRow">
          <Clock3 />
          <h2>Shift coverage</h2>
        </div>
        <p>
          All times are UTC. Published shifts reserve the worker until a qualified colleague accepts
          coverage or the manager cancels the shift.
        </p>
        {!visible.length && <p>No shifts to show.</p>}
        {visible.map((s) => (
          <ShiftRow
            key={s.id + s.version}
            s={s}
            data={data}
            report={(s) => {
              setShift(s)
              document.getElementById('time-entry')?.scrollIntoView({ block: 'center' })
            }}
          />
        ))}
      </section>
      <Schedule data={data} />
      {data.mine && (
        <section id="time-entry" className="card pad stack">
          <h2>Report completed work</h2>
          <TimeForm
            key={shift?.id ?? 'manual'}
            shift={shift}
            done={shift ? () => setShift(undefined) : undefined}
          />
        </section>
      )}
      <section className="card pad stack">
        <div className="appLine">
          <h2>Time entries</h2>
          <span className="badge blue">{waiting.length} awaiting your review</span>
        </div>
        {!data.cards.length && <p>No time entries yet.</p>}
        {[...waiting, ...data.cards.filter((c) => !waiting.includes(c))].map((c) => (
          <CardRow key={c.id + c.version} card={c} canDecide={review(c)} />
        ))}
      </section>
      {hr && <Payroll data={data} select={select} />}
    </>
  )
}
