import { useState } from 'react'
import { Plus, Radio, RefreshCcw, X } from 'lucide-react'
import { useApp, Empty, Select, stamp } from './common'
import { useData } from './data'
import type { Item } from '../shared/model'

type Feed = {
  name: string
  models: string[]
  ready: number
  leased: number
  delayed: number
  failed: number
  delivered: number
}
type Failure = { seq: string; topic: string; record: string; reason: string }
export function Deliveries() {
  const { schemas, byKey, busy, save, show } = useApp()
  const [name, change] = useState(''),
    [models, set] = useState<string[]>([]),
    [selected, expand] = useState('')
  const feeds = useData<Feed[]>('feeds')
  const failures = useData<Failure[]>(selected ? 'feeds/' + selected : '')
  return (
    <div className="designGrid">
      <form
        className="card pad settingsCol"
        onSubmit={async (e) => {
          e.preventDefault()
          if (await save('feeds', { name, models }, 'Delivery feed created')) {
            change('')
            set([])
          }
        }}
      >
        <h2>New delivery feed</h2>
        <p>
          Subscribe to future changes. A client claims a batch through the server API and acknowledges it
          after processing.
        </p>
        <label>
          Feed ID
          <input
            value={name}
            required
            pattern="[a-z][a-z0-9_\-]{1,48}"
            placeholder="finance"
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <label>
          Source models
          <Select
            value=""
            required={!models.length}
            options={schemas.filter((s) => !models.includes(s.key)).map((s) => [s.key, s.label])}
            placeholder="Add a model…"
            onChange={(v) => v && set([...models, v])}
          />
        </label>
        <div className="chipRow">
          {models.map((k) => (
            <button
              className="modelChip"
              type="button"
              key={k}
              onClick={() => set(models.filter((m) => m !== k))}
            >
              {byKey[k].label}
              <X size={14} />
            </button>
          ))}
        </div>
        <button className="btn primary" disabled={busy}>
          <Plus />
          Create feed
        </button>
      </form>
      <div className="designPanels">
        {feeds?.map((f) => (
          <section key={f.name} className="card pad stack">
            <div className="appLine">
              <h2 className="row">
                <Radio size={18} />
                {f.name}
              </h2>
              {f.failed > 0 && (
                <button className="btn" onClick={() => expand(selected === f.name ? '' : f.name)}>
                  Review failed
                </button>
              )}
            </div>
            <p>{f.models.map((k) => byKey[k].label).join(' · ')}</p>
            <div className="appLine">
              {(['ready', 'leased', 'delayed', 'failed', 'delivered'] as const).map((k) => (
                <span key={k}>
                  <b>{f[k]}</b> {k}
                </span>
              ))}
            </div>
            {selected === f.name &&
              failures?.map((r) => (
                <div key={r.seq} className="appLine">
                  <button className="link" onClick={() => show(r.record)}>
                    {r.record}
                  </button>
                  <span>
                    {r.topic} · {r.reason || 'Claim expired'}
                  </span>
                  <button
                    disabled={busy}
                    className="btn"
                    onClick={() =>
                      save('feeds/' + f.name + '/replay', { seq: r.seq }, 'Queued for delivery')
                    }
                  >
                    <RefreshCcw />
                    Replay
                  </button>
                </div>
              ))}
          </section>
        ))}
        {feeds && !feeds.length && (
          <section className="card">
            <Empty>No delivery feeds configured</Empty>
          </section>
        )}
        <section className="card pad stack">
          <h2>Connect a local client</h2>
          <p>
            {window.portable
              ? 'This copy stores events in your browser. The API is available from the Node server.'
              : 'Clients can claim up to 100 revisions per batch. Each claim lasts one minute.'}{' '}
            Failed deliveries can be replayed after five attempts.
          </p>
          <pre>
            POST /api/intake{'\n'}POST /api/feeds/{selected || feeds?.[0]?.name || 'feed'}/claim{'\n'}
            POST /api/feeds/{selected || feeds?.[0]?.name || 'feed'}/ack
          </pre>
        </section>
      </div>
    </div>
  )
}

