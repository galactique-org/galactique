import { useRows, exportRecords } from './data'
import { useState, useEffect } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowRight,
  SlidersHorizontal,
  Download,
  List,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  CalendarDays,
  Kanban,
  X,
} from 'lucide-react'
import type { Item, Schema } from '../shared/model'
import { assignable, priorities, groups, mayWork } from '../shared/model'
import { hasDuty } from '../shared/participation'
import {
  useApp,
  Select,
  State,
  Priority,
  SLA,
  Avatar,
  elapsed,
  stamp,
  Empty,
  Filter,
  download,
  Related,
  fmt,
} from './common'
type Props = {
  scope?: Record<string, string>
  schema?: Schema
  compact?: boolean
  path: string
  params?: URLSearchParams
}
export function Queue({ scope, schema, compact = false, path, params = new URLSearchParams() }: Props) {
  const { directory: people, user, show, byKey, settings, save, busy, notify } = useApp()
  const { sort: savedSort, asc, layout, ...initial } = Object.fromEntries(params)
  const [query, setQuery] = useState(initial)
  const [sort, order] = useState(savedSort || 'updated'),
    [desc, flip] = useState(asc !== '1')
  const [page, setPage] = useState(0),
    size = compact ? 7 : 15
  const [extra, expand] = useState(Object.keys(initial).length > 0),
    [selection, setSelection] = useState(new Map<string, number>())
  const [mode, view] = useState(!compact && ['Board', 'Schedule'].includes(layout) ? layout : 'List'),
    [batch, assign] = useState('')
  const [column, choose] = useState(params.get('field') || '')
  const [saveView, editing] = useState(false),
    [viewName, name] = useState('')
  function select(records: Item[]) {
    setSelection(new Map(records.map((r) => [r.id, r.version])))
    assign('')
  }
  const set = (k: string, v: string) => {
    setQuery((q) => ({ ...q, [k]: v }))
    setPage(0)
    select([])
  }
  const q = (k: string) => query[k] || ''
  const criteria: Record<string, string> = Object.fromEntries(
    Object.entries({
      ...query,
      ...(scope ??
        (schema ? { table: schema.key } : path === 'work' ? { kind: 'work' } : { queue: path })),
      ...(compact ? { status: 'open' } : {}),
    }).filter(([, v]) => v),
  )
  const [week, shift] = useState(0)
  const date = (days: number) => {
    const d = new Date()
    d.setDate(d.getDate() + days)
    d.setHours(0, 0, 0, 0)
    return d
  }
  const local = (d: Date) =>
    [
      String(d.getFullYear()),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-')
  if (mode === 'Schedule')
    Object.assign(criteria, {
      from: local(date(week)),
      until: local(date(week + 7)),
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
  const amount = mode === 'List' ? size : 120
  const rs = useRows(
    { ...criteria, sort, asc: desc ? '0' : '1', offset: String(page * amount), limit: String(amount) },
    q('q') ? 125 : 0,
  )
  const rows = rs?.rows || [],
    total = rs?.total || 0,
    pages = Math.max(1, Math.ceil(total / amount)),
    current = Math.min(page, pages - 1)
  useEffect(() => {
    if (rs && current !== page) setPage(current)
  }, [rs, page, current])
  const visible = rows
  const types = Object.values(byKey).filter(
    (s) => !scope?.models || scope.models.split(',').includes(s.key),
  )
  const source = types.filter((s) =>
    schema ? s.key === schema.key : !q('table') || s.key === q('table'),
  )
  function changePage(n: number) {
    select([])
    setPage(n)
  }
  const available = visible.filter(
    (r) =>
      mayWork(byKey[r.table], user) &&
      !r.ended &&
      !(
        r.table === 'visit' &&
        hasDuty(user, 'dispatcher') &&
        user.role !== 'admin' &&
        !['Pending', 'Assigned'].includes(r.state)
      ),
  )
  // A refresh can replace a row or move it off this page. Never apply a partial
  // selection or silently use a newer version than the one the operator saw.
  const selected = available.filter((r) => selection.get(r.id) === r.version)
  const stale = selected.length !== selection.size
  const all = !stale && available.length > 0 && available.length === selected.length
  const eligible: [string, string][] =
    selected.length && !stale
      ? people
          .filter(
            (p) =>
              selected.every((r) => assignable(byKey[r.table], p)) &&
              selected.some((r) => r.owner !== p.name),
          )
          .map((p) => [p.name, p.name])
      : []
  if (
    !stale &&
    selected.some((r) => r.owner) &&
    selected.every((r) => !['visit', 'work_order'].includes(r.table))
  )
    eligible.unshift(['-', 'Unassign'])
  const target = eligible.some(([name]) => name === batch) ? batch : ''
  const filters = Object.values(query).filter(Boolean).length
  const route =
    '#' +
    path +
    '?' +
    new URLSearchParams(
      Object.fromEntries(
        Object.entries({
          ...query,
          ...(compact ? { status: 'open' } : {}),
          layout: mode === 'List' ? '' : mode,
          sort: sort === 'updated' ? '' : sort,
          asc: desc ? '' : '1',
        }).filter(([, v]) => v),
      ),
    ).toString()
  const columns = [
    ['id', 'Number'],
    ['title', 'Short description'],
    ['state', 'State'],
    ['priority', 'Priority'],
    ['owner', 'Assigned to'],
    ...(compact ? [] : [[column || 'due', column || 'SLA']]),
    ['updated', 'Updated'],
  ]
  const tab =
    q('owner') === user.name ? 'Assigned to me' : q('owner') === '-' ? 'Unassigned' : 'All work'
  const reset = () => {
    setQuery({})
    choose('')
    order('updated')
    flip(true)
    select([])
    setPage(0)
  }
  const setSort = (k: string) => {
    order(k)
    flip(sort === k ? !desc : false)
    changePage(0)
  }
  const filtered = extra
  return (
    <section className="card queue">
      <div className="queuehead">
        {compact ? (
          <>
            <h2>Work queue</h2>
            <div className="tabs">
              {['All work', 'Assigned to me', 'Unassigned'].map((t, i) => (
                <button
                  key={t}
                  className={tab === t ? 'on' : ''}
                  onClick={() => set('owner', ['', user.name, '-'][i])}
                >
                  {t}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <Filter value={q('q')} change={(v) => set('q', v)} />
            <span className="muted small">{total} records</span>
          </>
        )}
        <div className="row right">
          <button className={'btn thin ' + (extra ? 'tint' : '')} onClick={() => expand(!extra)}>
            <SlidersHorizontal />
            Filter{filters ? ' (' + filters + ')' : ''}
          </button>
          {compact ? (
            <a className="link" href={route}>
              View all
              <ArrowRight size={15} />
            </a>
          ) : (
            <>
              <button className="icon" title="Save view" onClick={() => editing(!saveView)}>
                <Bookmark />
              </button>
              <button
                className="icon"
                title="Export JSON"
                onClick={async () => {
                  try {
                    download(
                      path.replace('/', '-') + '.json',
                      JSON.stringify(await exportRecords(criteria), null, 2),
                    )
                  } catch (e: any) {
                    notify(e.message, true)
                  }
                }}
              >
                <Download />
              </button>
              <div className="switch">
                {[List, Kanban, CalendarDays].map((Icon, i) => {
                  const text = ['List', 'Board', 'Schedule'][i]
                  return (
                    <button
                      title={text}
                      key={i}
                      className={mode === text ? 'on' : ''}
                      onClick={() => {
                        view(text)
                        changePage(0)
                      }}
                    >
                      <Icon size={16} />
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>
      {saveView && (
        <form
          className="toolbar pad"
          onSubmit={async (e) => {
            e.preventDefault()
            const label = viewName.trim()
            if (label) {
              const views = [...settings.views.filter((v) => v.name !== label), { name: label, route }]
              if (await save('preferences', { ...settings, views }, 'View saved')) editing(false)
            }
          }}
        >
          <input
            value={viewName}
            maxLength={180}
            placeholder="View name"
            required
            onChange={(e) => name(e.target.value)}
          />
          <button className="btn primary" disabled={busy || !viewName.trim()}>
            {settings.views.some((v) => v.name === viewName.trim())
              ? 'Replace saved view'
              : 'Save to favorites'}
          </button>
        </form>
      )}
      {filtered && (
        <div className="filters">
          {compact && <Filter value={q('q')} change={(v) => set('q', v)} />}
          {!compact && !scope?.status && (
            <Select
              label="Status"
              value={q('status')}
              placeholder="Any status"
              options={[
                ['open', 'Open'],
                ['closed', 'Completed'],
                ['overdue', 'Open and overdue'],
                ['late', 'SLA breached'],
              ]}
              onChange={(v) => set('status', v)}
            />
          )}
          {!schema && (
            <Select
              label="Record type"
              placeholder="All types"
              value={q('table')}
              options={types.map((s) => [s.key, s.label])}
              onChange={(v) => set('table', v)}
            />
          )}
          {!scope?.priority && (
            <Select
              label="Priority"
              placeholder="All priorities"
              value={q('priority')}
              options={priorities.map((p, i) => [String(i + 1), p])}
              onChange={(v) => set('priority', v)}
            />
          )}
          <Select
            label="State"
            placeholder="All states"
            value={q('state')}
            options={[...new Set([...source.flatMap((s) => s.states), 'Canceled', 'Rejected'])]}
            onChange={(v) => set('state', v)}
          />
          {!scope?.owner && (
            <Select
              label="Owner"
              retainMissing
              placeholder="Any assignee"
              value={q('owner')}
              options={[['-', 'Unassigned'], ...people.map((p) => [p.name, p.name] as [string, string])]}
              onChange={(v) => set('owner', v)}
            />
          )}
          <Select
            label="Group"
            placeholder="All groups"
            value={q('group')}
            options={groups}
            onChange={(v) => set('group', v)}
          />
          {!scope?.requester && user.role !== 'employee' && (
            <Select
              label="Requester"
              retainMissing
              placeholder="Any requester"
              value={q('requester')}
              options={people.map((p) => p.name)}
              onChange={(v) => set('requester', v)}
            />
          )}
          {schema && (
            <>
              <Select
                label="Additional column"
                value={column}
                placeholder="Column • SLA"
                options={schema.fields.map((f) => f.label)}
                onChange={(v) => {
                  choose(v)
                  set('field', v)
                  set('value', '')
                }}
              />
              {(column || q('field')) && (
                <input
                  placeholder={'Filter ' + (column || q('field'))}
                  value={q('value')}
                  onChange={(e) => set('value', e.target.value)}
                />
              )}
            </>
          )}
          {q('requester') && user.role === 'employee' && <span>Requested by {q('requester')}</span>}
          {q('days') && <span>Last {q('days')} days</span>}
          <button className="link" onClick={reset}>
            Clear all
          </button>
        </div>
      )}
      {selection.size > 0 && (
        <div className="toolbar wrap pad tint">
          <b>{selection.size} selected</b>
          {stale ? (
            <span role="status">Records changed. Review the list and select again.</span>
          ) : !eligible.length ? (
            <span role="status">No eligible assignee for this selection.</span>
          ) : (
            <>
              <Select
                label="Assign selected records"
                value={target}
                placeholder="Assign to…"
                options={eligible}
                onChange={assign}
              />
              <button
                disabled={!target || busy}
                className="btn primary thin"
                onClick={async () => {
                  const owner = target === '-' ? '' : target
                  const changes = selected
                    .filter((r) => r.owner !== owner)
                    .map(({ id, version }) => ({ id, version, patch: { owner } }))
                  if (await save('batch', changes, 'Assignments saved')) select([])
                }}
              >
                Apply
              </button>
            </>
          )}
          <button className="icon" title="Clear selection" onClick={() => select([])}>
            <X />
          </button>
        </div>
      )}
      {mode === 'List' ? (
        <>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th className="check">
                    <input
                      type="checkbox"
                      aria-label="Select page"
                      disabled={!available.length}
                      checked={all}
                      onChange={() => select(all ? [] : available)}
                    />
                  </th>
                  {columns.map(([k, label]) => (
                    <th key={k} className={k}>
                      <button onClick={() => setSort(k)}>
                        {label}
                        {sort === k && (desc ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => show(r)}
                    className={selected.includes(r) ? 'checked' : ''}
                  >
                    <td className="check" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={'Select ' + r.id}
                        disabled={!available.includes(r)}
                        checked={selected.includes(r)}
                        onChange={() =>
                          select(
                            selected.includes(r) ? selected.filter((v) => v !== r) : [...selected, r],
                          )
                        }
                      />
                    </td>
                    <td>
                      <button className="number">{r.id}</button>
                    </td>
                    <td>
                      <div className="clip titletext" title={r.title}>
                        {r.title}
                      </div>
                    </td>
                    <td>
                      <State r={r} />
                    </td>
                    <td>
                      <Priority n={r.priority} />
                    </td>
                    <td>
                      {r.owner ? (
                        <div className="row">
                          <Avatar name={r.owner} />
                          {r.owner}
                        </div>
                      ) : (
                        <span className="muted">Unassigned</span>
                      )}
                    </td>
                    {!compact && (
                      <td>
                        {column ? (
                          <div className="clip" style={{ maxWidth: 170 }}>
                            {r.fields[column] || '—'}
                          </div>
                        ) : (
                          <SLA r={r} />
                        )}
                      </td>
                    )}
                    <td className="muted" title={stamp(r.updated)}>
                      {elapsed(r.updated)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!visible.length && <Empty>No matching records</Empty>}
        </>
      ) : mode === 'Board' ? (
        <div className="board">
          {[...new Set([...(schema?.states || []), ...rows.map((r) => r.state)])].map((s) => {
            const group = rows.filter((r) => r.state === s)
            return (
              <div key={s}>
                <h3>
                  {s} · {group.length}
                </h3>
                {group.map((r) => (
                  <button key={r.id} onClick={() => show(r)}>
                    <span className="number">{r.id}</span>
                    <b>{r.title}</b>
                    <div className="between">
                      <Priority n={r.priority} />
                      {r.owner && <Avatar name={r.owner} />}
                    </div>
                  </button>
                ))}
              </div>
            )
          })}
          {!rows.length && <Empty>No work to display</Empty>}
        </div>
      ) : (
        <Schedule
          rows={rows}
          start={date(week).getTime()}
          last={date(week + 6).getTime()}
          shift={(n) => {
            shift(week + n)
            changePage(0)
          }}
        />
      )}
      {!compact && (
        <div className="pager">
          <span>
            {total ? current * amount + 1 : 0}–{current * amount + visible.length} of {total}
          </span>
          <div className="row">
            <button
              className="icon"
              title="Previous"
              disabled={!current}
              onClick={() => changePage(current - 1)}
            >
              <ChevronLeft />
            </button>
            {current + 1} / {pages}
            <button
              className="icon"
              title="Next"
              disabled={current + 1 === pages}
              onClick={() => changePage(current + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
function Schedule({
  rows,
  start,
  last,
  shift,
}: {
  rows: Item[]
  start: number
  last: number
  shift: (days: number) => void
}) {
  const data = rows.map((r) => {
    const value =
      r.fields.Start || r.fields['Due date'] || r.fields.Appointment || r.fields['Delivery date']
    return { r, t: value ? Date.parse(value.length === 10 ? value + 'T00:00' : value) : r.due }
  })
  return (
    <div className="pad stack">
      <div className="between">
        <button className="btn thin" onClick={() => shift(-7)}>
          Previous
        </button>
        <b>
          {fmt(start)} – {fmt(last)}
        </b>
        <button className="btn thin" onClick={() => shift(7)}>
          Next
        </button>
      </div>
      {data.map(({ r, t }) => (
        <div className="row" key={r.id}>
          <small>{stamp(t)}</small>
          <Related r={r} />
        </div>
      ))}
      {!data.length && <Empty>No scheduled work this week</Empty>}
    </div>
  )
}
