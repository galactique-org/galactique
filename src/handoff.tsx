import { useState } from 'react'
import { ArrowLeftRight, Download } from 'lucide-react'
import { batch, alternate } from '../shared/handoff'
import type { Delta, Handoff, Log, Control } from '../shared/handoff'
import { api, download, stamp, Select, useApp } from './common'
import { useResource } from './data'

export function HandoffDesk({ run }: { run: string }) {
  const { save, busy } = useApp()
  const state = useResource<Handoff | null>('handoff?run=' + run)
  return (
    <section className="card pad stack">
      <div className="chipRow">
        <ArrowLeftRight />
        <h2>Rehearse a writer switch</h2>
        <span className="badge blue">Isolated copies</span>
      </div>
      <p>
        Replay changes to identities, titles and relationships in two private copies of this package.
        History stays in the verified snapshot. Live records and routing stay unchanged.
      </p>
      {state?.data === null ? (
        <div>
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => save('handoff', { action: 'open', run }, 'Two copies prepared')}
          >
            Start writer rehearsal
          </button>
        </div>
      ) : state?.data ? (
        <Console data={state.data} stale={!!state.refreshing} />
      ) : (
        <p>{state?.error || 'Checking for a saved rehearsal…'}</p>
      )}
    </section>
  )
}
function Console({ data: d, stale }: { data: Handoff; stale: boolean }) {
  const { busy, save, notify } = useApp()
  const { run, epoch, head, writer, delivered, checkpoint } = d
  const waiting = head - delivered,
    other = alternate(writer)
  const through = Math.min(head, delivered + 100)
  const [loading, setLoading] = useState(false)
  const [events, review] = useState<Delta[]>()
  const blocked = busy || stale || loading
  async function evidence() {
    setLoading(true)
    try {
      const logs: Log[] = []
      do {
        const page: { control: Control; logs: Log[] } = await api(
          'handoff?run=' + run + '&after=' + logs.length,
        )
        if (
          page.control.head !== head ||
          page.control.delivered !== delivered ||
          page.control.epoch !== epoch ||
          (!page.logs.length && logs.length < head)
        )
          throw Error('Rehearsal changed. Refresh before export.')
        logs.push(...page.logs)
      } while (logs.length < head)
      download(
        'rehearsal-' + run.slice(0, 8) + '.json',
        JSON.stringify(
          { format: 'galactique-replay-report-1', ...d, logs, cutoverApproved: false },
          null,
          2,
        ),
      )
    } catch (e) {
      notify((e as Error).message, true)
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      <div className="enterpriseStats">
        <div>
          <small>Simulated writer</small>
          <strong>
            {writer} · epoch {epoch}
          </strong>
        </div>
        <div>
          <small>Delivered changes</small>
          <strong>
            {delivered} of {head}
          </strong>
        </div>
        <div>
          <small>Comparison</small>
          <strong>{d.matched ? 'Copies match' : waiting ? 'Delivery pending' : 'Digests differ'}</strong>
        </div>
      </div>
      <div className="chipRow">
        {waiting > 0 && (
          <button
            className="btn primary"
            disabled={blocked}
            onClick={() => save('handoff', { action: 'sync', run, epoch, through }, 'Delivery recorded')}
          >
            Deliver to {other} through {through}
          </button>
        )}
        <button
          className="btn"
          disabled={blocked || !d.matched}
          onClick={() =>
            save('handoff', { action: 'switch', run, epoch, checkpoint }, 'Simulated writer changed')
          }
        >
          Switch writer to {other}
        </button>
        <button className="btn" disabled={blocked} onClick={evidence}>
          <Download />
          Export rehearsal
        </button>
      </div>
      <details>
        <summary>Inspect both SHA-256 digests and recent writer changes</summary>
        {Object.entries(d.digests).map(([side, hash]) => (
          <p key={side}>
            {side} · {hash}
          </p>
        ))}
        {d.authority.map((a) => (
          <p key={a.epoch}>
            {stamp(a.at)} · {a.actor} set {a.writer} at epoch {a.epoch} after {a.head} events
          </p>
        ))}
      </details>
      <EventForm key={epoch + '-' + head} data={d} disabled={blocked} />
      <details className="enterpriseLine">
        <summary>Replay a JSON batch</summary>
        <div className="stack">
          <p>
            Use up to 100 consecutive events. Replaying an identical token is safe. A gap or conflicting
            change rejects the entire batch.
          </p>
          <input
            type="file"
            aria-label="Rehearsal changes"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              review(undefined)
              if (!file) return
              try {
                if (file.size > 1000000) throw Error()
                const parsed = batch.parse(JSON.parse(await file.text()))
                if (parsed.run !== d.run) throw Error()
                review(parsed.events)
              } catch {
                notify('Choose an galactique-deltas-1 file for this package, up to 1 MB.', true)
              }
            }}
          />
          {events && (
            <>
              {events.map((e, i) => (
                <p key={i}>
                  {e.writer} · {e.epoch} · #{e.sequence} · {e.external} · {JSON.stringify(e.change)}
                </p>
              ))}
              <div>
                <button
                  className="btn"
                  disabled={blocked}
                  onClick={async () => {
                    if (
                      await save(
                        'handoff',
                        { action: 'send', format: 'galactique-deltas-1', events, run },
                        'Batch checked',
                      )
                    )
                      review(undefined)
                  }}
                >
                  Replay {events.length} changes
                </button>
              </div>
            </>
          )}
        </div>
      </details>
      <h3>Recent changes · latest 50</h3>
      {d.recent.length === 0 && (
        <p>
          Record a change, deliver it, then switch writers. Make another change on the new writer and
          deliver it before switching back.
        </p>
      )}
      {d.recent.map(({ event: e, deliveredAt, actor }) => (
        <div className="enterpriseLine" key={e.token}>
          <div className="appLine">
            <strong>
              #{e.sequence} · {e.writer} · {e.change.kind} · {e.external}
            </strong>
            <span className={'badge ' + (deliveredAt ? 'green' : 'orange')}>
              {deliveredAt ? 'Delivered' : 'Queued'}
            </span>
          </div>
          <p>
            {actor} · epoch {e.epoch} · {e.token}
          </p>
        </div>
      ))}
    </>
  )
}
function EventForm({ data: d, disabled }: { data: Handoff; disabled: boolean }) {
  const { save } = useApp()
  const [kind, choose] = useState<Delta['change']['kind']>('Edit')
  const [key, pick] = useState(''),
    [token] = useState(() => crypto.randomUUID())
  const active = d.rows.filter((r) => !r.deleted && !r.merged)
  const row = active.find((r) => r.external === key) ?? active[0]
  const creating = kind === 'Create'
  const [intent, mode] = useState('send')
  return (
    <form
      className="stack enterpriseLine"
      onSubmit={async (e) => {
        e.preventDefault()
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
        const revision = row?.revision
        const change: Delta['change'] =
          kind === 'Create'
            ? { kind, number: f.number, title: f.title, caller: f.caller }
            : kind === 'Edit'
              ? { kind, title: f.title, revision }
              : kind === 'Reparent'
                ? { kind, revision, parent: f.dest || null }
                : kind === 'Delete'
                  ? { kind, revision }
                  : { kind, revision, into: f.dest }
        const event: Delta = {
          writer: d.writer,
          epoch: d.epoch,
          sequence: d.head + 1,
          external: creating ? f.key : row.external,
          token,
          change,
        }
        const payload = { format: 'galactique-deltas-1', run: d.run, events: [event] }
        if (intent === 'download')
          download('event-' + event.sequence + '.json', JSON.stringify(payload, null, 2))
        else await save('handoff', { action: 'send', ...payload }, 'Event recorded')
      }}
    >
      <h3>
        Event {d.head + 1} on {d.writer}
      </h3>
      <div className="formgrid">
        <Select
          label="Change type"
          value={kind}
          options={['Edit', 'Create', 'Reparent', 'Merge', 'Delete']}
          onChange={(k) => choose(k as typeof kind)}
        />
        {creating ? (
          <>
            <label>
              Source key
              <input required name="key" />
            </label>
            <label>
              Incident number
              <input required name="number" />
            </label>
            <label>
              Caller
              <select name="caller" required>
                {d.callers.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </>
        ) : row ? (
          <Select
            label="Incident to change"
            value={row.external}
            options={active.map((r) => [r.external, r.number + ' · v' + r.revision + ' · ' + r.title])}
            onChange={pick}
          />
        ) : (
          <p>No active incidents. Create one first.</p>
        )}
        {(kind === 'Edit' || creating) && (
          <label>
            New incident title
            <input name="title" required maxLength={180} />
          </label>
        )}
        {(kind === 'Reparent' || kind === 'Merge') && (
          <label>
            {kind === 'Merge' ? 'Merge into' : 'New parent'}
            <select name="dest" required={kind === 'Merge'}>
              <option value="">{kind === 'Merge' ? 'Choose a destination' : 'No parent'}</option>
              {active
                .filter((r) => r !== row)
                .map((r) => (
                  <option key={r.external} value={r.external}>
                    {r.number} · {r.title}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>
      {!creating && row && (
        <small>
          {row.external} · {row.title} · {row.parent ? 'Parent ' + row.parent : 'No parent'} · revision{' '}
          {row.revision}
        </small>
      )}
      {kind === 'Delete' && (
        <p>Retains the source key and marks this incident deleted in the rehearsal.</p>
      )}
      <div className="chipRow">
        <button
          disabled={disabled || (!creating && !row)}
          className="btn primary"
          onClick={() => mode('send')}
        >
          Record change
        </button>
        <button
          disabled={disabled || (!creating && !row)}
          className="btn"
          onClick={() => mode('download')}
        >
          Save event as JSON
        </button>
      </div>
    </form>
  )
}
