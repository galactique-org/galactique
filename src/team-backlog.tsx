import { useState } from 'react'
import { backlog, template } from '../shared/backlog'
import { fingerprint } from '../shared/staging'
import { useTeam } from './team-context'
import { download, useApp } from './common'
import type { TeamView, Ticket } from '../shared/team'

type Preview = {
  csv: string
  digest: string
  rows: (ReturnType<typeof backlog>[number] & { signature: string })[]
}
function crosswalk(view: TeamView) {
  return view.items.flatMap(({ task }) =>
    task?.backlog ? [{ ...task.backlog, task: task.id, state: task.state }] : [],
  )
}
export function ImportBacklog() {
  const { team, send, fresh } = useTeam()
  const [preview, set] = useState<Preview>()
  const [issue, warn] = useState('')
  const [busy, wait] = useState(false)
  const map = crosswalk(team)
  const checks =
    preview?.rows.map((row) => {
      const existing = map.find((e) => e.key === row.key)
      return {
        row,
        status: existing
          ? existing.signature === row.signature
            ? 'Matched'
            : 'Conflict'
          : team.items.some((i) => i.id === 'ISSUE-' + row.key)
            ? 'Conflict'
            : 'New',
      }
    }) || []
  const additions = checks.filter((c) => c.status === 'New').length
  async function review(file: File) {
    wait(true)
    set(undefined)
    warn('')
    try {
      if (file.size > 32000) throw Error('Choose a smaller UTF-8 CSV.')
      const csv = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()).trim()
      const rows = backlog(csv)
      set({
        csv,
        digest: await fingerprint(rows),
        rows: await Promise.all(
          rows.map(async (row, i) => ({ ...row, signature: await fingerprint([i, row]) })),
        ),
      })
    } catch (err) {
      warn((err as Error).message)
    } finally {
      wait(false)
    }
  }
  async function receipt() {
    try {
      const current = await fresh()
      if (current.role !== 'Owner' || !current.canPlan) throw Error('Access changed.')
      download(
        current.code + '-backlog.json',
        JSON.stringify(
          { channel: current.code, version: current.version, issues: crosswalk(current) },
          null,
          2,
        ),
      )
    } catch (e) {
      warn((e as Error).message)
    }
  }
  return (
    <details className="tsFold">
      <summary>Import backlog{map.length ? ' · ' + map.length + ' linked' : ''}</summary>
      <div className="stack">
        <p>
          Bring in up to 25 open tasks in CSV order. Only the summary appears in the wider task list.
          Page text and dependency links stay in this channel. New tasks run the usual workflow rules.
        </p>
        <div className="row wrap">
          <button className="btn thin" onClick={() => download('backlog.csv', template, 'text/csv')}>
            Download sample CSV
          </button>
          {!!map.length && (
            <button className="btn thin" onClick={receipt}>
              Download issue map
            </button>
          )}
        </div>
        <label>
          Review backlog CSV
          <input
            type="file"
            accept=".csv"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void review(file)
            }}
          />
        </label>
        <small>
          Use the sample columns. Separate prerequisite keys with spaces. Include all prerequisites in
          the same file. No assignments, prior approvals or permissions are copied.
        </small>
        {issue && (
          <p className="tsWarn" role="alert">
            {issue}
          </p>
        )}
        {preview && (
          <>
            <h3>
              {additions} new · {checks.filter((c) => c.status === 'Matched').length} matched ·{' '}
              {checks.filter((c) => c.status === 'Conflict').length} conflicts
            </h3>
            {checks.map(({ row, status }, i) => (
              <article className="tsPost" key={row.key}>
                <div className="tsLine">
                  <strong>
                    {i + 1}. {row.key} · {row.summary}
                  </strong>
                  <small>{status}</small>
                </div>
                {!!row.requires.length && <p>Requires {row.requires.join(', ')}</p>}
                {row.title && (
                  <>
                    <b>{row.title}</b>
                    <p>{row.body}</p>
                  </>
                )}
              </article>
            ))}
            <small>Reviewed SHA-256 · {preview.digest}</small>
            {checks.some((c) => c.status === 'Conflict') ? (
              <p className="tsWarn">
                A key has different source data or position. Compare the original file before continuing.
              </p>
            ) : null}
            <div className="row wrap">
              <button
                className="btn primary"
                disabled={busy || !additions || checks.some((c) => c.status === 'Conflict')}
                onClick={async () => {
                  wait(true)
                  try {
                    if (await send('backlog', { csv: preview.csv, digest: preview.digest }))
                      set(undefined)
                  } finally {
                    wait(false)
                  }
                }}
              >
                Import reviewed tasks
              </button>
              <button className="link" disabled={busy} onClick={() => set(undefined)}>
                Discard preview
              </button>
            </div>
          </>
        )}
      </div>
    </details>
  )
}

export function TicketLinks({ source }: { source: NonNullable<Ticket['backlog']> }) {
  const { openPage } = useTeam()
  const { show } = useApp()
  return (
    <>
      <small>
        #{source.position} · {source.key}
      </small>
      {source.page && (
        <button className="link" onClick={() => openPage(source.page!)}>
          Open linked page
        </button>
      )}
      {source.prerequisites.map((p) => (
        <button className="link" key={p.key} onClick={() => show(p.task)}>
          {p.done ? 'Completed' : 'Waiting for'} · {p.key}
        </button>
      ))}
      {!!source.unavailable && <small>Prerequisite unavailable</small>}
    </>
  )
}
