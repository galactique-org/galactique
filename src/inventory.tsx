import { useState } from 'react'
import { useApp, api } from './common'
type Preview = {
  hash: string
  missing: string[]
  rows: {
    id?: string
    serial: string
    ignored: string[]
    diff: { name: string; before: string; value: string }[]
  }[]
}
export function Inventory() {
  const { save, notify, busy } = useApp()
  const [value, set] = useState(''),
    [result, review] = useState<Preview>(),
    [loading, wait] = useState(false)
  function edit(v: string) {
    set(v)
    review(undefined)
  }
  return (
    <details className="stack">
      <summary>Compare inventory snapshot</summary>
      <p>
        Paste a complete JSON snapshot of 1–100 devices for one feed. Use the same feed name and source
        each time. Missing devices are identified against the previous submission and never retired
        automatically.
      </p>
      <label>
        Inventory JSON
        <textarea
          className="code"
          rows={7}
          value={value}
          disabled={loading || busy}
          onChange={(e) => edit(e.target.value)}
          placeholder={
            '{"feed":"west","source":"Inventory","items":[{"serial":"GW-1","title":"West gateway","fields":{"Location":"Seattle"}}]}'
          }
        />
      </label>
      <button
        className="btn"
        disabled={busy || loading || !value.trim()}
        onClick={async () => {
          wait(true)
          review(undefined)
          try {
            const { feed, source, items } = JSON.parse(value)
            review(await api('inventory', { feed, source, items }))
          } catch (e) {
            notify(e instanceof Error ? e.message : 'Could not compare the snapshot', true)
          } finally {
            wait(false)
          }
        }}
      >
        Preview snapshot
      </button>
      {result && (
        <div className="stack" style={{ overflowWrap: 'anywhere' }}>
          <p>
            {result.rows.length} reported · {result.missing.length} missing from the previous snapshot
          </p>
          {result.missing.map((s) => (
            <p key={s}>Missing · {s}</p>
          ))}
          {result.rows.map((r) => (
            <section key={r.serial}>
              <b>
                {r.serial} · {r.id || 'New device'}
              </b>
              {r.diff.map((d) => (
                <p key={d.name}>
                  {d.name} · {d.before || 'Empty'} → {d.value}
                </p>
              ))}
              {!r.diff.length && <p>Values unchanged</p>}
              {!!r.ignored.length && <p>Higher priority source kept · {r.ignored.join(', ')}</p>}
            </section>
          ))}
          <small>
            Applying updates source history and refreshes the seven-day precedence window for accepted
            values.
          </small>
          <button
            className="btn primary"
            disabled={busy || loading}
            onClick={async () => {
              const { feed, source, items } = JSON.parse(value)
              const applied = await save(
                'inventory',
                { feed, source, items, confirm: result.hash },
                'Inventory snapshot applied',
              )
              review(undefined)
              if (applied) set('')
            }}
          >
            Apply reviewed snapshot
          </button>
        </div>
      )}
    </details>
  )
}