type Signal = { key: string; at: number; value: number; threshold: number; event?: string }
export function Readings({ record }: { record: Item }) {
  const path = 'signals/' + record.id
  const data = useData<Signal[]>(path)
  const { save, show, busy } = useApp()
  const [value, change] = useState('')
  const threshold = Number(record.fields['Threshold (ms)'])
  const peak = Math.max(threshold || 1, ...(data || []).map((d) => d.value))
  const bars = data?.slice(0, 35).reverse()
  return (
    <div className="stack">
      <h2>Response time</h2>
      {record.state === 'Active' && threshold > 0 ? (
        <form
          className="appLine"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await save(path, { value: Number(value), key: crypto.randomUUID() }, 'Reading recorded'))
              change('')
          }}
        >
          <label>
            Latency in milliseconds
            <input
              required
              type="number"
              min="0"
              step="any"
              value={value}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <button className="btn primary" disabled={busy}>
            Record reading
          </button>
        </form>
      ) : (
        <p>Activate this monitor with a positive latency threshold to accept readings.</p>
      )}
      <p>
        Send readings to POST /api/{path}. A breach opens an event. At twice the threshold a critical
        incident opens for review.
      </p>
      {bars && !!bars.length && (
        <>
          <div className="signalBars" aria-label="Recent latency readings">
            {bars.map((r) => (
              <i
                key={r.key}
                title={stamp(r.at) + ' · ' + r.value + ' ms'}
                style={{
                  height: Math.max(2, (r.value / peak) * 100) + '%',
                  background: r.value > r.threshold ? '#de7643' : '#345ff4',
                }}
              />
            ))}
          </div>
          <h3>Recent readings</h3>
          {data?.map((r) => (
            <div className="appLine" key={r.key}>
              <small>{stamp(r.at)}</small>
              <b>
                {r.value} / {r.threshold} ms
              </b>
              <span className={'badge ' + (r.value > r.threshold ? 'orange' : 'green')}>
                {r.value > r.threshold ? 'Breach' : 'Healthy'}
              </span>
              {r.event && (
                <button className="link" onClick={() => show(r.event!)}>
                  {r.event}
                </button>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
type Movement = {
  version: number
  actor: string
  delta: number
  balance: number
  reason: string
  receipt?: string
  at: number
}
export function Movements({ record }: { record: Item }) {
  const { save, busy, show } = useApp()
  const path = 'movements/' + record.id
  const history = useData<Movement[]>(path)
  const [token, key] = useState(() => crypto.randomUUID())
  const [reason, note] = useState(''),
    [quantity, change] = useState(''),
    [direction, set] = useState('-1')
  const balance = Number(record.fields['On hand'] || 0)
  const next = balance + Number(direction) * Number(quantity)
  return (
    <div className="stack">
      <h2>
        {record.fields.Product || record.title} · {balance} on hand
      </h2>
      {!record.ended && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const result = await save(
              path,
              { version: record.version, delta: Number(quantity) * Number(direction), reason, token },
              'Stock movement recorded',
            )
            if (result) {
              key(crypto.randomUUID())
              change('')
              note('')
            }
          }}
        >
          <div className="formgrid">
            <label>
              Movement
              <Select
                value={direction}
                options={[
                  ['-1', 'Issue stock'],
                  ['1', 'Add stock'],
                ]}
                onChange={set}
              />
            </label>
            <label>
              Units
              <input
                required
                type="number"
                min={1}
                max={1000000000}
                value={quantity}
                onChange={(e) => change(e.target.value)}
              />
            </label>
          </div>
          <label>
            Movement reason
            <input
              required
              maxLength={180}
              placeholder="Issued to reception"
              value={reason}
              onChange={(e) => note(e.target.value)}
            />
          </label>
          <div className="appLine">
            <span>{next < 0 ? 'Insufficient stock' : 'New balance · ' + next}</span>
            <button disabled={busy || next < 0} className="btn primary">
              Post movement
            </button>
          </div>
        </form>
      )}
      <h3>Recent movements</h3>
      {history?.map((row) => (
        <div className="appLine" key={row.version}>
          <div>
            <b>
              {row.delta > 0 ? '+' : ''}
              {row.delta} · {row.reason}
            </b>
            <p>
              {stamp(row.at)} · {row.actor}
            </p>
          </div>
          {row.receipt && (
            <button className="link" onClick={() => show(row.receipt!)}>
              {row.receipt}
            </button>
          )}
          <b>Balance {row.balance}</b>
        </div>
      ))}
      {history && !history.length && <p>No movements since opening balance.</p>}
    </div>
  )
}
