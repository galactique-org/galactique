import { useState } from 'react'
import { Pause, Play, Activity, Server, Clock3 } from 'lucide-react'
import type { Operations } from '../shared/agent'
import { elapsed, stamp, useApp } from './common'
import { useResource } from './data'

export function Runtime() {
  const { save, busy, reload } = useApp()
  const [confirm, ask] = useState(false)
  const resource = useResource<Operations>('operations')
  const data = resource?.data
  if (!data) return <p>{resource?.error || 'Checking server…'}</p>
  const { jobs, workers, counts, model, agentEnabled, agentConfigured, requests, actions } = data
  const mode = agentConfigured ? (agentEnabled ? 'Enabled' : 'Paused') : 'Local commands'
  return (
    <div className="runtimeGrid">
      <section className="card pad stack">
        <div className="appLine">
          <h2>OpenAI access</h2>
          <b>{mode}</b>
        </div>
        <p>
          {model || 'No provider connected'} · {counts.aiInFlight} active requests
        </p>
        <div>
          <progress value={requests} max={300} aria-label="Hourly requests" />
          <p>{requests} of 300 requests this hour · 30 per account</p>
        </div>
        <p>
          One request can make several calls to the model. The limit counts agent turns, including failed
          attempts. Check provider billing separately.
        </p>
        {agentConfigured &&
          (!confirm ? (
            <button className="btn" disabled={busy} onClick={() => ask(true)}>
              {agentEnabled ? <Pause /> : <Play />}
              {agentEnabled ? 'Pause OpenAI' : 'Resume OpenAI'}
            </button>
          ) : (
            <>
              <p>
                {agentEnabled
                  ? 'Pause new requests and block confirmation of pending OpenAI proposals for everyone. Requests in progress may finish. Local commands stay available.'
                  : 'Allow users to send authorized workspace data to OpenAI again.'}
              </p>
              <div className="row">
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await save(
                        'operations/agent',
                        { enabled: !agentEnabled },
                        agentEnabled ? 'OpenAI paused' : 'OpenAI resumed',
                      )
                    )
                      ask(false)
                  }}
                >
                  Confirm
                </button>
                <button className="btn" onClick={() => ask(false)}>
                  Cancel
                </button>
              </div>
            </>
          ))}
      </section>
      <section className="card pad stack">
        <div className="appLine">
          <h2 className="row">
            <Server size={17} /> Server
          </h2>
          <button className="link" onClick={() => reload()}>
            Refresh
          </button>
        </div>
        <p>
          {counts.completed} completed requests · {counts.failures} server or worker failures since
          startup
        </p>
        <h3 className="row">
          <Clock3 size={16} /> Scheduled work
        </h3>
        <p>
          {jobs.failed} failed jobs · {jobs.overdue} overdue
        </p>
        {['timers', 'breaches', 'cleanup', 'monthly reports'].map((name) => {
          const worker = workers.find((x) => x.name === name)
          const late =
            !worker ||
            Date.now() - worker.at >
              (name === 'cleanup' || name === 'monthly reports' ? 3700000 : 120000)
          return (
            <div key={name} className="appLine">
              <b>{name}</b>
              <span style={{ color: late ? '#b33c28' : '#147666' }}>
                {worker ? (late ? 'Delayed · ' : '') + elapsed(worker.at) : 'No heartbeat'}
              </span>
            </div>
          )
        })}
      </section>
      <section className="card pad">
        <h2 className="row">
          <Activity size={16} /> Recent agent activity
        </h2>
        {actions.length ? (
          actions.map((a, i) => (
            <div className="release" key={i}>
              <b>{a.actor}</b>
              <span>{a.verb}</span>
              <span className="right">{stamp(a.at)}</span>
            </div>
          ))
        ) : (
          <p>No agent activity yet.</p>
        )}
      </section>
    </div>
  )
}
