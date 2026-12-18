import { Agent } from './agent'
import { Transitions } from './insights'
import { useState } from 'react'
import {
  Layers,
  TriangleAlert,
  ClipboardCheck,
  Timer,
  CalendarDays,
  Plus,
  ChevronDown,
  ArrowUpRight,
  Download,
} from 'lucide-react'
import { day, priorities } from '../shared/model'
import { useData } from './data'
import { Heading, useApp, fmt, colors, Select, download, Empty } from './common'
import { Queue } from './queue'
type Stats = {
  now: number
  totals: Record<string, number>
  daily: { d: number; opened: number; completed: number }[]
  spark: Record<string, number>[]
  metrics: { key: string; total: number; open: number; breaches: number; averageHours: string }[]
}
function curve(nums: number[], width: number, height: number, low: number, max: number) {
  const points = nums.map((n, i) => [
    (i * width) / (nums.length - 1),
    height - ((n - low) * height) / (max - low || 1),
  ])
  // Cubic interpolation with horizontal tangents at local extrema.
  const slope = (i: number) => {
    const prev = points[Math.max(i - 1, 0)],
      curr = points[i],
      next = points[Math.min(points.length - 1, i + 1)]
    return (curr[1] - prev[1]) * (next[1] - curr[1]) > 0 ? (next[1] - prev[1]) / 2 : 0
  }
  return points
    .map(([x, y], i) => {
      if (!i) return 'M0 ' + y
      const [px, py] = points[i - 1],
        w = (x - px) / 3
      return 'C' + [px + w, py + slope(i - 1) / 3, x - w, y - slope(i) / 3, x, y].join(' ')
    })
    .join(' ')
}
function Spark({ data, color }: { data: number[]; color: string }) {
  const id = 'mini' + color.slice(1)
  const line = curve(data, 100, 33, Math.min(...data) - 0.4, Math.max(...data) + 0.5)
  return (
    <svg className="mini" viewBox="0 0 100 42" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={color} stopOpacity=".21" />
          <stop offset="1" stopColor={color} stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path d={line + 'L100 42H0Z'} fill={'url(#' + id + ')'} />
      <path
        d={line}
        fill="none"
        strokeWidth="2"
        stroke={color}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
function Volume({ stats, days }: { stats?: Stats; days: number }) {
  const [hover, setHover] = useState<number>()
  const [group, set] = useState('Daily')
  const step = group === 'Daily' ? 1 : 7
  const n = Math.max(2, Math.ceil(days / step))
  const data = Array.from({ length: n }, (_, i) => {
    const from = (n - i - 1) * step
    const rows = (stats?.daily || []).filter((r) => r.d >= from && r.d < from + step)
    return {
      date: (stats?.now || Date.now()) - day * from,
      opened: rows.reduce((sum, d) => sum + d.opened, 0),
      completed: rows.reduce((sum, d) => sum + d.completed, 0),
    }
  })
  const tick = Math.max(
      1,
      Math.ceil(Math.max(...data.flatMap((d) => [d.opened, d.completed])) / 4 / 5) * 5,
    ),
    max = tick * 4
  const at = hover === undefined ? undefined : data[hover]
  return (
    <section className="card volume">
      <div className="sectionhead">
        <h2>Work volume</h2>
        <Select label="Chart interval" value={group} options={['Daily', 'Weekly']} onChange={set} />
      </div>
      <div className="legend">
        <span>
          <i />
          Opened
        </span>
        <span>
          <i />
          Completed
        </span>
      </div>
      <div className="graph">
        {[0, 1, 2, 3, 4].map((i) => (
          <div className="gridline" key={i} style={{ bottom: i * 25 + '%' }}>
            <span>{i * tick}</span>
          </div>
        ))}
        <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-label="Records opened and completed">
          <defs>
            <linearGradient id="vol" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#4774fd" stopOpacity=".2" />
              <stop offset="1" stopColor="#4774fd" stopOpacity=".01" />
            </linearGradient>
          </defs>
          {(['opened', 'completed'] as const).map((field, i) => {
            const line = curve(
              data.map((d) => d[field]),
              600,
              180,
              0,
              max,
            )
            return (
              <g key={field}>
                {!i && <path fill="url(#vol)" d={line + 'L600 180H0Z'} />}
                <path
                  d={line}
                  fill="none"
                  stroke={i ? '#17b39c' : '#416df6'}
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            )
          })}
        </svg>
        <div
          className="plot"
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect()
            setHover(Math.round(((e.clientX - box.left) / box.width) * (n - 1)))
          }}
          onPointerLeave={() => setHover(undefined)}
        >
          {at && (
            <div className="guide" style={{ left: (100 * hover!) / (n - 1) + '%' }}>
              <div className={'tooltip ' + (hover! >= n / 2 ? 'left' : '')}>
                <strong>{fmt(at.date)}</strong>
                <div>
                  Opened <b>{at.opened}</b>
                </div>
                <div>
                  Completed <b>{at.completed}</b>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="xaxis">
          {data.map((d, i) =>
            i % Math.ceil((n - 1) / 6) === 0 || i === n - 1 ? (
              <span key={i} style={{ left: (i * 100) / (n - 1) + '%' }}>
                {fmt(d.date)}
              </span>
            ) : null,
          )}
        </div>
      </div>
    </section>
  )
}
function Donut({ stats, table }: { stats?: Stats; table?: string }) {
  const { go } = useApp()
  const [focus, set] = useState(-1)
  const target = (table ? 'table/' + table : 'work') + '?status=open'
  const buckets = priorities.map((label, i) => ({
    label,
    n: stats?.totals[priorities[i].toLowerCase()] || 0,
  }))
  let cursor = 0
  return (
    <section className="card donut">
      <div className="sectionhead">
        <h2>Work by priority</h2>
        <button className="icon" title="View open work" onClick={() => go(target)}>
          <ArrowUpRight size={18} />
        </button>
      </div>
      <div className="breakdown">
        <div className="ring">
          <svg viewBox="0 0 120 120" aria-label="Distribution of open work by priority">
            {!(stats?.totals.open || 0) && (
              <circle cx="60" cy="60" r="49" stroke="#edf0f7" fill="none" strokeWidth="15" />
            )}
            {buckets.map(({ n, label }, i) => {
              const size = (n / Math.max(1, stats?.totals.open || 0)) * 100,
                offset = cursor
              cursor += size
              return n ? (
                <circle
                  key={label}
                  cx="60"
                  cy="60"
                  r="49"
                  fill="none"
                  pathLength="100"
                  stroke={colors[i]}
                  strokeWidth={focus === i ? 18 : 15}
                  strokeDasharray={Math.max(0.2, size - (size === 100 ? 0 : 0.85)) + ' 100'}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 60 60)"
                  onPointerEnter={() => set(i)}
                  onPointerLeave={() => set(-1)}
                  onClick={() => go(target + '&priority=' + (i + 1))}
                />
              ) : null
            })}
          </svg>
          <div>
            <strong>{focus >= 0 ? buckets[focus].n : stats?.totals.open || 0}</strong>
            <span>{focus >= 0 ? priorities[focus] : 'Open items'}</span>
          </div>
        </div>
        <div className="key">
          {buckets.map(({ label, n }, i) => (
            <button
              key={label}
              onPointerEnter={() => set(i)}
              onPointerLeave={() => set(-1)}
              onClick={() => go(target + '&priority=' + (i + 1))}
            >
              <i style={{ background: colors[i] }} />
              {label}
              <b>{n}</b>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
function Range({ days, set }: { days: number; set: (d: number) => void }) {
  return (
    <div className="range">
      <CalendarDays size={16} />
      <Select
        label="Period"
        value={String(days)}
        onChange={(v) => set(+v)}
        options={[
          ['7', 'Last 7 days'],
          ['30', 'Last 30 days'],
          ['60', 'Last 60 days'],
        ]}
      />
    </div>
  )
}
export function Dashboard() {
  const { user, mine, pending, create, go } = useApp()
  const [days, set] = useState(30)
  const stats = useData<Stats>('metrics?days=' + days)
  const totals = stats?.totals
  const series = (key: string) => (stats?.spark.length ? stats.spark.map((x) => x[key]) : [0, 0])
  const rate = totals?.rate ?? null
  const kpis = [
    {
      label: 'Open work',
      value: totals?.open ?? '—',
      sub: mine + ' assigned to you',
      to: 'work?status=open',
      Icon: Layers,
      color: '#396af7',
      data: series('opened'),
    },
    {
      label: 'Critical priority',
      value: totals?.critical ?? '—',
      sub: (totals?.unassigned || 0) + ' unassigned',
      to: 'work?priority=1&status=open',
      Icon: TriangleAlert,
      color: '#ed5c63',
      data: series('critical'),
    },
    {
      label: 'Pending approvals',
      value: pending,
      sub: (totals?.waiting || 0) + ' waiting over 24h',
      to: 'approvals',
      Icon: ClipboardCheck,
      color: '#8956e6',
      data: series('approvals'),
    },
    {
      label: 'SLA compliance',
      value: rate === null ? '—' : rate + '%',
      sub: 'Last ' + days + ' days',
      to: 'work?status=closed&days=' + days,
      Icon: Timer,
      color: '#0ca587',
      data: series('rate'),
    },
  ]
  return (
    <>
      <Heading title="Operations overview">
        {user.managed && !window.harbor && (
          <a href="#studio/operations" className="btn">
            Server &amp; AI
          </a>
        )}
        <Range days={days} set={set} />
        <button className="btn primary" onClick={() => create()}>
          <Plus />
          Create
          <ChevronDown size={15} />
        </button>
      </Heading>
      <Agent mini />
      <div className="kpis">
        {kpis.map(({ label, value, sub, to, Icon, color, data }) => (
          <button className="card stat" key={label} onClick={() => go(to)}>
            <div>
              <span className="tile" style={{ color }}>
                <Icon size={18} />
              </span>
              {label}
            </div>
            <strong>{value}</strong>
            <small>{sub}</small>
            <Spark color={color} data={data} />
          </button>
        ))}
      </div>
      <div className="charts">
        <Volume stats={stats} days={days} />
        <Donut stats={stats} />
      </div>
      <Queue path="work" compact />
    </>
  )
}
export function Reports() {
  const { schemas } = useApp()
  const [process, mode] = useState(false)
  const [table, setTable] = useState(''),
    [by, setBy] = useState('group'),
    [days, setDays] = useState(30)
  const stats = useData<Stats>('metrics?' + new URLSearchParams({ days: String(days), table, by }))
  const metrics = stats?.metrics || []
  return (
    <>
      <Heading
        title="Reports"
        sub={
          process ? 'Trace work through its lifecycle.' : 'Group records created in the selected period.'
        }
      >
        <Range days={days} set={setDays} />
        {!process && (
          <button
            className="btn"
            onClick={() => download('report.json', JSON.stringify(metrics, null, 2))}
          >
            <Download />
            Export
          </button>
        )}
      </Heading>
      <div className="toolbar wrap">
        <Select
          label="Report source"
          value={table}
          options={schemas.map((s) => [s.key, s.label])}
          onChange={(v) => {
            setTable(v)
            setBy('group')
          }}
          placeholder="All work"
        />
        {!process && (
          <Select
            label="Group by"
            value={by}
            options={[
              ['group', 'Assignment group'],
              ['owner', 'Assignee'],
              ['table', 'Record type'],
              ['state', 'State'],
              ['priority', 'Priority'],
              ...(schemas.find((s) => s.key === table)?.fields || []).map(
                (f) => [f.label, f.label] as [string, string],
              ),
            ]}
            onChange={setBy}
          />
        )}
        <div className="switch right">
          <button className={!process ? 'on' : ''} onClick={() => mode(false)}>
            Performance
          </button>
          <button className={process ? 'on' : ''} onClick={() => mode(true)}>
            Transitions
          </button>
        </div>
      </div>
      {process ? (
        <Transitions table={table} days={days} />
      ) : (
        <>
          <div className="charts">
            <Volume stats={stats} days={days} />
            <Donut table={table} stats={stats} />
          </div>
          <section className="card">
            <div className="sectionhead">
              <h2>Performance by {by}</h2>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Group</th>
                    <th>Volume</th>
                    <th>Total</th>
                    <th>Open</th>
                    <th>SLA breaches</th>
                    <th>Avg. completion (h)</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.map(({ key, total, open, breaches, averageHours }) => (
                    <tr key={key}>
                      <td>{key}</td>
                      <td style={{ width: '25%' }}>
                        <div className="bar" style={{ width: (100 * total) / metrics[0].total + '%' }} />
                      </td>
                      <td>{total}</td>
                      <td>{open}</td>
                      <td>{breaches}</td>
                      <td>{averageHours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!metrics.length && <Empty>No matching records</Empty>}
          </section>
        </>
      )}
    </>
  )
}
