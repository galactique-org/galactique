import { readWorkbook } from './team-import'
import { workbook } from './team-office'
import { parseSheet } from '../shared/company-import'
import { useState } from 'react'
import { ArrowRight, Download, Plus, Sparkles, CalendarDays, FileText, Presentation } from 'lucide-react'
import { api, download, useApp, stamp } from './common'
import { useResource } from './data'
import { localCode, tomorrow, useTeam } from './team-context'
import type { TeamView, Ticket } from '../shared/team'
import { monthlyTasks, teamSummary } from '../shared/team'
import type { Thread } from '../shared/agent'
import { budget, budgetCSV } from '../shared/team-sheet'
import type { SheetRow, Budget } from '../shared/team-sheet'
import { fingerprint } from '../shared/staging'
import { ImportBacklog, TicketLinks } from './team-backlog'
import { teamDeck } from './team-deck'

const dollars = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
export function Board() {
  const { team, send, kind } = useTeam()
  const { show } = useApp()
  const [planning, toggle] = useState(false)
  const [scope, focus] = useState(false)
  const [decision, choose] = useState('')
  const { active, canEdit } = team
  const { work } = teamSummary(team)
  const selected = work.find((t) => t.id === decision)
  const cards = scope && active ? work.filter((t) => active.tasks.includes(t.id)) : work
  return (
    <section className="stack">
      <div className="tsLine">
        <div>
          <h2>{active?.name || 'All follow-ups'}</h2>
          {active && (
            <small>
              {active.start} – {active.end} · {active.tasks.length} committed
            </small>
          )}
        </div>
        <div className="row wrap">
          {active && (
            <button className="btn thin tint" aria-pressed={scope} onClick={() => focus(!scope)}>
              {scope ? 'Show all' : 'Sprint only'}
            </button>
          )}
          {canEdit &&
            (!active ? (
              <button className="btn primary" onClick={() => toggle(!planning)}>
                <CalendarDays />
                Start sprint
              </button>
            ) : (
              <button
                className="btn"
                onClick={async () => {
                  if (await send(active.tasks.length ? 'closeSprint' : 'cancelSprint')) focus(false)
                }}
              >
                {active.tasks.length ? 'Close sprint' : 'Cancel empty sprint'}
              </button>
            ))}
        </div>
      </div>
      {team.role === 'Owner' && kind === 'channels' && <ImportBacklog />}
      {planning && !active && (
        <form
          className="tsInline"
          onSubmit={async (e) => {
            e.preventDefault()
            if (
              await send(
                'sprint',
                Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>,
              )
            )
              toggle(false)
          }}
        >
          <label>
            Sprint name
            <input name="name" required maxLength={180} />
          </label>
          <label>
            Start
            <input type="date" name="start" defaultValue={team.today} required />
          </label>
          <label>
            End
            <input type="date" name="end" defaultValue={tomorrow(team.today, 13)} required />
          </label>
          <button className="btn primary">Begin sprint</button>
        </form>
      )}
      {!work.length && (
        <p className="tsEmpty">Choose Create task on a message, meeting or page to start your board.</p>
      )}
      {selected && canEdit && <Decision key={selected.id} task={selected} cancel={() => choose('')} />}
      <div className="tsLanes">
        {['New', 'In progress', 'Completed'].map((state, n) => {
          const lane = cards.filter((t) => t.state === state)
          return (
            <section className="tsLane" key={state}>
              <h3>
                <i />
                {state} <span>{lane.length}</span>
              </h3>
              {lane.map((t) => {
                const committed = active?.tasks.includes(t.id)
                return (
                  <article className="tsTicket" key={t.id}>
                    <button className="tsOpen" onClick={() => show(t.id)}>
                      <small>{t.id}</small>
                      <strong>{t.title}</strong>
                    </button>
                    <small>{t.owner || 'Unassigned'}</small>
                    {t.backlog && <TicketLinks source={t.backlog} />}
                    {active && canEdit && (committed || !t.ended) && (
                      <button
                        className="link"
                        onClick={() => send('plan', { task: t.id, scope: committed ? 'Remove' : 'Add' })}
                      >
                        {committed ? 'Remove from sprint' : 'Add to sprint'}
                      </button>
                    )}
                    {canEdit && !t.ended && (
                      <button
                        className="btn thin"
                        disabled={
                          !!t.backlog?.unavailable || t.backlog?.prerequisites.some((p) => !p.done)
                        }
                        onClick={() =>
                          send('advance', {
                            task: t.id,
                            to: n === 0 ? 'In progress' : 'Completed',
                            version: String(t.version),
                          })
                        }
                      >
                        {n === 0 ? 'Start work' : 'Complete task'}
                        <ArrowRight />
                      </button>
                    )}
                    {canEdit && t.ended > 0 && (
                      <button className="link" onClick={() => choose(t.id)}>
                        <FileText size={14} />
                        Write decision
                      </button>
                    )}
                    {team.items
                      .filter((d) => d.decisionFor === t.id)
                      .map((d) => (
                        <DecisionLink key={d.id} id={d.id} name={d.title} />
                      ))}
                  </article>
                )
              })}
            </section>
          )
        })}
      </div>
      {cards
        .filter((t) => !['New', 'In progress', 'Completed'].includes(t.state))
        .map((t) => (
          <button className="link" key={t.id} onClick={() => show(t.id)}>
            {t.id} · {t.state} · {t.title}
          </button>
        ))}
      {team.reviews
        ?.slice()
        .reverse()
        .map((r, i) => (
          <details className="tsFold" key={i}>
            <summary>
              {r.name} · {r.done.length} of {r.tasks.length} complete · {r.carried.length} carried
              forward
            </summary>
            <div className="row wrap">
              {r.tasks.map((id) => (
                <button className="link" key={id} onClick={() => show(id)}>
                  {id} ·{' '}
                  {r.done.includes(id) ? 'Completed' : r.carried.includes(id) ? 'Carried' : 'Closed'}
                </button>
              ))}
            </div>
          </details>
        ))}
    </section>
  )
}
function DecisionLink({ id, name }: { id: string; name: string }) {
  const { openPage } = useTeam()
  return (
    <button className="link" onClick={() => openPage(id)}>
      <FileText size={14} />
      {name}
    </button>
  )
}
function Decision({ task, cancel }: { task: Ticket; cancel: () => void }) {
  const { fresh, send, openPage } = useTeam()
  const { notify } = useApp()
  const meta = useResource<{ connected: boolean }>('agent')
  const [text, set] = useState('')
  const [waiting, wait] = useState(false)
  const [id] = useState(() => localCode('P'))
  async function draft(ai: boolean) {
    wait(true)
    try {
      const current = (await fresh()).items.find((i) => i.task?.id === task.id)?.task
      if (!current || current.version !== task.version) throw Error('Task changed. Review it again.')
      if (ai) {
        const result = (await api('agent', {
          context: task.id,
          prompt:
            'Draft a short factual team update for this task. Use only the task title and status. Do not include names, identifiers or private notes. Suggest no actions.',
        })) as Thread
        set(result.messages.at(-1)?.answer || '')
      } else
        set(
          current.title +
            ' — ' +
            current.state.toLowerCase() +
            ' on ' +
            new Date(current.ended).toISOString().slice(0, 10) +
            '.',
        )
    } catch (e) {
      notify((e as Error).message, true)
    } finally {
      wait(false)
    }
  }
  return (
    <form
      className="tsPost"
      onSubmit={async (e) => {
        e.preventDefault()
        const title = String(new FormData(e.currentTarget).get('title'))
        if (await send('decision', { id, task: task.id, title, text })) {
          cancel()
          openPage(id)
        }
      }}
    >
      <h2>Record a decision</h2>
      <p>
        Team members can read this page even if they cannot open the task. Review the draft before
        publishing.
      </p>
      <label>
        Page title
        <input name="title" maxLength={180} required />
      </label>
      <label>
        Decision
        <textarea
          rows={5}
          value={text}
          required
          maxLength={8000}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="row wrap">
        <button className="btn primary" disabled={waiting}>
          Publish decision
        </button>
        <button type="button" className="btn" disabled={waiting || !!text} onClick={() => draft(false)}>
          Draft from task
        </button>
        {meta?.data?.connected && (
          <button type="button" className="btn" disabled={waiting || !!text} onClick={() => draft(true)}>
            <Sparkles />
            Draft with AI · 1 turn
          </button>
        )}
        <button type="button" className="link" onClick={cancel}>
          Cancel
        </button>
      </div>
      {meta?.data?.connected && (
        <small>
          AI sends task context to the configured provider and saves a private Agent conversation.
        </small>
      )}
    </form>
  )
}
function Bars({ values }: { values: { name: string; amount: number; label: string }[] }) {
  const max = Math.max(...values.map((r) => Math.abs(r.amount)), 1)
  return (
    <div className="tsBars">
      {values.map(({ name, amount, label }, i) => (
        <div key={i}>
          <span>{name}</span>
          <div>
            <i
              style={{
                width: (Math.abs(amount) * 100) / max + '%',
                background: amount < 0 ? '#d54d57' : undefined,
              }}
            />
          </div>
          <b>{label}</b>
        </div>
      ))}
    </div>
  )
}
function CostChart({ sheet }: { sheet: Budget }) {
  return (
    <Bars
      values={sheet.rows.map(([name], i) => ({
        name,
        amount: sheet.cents[i][2],
        label: dollars(sheet.cents[i][2]),
      }))}
    />
  )
}
const blank = (i: number): SheetRow => ['Item ' + i, '1', '0', '=A' + i + '*B' + i]
export function SheetView() {
  const { team, send, fresh } = useTeam()
  const { notify } = useApp()
  const [draft, set] = useState<{ rows: SheetRow[]; base: number; note?: string }>()
  const [loading, load] = useState(false)
  const version = team.sheetVersion || 0
  const rows = draft?.rows || team.budget?.rows || [blank(1)]
  const stale = draft && draft.base !== version
  function update(rows: SheetRow[]) {
    set({ rows, base: draft?.base ?? version })
  }
  let sheet: Budget | undefined,
    issue = ''
  try {
    sheet = budget(rows)
    if (JSON.stringify(rows).length > 8000)
      throw Error('Reduce this budget to 8,000 characters before saving.')
  } catch (e) {
    issue = (e as Error).message
  }
  async function exportSheet(format: 'xlsx' | 'csv' | 'json') {
    try {
      const view = await fresh()
      if (!view.budget || view.sheetVersion !== version)
        throw Error('Refresh the budget before exporting.')
      if (format === 'xlsx') {
        const data = await workbook(view.budget)
        download(
          view.code + '.xlsx',
          new Uint8Array(data),
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        return
      }
      const csv = format === 'csv'
      download(
        view.code + (csv ? '.csv' : '.json'),
        csv ? budgetCSV(view.budget) : JSON.stringify(view.budget.rows, null, 2),
        csv ? 'text/csv' : 'application/json',
      )
    } catch (e) {
      notify((e as Error).message, true)
    }
  }
  if (!team.budget && !team.canEdit) return <p>No budget has been shared yet.</p>
  return (
    <section className="stack">
      <div className="tsLine">
        <div>
          <h2>Budget · USD</h2>
          <small>
            Revision {version}
            {draft ? ' · Unsaved edits' : ''}
          </small>
        </div>
        <strong className="tsAmount">{sheet ? dollars(sheet.total) : 'Check inputs'}</strong>
      </div>
      <p>
        Each row contributes its amount in C to the total. Use cell references, +, −, *, /, parentheses,
        SUM(A1:A3) or AVERAGE(B1:B3). Each cell rounds to two decimals.
      </p>
      {draft?.note && (
        <p role="status" className="tsWarn">
          {draft.note}
        </p>
      )}
      {stale && (
        <div className="tsWarn">
          Another editor saved revision {version}. Download your draft or discard it to load the current
          sheet.
        </div>
      )}
      <div className="tsGridWrap">
        <table className="tsGrid">
          <thead>
            <tr>
              <th>#</th>
              <th>Item</th>
              <th>A · Units</th>
              <th>B · Rate</th>
              <th>C · Amount</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <th>{i + 1}</th>
                {row.map((cell, j) => (
                  <td key={j}>
                    <input
                      aria-label={['Item ', 'A', 'B', 'C'][j] + (i + 1)}
                      maxLength={100}
                      readOnly={!team.canEdit || loading}
                      value={cell}
                      onChange={(e) => {
                        const next = structuredClone(rows)
                        next[i][j] = e.target.value
                        update(next)
                      }}
                    />
                  </td>
                ))}
                <td>{sheet ? dollars(sheet.cents[i][2]) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {issue && (
        <p className="tsWarn" role="alert">
          {issue}
        </p>
      )}
      {team.canEdit && (
        <div className="row wrap">
          <button
            className="btn primary"
            disabled={loading || !!issue || !!stale || !sheet || (!draft && !!team.budget)}
            onClick={async () => {
              if (await send('sheet', { rows: JSON.stringify(rows), base: String(version) }))
                set(undefined)
            }}
          >
            Save budget
          </button>
          <button
            className="btn"
            disabled={loading || rows.length >= 40}
            onClick={() => update([...rows, blank(rows.length + 1)])}
          >
            <Plus />
            Add row
          </button>
          <button
            className="link"
            disabled={loading || rows.length === 1}
            onClick={() => update(rows.slice(0, -1))}
          >
            Remove last row
          </button>
          {draft && (
            <>
              <button className="link" onClick={() => set(undefined)}>
                Discard edits
              </button>
              <button className="link" onClick={() => download('draft.json', JSON.stringify(rows))}>
                Download draft
              </button>
            </>
          )}
        </div>
      )}
      {sheet && <CostChart sheet={sheet} />}
      <hr />
      <div className="row wrap">
        {team.canEdit && (
          <label>
            Load Excel workbook
            <input
              type="file"
              accept=".xlsx"
              disabled={!!draft || loading}
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                load(true)
                try {
                  const { rows, differences } = await readWorkbook(f)
                  set({
                    rows,
                    base: version,
                    note:
                      'Excel draft · Review values and formulas before saving. ' +
                      (differences
                        ? differences + ' recalculated cells differ from their saved values.'
                        : ''),
                  })
                } catch (e) {
                  notify((e as Error).message, true)
                } finally {
                  load(false)
                }
              }}
            />
          </label>
        )}
        {team.canEdit && (
          <label>
            Load JSON or CSV
            <input
              type="file"
              accept=".json,.csv"
              disabled={!!draft || loading}
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                load(true)
                try {
                  if (f.size > 40000) throw Error('Choose a budget file under 40 KB.')
                  const text = await f.text()
                  if (f.name.toLowerCase().endsWith('.csv')) {
                    const { headers, rows } = parseSheet(text)
                    if (headers.join(',') !== 'Item,Units,Rate,Amount')
                      throw Error('Use Item,Units,Rate,Amount as the CSV header.')
                    update(budget(rows).rows)
                    notify('Loaded CSV as a draft. Values replace original formulas.')
                  } else update(budget(JSON.parse(text)).rows)
                } catch (e) {
                  notify((e as Error).message, true)
                } finally {
                  load(false)
                }
              }}
            />
          </label>
        )}
        {team.budget && (
          <>
            <button className="btn" disabled={!!draft} onClick={() => exportSheet('xlsx')}>
              Excel workbook
            </button>
            <button className="btn" disabled={!!draft} onClick={() => exportSheet('json')}>
              <Download />
              Budget JSON
            </button>
            <button className="btn" disabled={!!draft} onClick={() => exportSheet('csv')}>
              CSV values
            </button>
          </>
        )}
      </div>
      <small>
        JSON keeps formulas and labels. CSV carries values only and protects formula-like labels. For
        Excel, use a single USD worksheet with numbers or formulas in A–C, labels in D and no header.
        Styles, dates and currencies are read as raw values. The total is recalculated.
      </small>
    </section>
  )
}
function Metrics({ team }: { team: TeamView }) {
  const { work, done, unassigned } = teamSummary(team)
  return (
    <>
      <div className="tsMetrics">
        {[
          ['Total tasks', work.length],
          ['Completed', done.length],
          ['Unassigned', unassigned.length],
        ].map(([label, n]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <Bars
        values={['New', 'In progress', 'Completed'].map((name) => {
          const amount = work.filter((t) => t.state === name).length
          return { name, label: String(amount), amount }
        })}
      />
    </>
  )
}
function Comparison({
  report,
  team,
}: {
  report: NonNullable<TeamView['reports']>[number]
  team: TeamView
}) {
  const { show } = useApp()
  const now = monthlyTasks(team.items, report.month)
  const added = now.filter((id) => !report.tasks.includes(id))
  const removed = report.tasks.filter((id) => !now.includes(id))
  return (
    <div className="stack">
      <b>
        {added.length || removed.length ? 'Changes since review' : 'Matches the current completion list'}
      </b>
      {[...added, ...removed].map((id) => (
        <button key={id} className="link" onClick={() => show(id)}>
          {id} · {added.includes(id) ? 'Added' : 'No longer counted'}
        </button>
      ))}
    </div>
  )
}
export function Reports() {
  const { team, send, fresh } = useTeam()
  const { show, notify } = useApp()
  const [month, pick] = useState(team.today.slice(0, 7))
  const ids = monthlyTasks(team.items, month)
  const { work } = teamSummary(team)
  const owner = team.role === 'Owner'
  const [waiting, wait] = useState(false)
  async function deck() {
    wait(true)
    try {
      const current = await fresh()
      if (!current.canPlan) throw Error('Access changed')
      const blob = (await teamDeck(current).write({ outputType: 'blob' })) as Blob
      if (JSON.stringify(current) !== JSON.stringify(await fresh()))
        throw Error('Report changed. Try again.')
      download(current.code + '-' + current.today + '.pptx', blob, blob.type)
    } catch (e) {
      notify((e as Error).message, true)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="stack">
      <div className="tsLine">
        <div>
          <h2>Team review</h2>
          <small>Live tasks · {team.today} UTC</small>
        </div>
        <button className="btn primary" disabled={waiting} onClick={deck}>
          <Presentation />
          Export PowerPoint
        </button>
      </div>
      <Metrics team={team} />
      <div className="tsPost">
        <div className="tsLine">
          <div>
            <h2>{team.metric}</h2>
            <small>Owned by {team.owner} · completed tasks by UTC month</small>
          </div>
          <input
            aria-label="Report month"
            type="month"
            max={team.today.slice(0, 7)}
            value={month}
            onChange={(e) => pick(e.target.value)}
          />
        </div>
        <strong className="tsAmount">{ids.length} completed</strong>
        {work
          .filter((t) => ids.includes(t.id))
          .map((t) => (
            <button className="link" key={t.id} onClick={() => show(t.id)}>
              {t.id} · {t.title}
              <ArrowRight size={14} />
            </button>
          ))}
        {owner && (
          <div className="row wrap">
            <button
              className="btn"
              disabled={!month || month > team.today.slice(0, 7)}
              onClick={async () => {
                await send('attest', { month, digest: await fingerprint([month, team.metric, ids]) })
              }}
            >
              Sign off result
            </button>
            <small>Records your account, the task IDs and a checksum.</small>
          </div>
        )}
        {owner && (
          <details>
            <summary>Metric settings</summary>
            <form
              className="tsInline"
              onSubmit={async (e) => {
                e.preventDefault()
                await send(
                  'metric',
                  Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>,
                )
              }}
            >
              <label>
                Metric name
                <input name="name" defaultValue={team.metric} required maxLength={180} />
              </label>
              <label>
                Monthly snapshots
                <select name="schedule" defaultValue={team.schedule ? 'On' : 'Off'}>
                  <option>Off</option>
                  <option>On</option>
                </select>
              </label>
              <button className="btn">Save settings</button>
            </form>
            <small>
              Only the managed server runs monthly snapshots. It rechecks the owner’s access and saves
              one outstanding month per hourly run, oldest first. No email is sent.
            </small>
          </details>
        )}
      </div>
      {team.reports
        ?.slice()
        .reverse()
        .map((r) => (
          <details className="tsFold" key={r.hash}>
            <summary>
              {r.month} · {r.metric} · {r.tasks.length} ·{' '}
              {r.by === '@worker' ? 'Scheduled' : 'Reviewed by ' + r.by}
            </summary>
            <Comparison report={r} team={team} />
            <small>
              {stamp(r.at)} · SHA-256 {r.hash}
            </small>
            <div className="row wrap">
              {r.tasks.map((id) => (
                <button className="link" key={id} onClick={() => show(id)}>
                  {id}
                </button>
              ))}
            </div>
            <button
              className="link"
              onClick={async () => {
                try {
                  const report = (await fresh()).reports?.find((a) => a.hash === r.hash)
                  if (!report) throw Error('This snapshot is unavailable.')
                  const { hash, ...body } = report
                  if (hash !== (await fingerprint(body))) throw Error('Checksum mismatch')
                  download('monthly-' + r.month + '.json', JSON.stringify(report, null, 2))
                } catch (e) {
                  notify((e as Error).message, true)
                }
              }}
            >
              Verify and download
            </button>
          </details>
        ))}
      {team.budget && (
        <>
          <h2>Budget · {dollars(team.budget.total)}</h2>
          <CostChart sheet={team.budget} />
        </>
      )}
    </div>
  )
}
