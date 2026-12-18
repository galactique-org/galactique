import { useState } from 'react'
import { useData } from './data'
import { useApp, stamp } from './common'
import { canApprove } from '../shared/model'
import type { Procedure } from '../server/procedures'
export function Procedures() {
  const { save, user, busy, byKey, show } = useApp()
  const [tasks, set] = useState(''),
    [to, route] = useState(''),
    [open, toggle] = useState(false)
  const plans = useData<Procedure[]>(open ? 'procedures' : '')
  return (
    <details className="card pad" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Delegate tasks with approval</summary>
      <div className="stack">
        <p>
          Transfer up to ten open tasks. A different approver must review the exact assignments. You have
          one hour to run the approved transfer.
        </p>
        <label>
          Task numbers
          <input placeholder="TASK… , TASK…" value={tasks} onChange={(e) => set(e.target.value)} />
        </label>
        <label>
          New owner · exact account name
          <input value={to} onChange={(e) => route(e.target.value)} />
        </label>
        <button
          className="btn"
          disabled={busy || !to.trim() || !tasks.trim()}
          onClick={async () => {
            if (
              await save(
                'procedures',
                {
                  action: 'propose',
                  tasks: tasks
                    .trim()
                    .toUpperCase()
                    .split(/[,\s]+/),
                  to,
                },
                'Submitted for review',
              )
            ) {
              set('')
              route('')
            }
          }}
        >
          Request transfer
        </button>
        <small>Latest 100 transfers</small>
        {plans?.map((p) => {
          const active = ['Approved', 'Proposed'].includes(p.state),
            mine = p.author === user.name,
            review = canApprove(byKey.task, user),
            expired = active && p.expires <= Date.now()
          const button = (action: string, label: string) => (
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                save('procedures', { action, id: p.id, revision: p.revision }, 'Transfer updated')
              }
            >
              {label}
            </button>
          )
          return (
            <section key={p.id} className="card pad stack">
              <b>
                {expired ? 'Expired' : p.state} · {p.author}{' '}
                {active && ' · Run before ' + stamp(p.expires)}
              </b>
              {p.lines.map((l) => (
                <div key={l.id}>
                  <button className="link" onClick={() => show(l.id)}>
                    {l.id}
                  </button>{' '}
                  · {l.owner || 'Unassigned'} → {p.to}
                </div>
              ))}
              {p.history.map((h) => (
                <small key={h.action}>
                  {stamp(h.at)} · {h.actor} · {h.action}
                </small>
              ))}
              <div className="row wrap">
                {!expired &&
                  p.state === 'Proposed' &&
                  review &&
                  !mine &&
                  p.to !== user.name &&
                  button('approve', 'Approve transfer')}
                {!expired && p.state === 'Approved' && mine && button('run', 'Run transfer')}
                {p.state === 'Applied' && (mine || review) && button('undo', 'Restore prior owners')}
                {active && (mine || review) && button('cancel', 'Cancel transfer')}
              </div>
            </section>
          )
        })}
      </div>
    </details>
  )
}
