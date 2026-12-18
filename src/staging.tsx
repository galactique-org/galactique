import { useState, useRef } from 'react'
import { HandoffDesk } from './handoff'
import { Archive, Download, Upload } from 'lucide-react'
import { api, download, stamp, Select, useApp } from './common'
import { useData } from './data'
import { headerFor, historyExample, packageSchema } from '../shared/staging'
import type { Bundle, StageDetail, StageRow } from '../shared/staging'

export function Staging() {
  const { save, busy, notify, reload } = useApp()
  const runs = useData<StageRow[]>('staging')
  const [selected, pick] = useState(''),
    [progress, update] = useState(''),
    [bundle, set] = useState<Bundle>()
  const file = useRef<HTMLInputElement>(null)
  const stop = useRef(false)
  const current = runs?.find((r) => r.id === selected) ?? runs?.[0]
  async function stage(input: Bundle) {
    stop.current = false
    update('Indexing snapshot…')
    try {
      const header = await headerFor(input)
      const row: StageRow = await api('staging', { action: 'begin', header })
      pick(row.id)
      for (const page of input.pages) {
        if (stop.current) return
        if (row.received.includes(page.page)) continue
        update('Saving page ' + page.page + ' of ' + header.hashes.length)
        await api('staging', { action: 'page', id: row.id, page })
      }
      if (!stop.current) {
        update('Verifying links, clocks and files…')
        await api('staging', { action: 'verify', id: row.id })
        set(undefined)
      }
    } catch (e) {
      notify((e as Error).message, true)
    } finally {
      update('')
      await reload()
    }
  }
  return (
    <div className="stack enterprise">
      <section className="card pad stack">
        <div className="chipRow">
          <Archive />
          <h2>Rehearse incident history</h2>
          <span className="badge blue">Administrator only</span>
        </div>
        <p>
          Save synthetic history in this workspace. Each page is checked before a comparison copy can be
          selected. Live incidents, notifications and jobs stay untouched. All administrators can inspect
          the saved history.
        </p>
        <div className="chipRow">
          <button
            className="btn primary"
            disabled={!!progress || busy}
            onClick={async () => stage(bundle ?? (await historyExample()))}
          >
            {bundle ? 'Stage selected file' : 'Stage synthetic example'}
          </button>
          <input
            hidden
            type="file"
            accept=".json"
            ref={file}
            aria-label="Incident history package"
            onChange={async (e) => {
              const input = e.target.files?.[0]
              e.target.value = ''
              set(undefined)
              if (!input) return
              if (input.size > 21000000) return notify('Choose a file up to 21 MB.', true)
              try {
                const data = packageSchema.parse(JSON.parse(await input.text()))
                await headerFor(data)
                if (data.pages.some((p) => new TextEncoder().encode(JSON.stringify(p)).length > 1000000))
                  throw Error()
                set(data)
              } catch {
                notify(
                  'Use the galactique-history-1 example format with all pages and up to 1 MB per page.',
                  true,
                )
              }
            }}
          />
          <button className="btn" disabled={!!progress} onClick={() => file.current?.click()}>
            <Upload />
            Choose or resume file
          </button>
          <button
            className="btn"
            onClick={async () =>
              download('incident-history.json', JSON.stringify(await historyExample(), null, 2))
            }
          >
            <Download />
            Example package
          </button>
          {bundle && (
            <button className="link" disabled={!!progress} onClick={() => set(undefined)}>
              Clear selection
            </button>
          )}
        </div>
        {bundle && (
          <strong>
            {bundle.manifest.source} · {bundle.manifest.expectedRows} incidents · {bundle.pages.length}{' '}
            pages
          </strong>
        )}
        {progress && (
          <div className="chipRow" role="status">
            {progress}
            <button className="link" onClick={() => (stop.current = true)}>
              Pause after page
            </button>
          </div>
        )}
      </section>
      {current && (
        <section className="card pad stack">
          <div className="appLine">
            <h2>Saved rehearsals</h2>
            <Select
              label="Saved rehearsal"
              value={current.id}
              options={runs!.map((r) => [
                r.id,
                r.source + ' · ' + stamp(r.created) + ' · ' + r.id.slice(0, 8),
              ])}
              onChange={pick}
            />
          </div>
          <div className="chipRow">
            <span className={'badge ' + (current.status === 'Verified' ? 'green' : 'orange')}>
              {current.status}
            </span>
            {current.current === current.id && <span className="badge blue">Current comparison</span>}
            <strong>
              {current.received.length} / {current.expected} pages
            </strong>
            <span>
              {current.rows} incidents expected · {current.actor} · As of{' '}
              {stamp(Date.parse(current.asOf))}
            </span>
          </div>
          {current.status === 'Collecting' && (
            <p>Stage the same package again to resume at the first missing page.</p>
          )}
          {current.status === 'Blocked' && (
            <>
              <p>Supply a corrected package. The first 100 issues are shown below.</p>
              {current.issues?.map((i, n) => (
                <div className="danger" key={n}>
                  {i}
                </div>
              ))}
            </>
          )}
          {current.status === 'Verified' && (
            <>
              <div className="chipRow">
                <button
                  className="btn"
                  disabled={busy || !!progress}
                  onClick={() =>
                    save(
                      'staging',
                      {
                        id: current.id,
                        version: current.version,
                        action: current.current === current.id ? 'restore' : 'select',
                      },
                      'Comparison updated',
                    )
                  }
                >
                  {current.current === current.id
                    ? current.previous
                      ? 'Restore previous comparison'
                      : 'Clear comparison'
                    : 'Use for comparison'}
                </button>
                <span className="muted">Only the comparison changes. All snapshots are retained.</span>
              </div>
              <History key={current.id} id={current.id} />
            </>
          )}
        </section>
      )}
      {current?.status === 'Verified' && <HandoffDesk key={current.id} run={current.id} />}
    </div>
  )
}
function History({ id }: { id: string }) {
  const data = useData<StageDetail>('staging/' + id)
  const [selected, pick] = useState('')
  if (!data) return <p>Loading history…</p>
  const { bundle, keys, switches } = data
  const rows = bundle.pages.flatMap((p) => p.result)
  const { record: r, clock } = rows.find((row) => row.record.sys_id === selected) ?? rows[0]
  const h = bundle.pages.flatMap((p) => p.history).find((h) => h.incident === r.sys_id)!
  const { manifest: m } = bundle
  const name = (actor: string) => m.people.find((p) => p.source === actor)?.account
  return (
    <>
      <div className="appLine">
        <Select
          label="Inspect incident"
          value={r.sys_id}
          options={rows.map(({ record: r }) => [r.sys_id, r.number + ' · ' + r.short_description])}
          onChange={pick}
        />
        <button
          className="btn"
          onClick={() => download('history-' + id.slice(0, 8) + '.json', JSON.stringify(bundle))}
        >
          <Download />
          Export history
        </button>
      </div>
      <div>
        <h3>{r.short_description}</h3>
        <p>
          {m.choices.state[r.state]} · {clock!.remainingMinutes} business minutes left ·{' '}
          {m.calendar.zone}
        </p>
        <p className="muted">
          {r.sys_id} · Revision {r.sys_mod_count} · {keys[r.sys_id]}
        </p>
        {r.parent_incident && (
          <button className="link" onClick={() => pick(r.parent_incident)}>
            Parent · {r.parent_incident}
          </button>
        )}
      </div>
      {h.notes.map((n) => (
        <div key={n.id}>
          <div className="chipRow">
            <strong>{name(n.author)}</strong>
            <span className="badge">{n.audience}</span>
            {n.at}
          </div>
          <p>{n.text}</p>
        </div>
      ))}
      {h.files.map((f) => (
        <div key={f.id}>
          <strong>{f.name}</strong> · {f.audience} · {name(f.author)} · {f.at}
          <p className="muted">SHA-256 verified · {f.sha256}</p>
        </div>
      ))}
      {switches.length > 0 && (
        <details>
          <summary>Comparison changes</summary>
          {switches.map((s) => (
            <p key={s.version}>
              {s.version} · {s.actor} · {stamp(s.at)} · {s.target?.slice(0, 8) ?? 'Cleared'}
            </p>
          ))}
        </details>
      )}
    </>
  )
}
