import { useRows, useData } from './data'
import { useState, useEffect } from 'react'
import { Server, Box, Database, AppWindow, Cloud, ArrowRight, Network, ArrowUpRight } from 'lucide-react'
import { useApp, Heading, Select, Related, Empty, api, download, plural } from './common'
import type { Item } from '../shared/model'
import { impact } from '../shared/logic'
export function ServiceMap({ id }: { id?: string }) {
  const { show, go } = useApp()
  const graph = useData<{ nodes: Item[]; work: Item[]; truncated: boolean }>('graph/' + (id || ''))
  const [term, search] = useState('')
  const all = useRows({ models: 'ci,service,application', q: term, limit: '80' }, 100)
  const nodes = graph?.nodes || [],
    active = graph?.work || []
  if (!graph) return <Empty>Loading service map…</Empty>
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const root = nodes.find((n) => n.id === id) || nodes.find((n) => n.table === 'service') || nodes[0]
  if (!root) return <Empty>Add a configuration item to start mapping services.</Empty>
  function dependencies(r: Item) {
    return [...new Set([...r.related, r.fields['Root item'], r.fields.Service])].filter((id) =>
      byId.has(id),
    )
  }
  const depths = new Map([[root.id, 0]])
  for (const { id, depth } of impact(nodes, root.id)) depths.set(id, depth)
  const queue = [root]
  for (const r of queue)
    for (const id of dependencies(r))
      if (!depths.has(id)) {
        depths.set(id, depths.get(r.id)! - 1)
        queue.push(byId.get(id)!)
      }
  const layers = Array.from(new Set(depths.values())).sort((a, b) => a - b)
  const columns = layers.map((depth) =>
    Array.from(depths.keys()).filter((id) => depths.get(id) === depth),
  )
  const height = Math.max(...columns.map((c) => c.length)) * 116 + 60,
    width = columns.length * 252
  const points = new Map<string, { x: number; y: number }>()
  columns.forEach((c, i) =>
    c.forEach((id, j) =>
      points.set(id, { x: i * 252 + 22, y: (height - 116 * c.length) / 2 + j * 116 + 15 }),
    ),
  )
  const affected = active.filter(
    (r) =>
      ['incident', 'problem', 'change', 'event', 'outage'].includes(r.table) &&
      (points.has(r.fields['Configuration item']) || points.has(r.fields.Service)),
  )
  return (
    <>
      <Heading
        title="Service map"
        sub="Follow dependencies from infrastructure to the applications that use it."
      >
        <a href="#table/ci" className="btn">
          Configuration items
        </a>
      </Heading>
      <div className="toolbar wrap">
        {(term || Number(all?.total) > 80) && (
          <input
            type="search"
            value={term}
            onChange={(e) => search(e.target.value)}
            placeholder="Find service…"
          />
        )}
        {graph.truncated && <small>Showing up to 250 nodes and 100 open records.</small>}
        <Select
          label="Focus service"
          options={Array.from(
            new Map([root, ...(all?.rows || [])].map((n) => [n.id, n.title])).entries(),
          )}
          value={root.id}
          onChange={(v) => go('map/' + v)}
        />
        <button className="btn" onClick={() => show(root)}>
          Open record <ArrowUpRight />
        </button>
      </div>
      <section className="card">
        <div className="sectionhead">
          <h2>{root.title}</h2>
          <span className="small">
            {plural(points.size, 'node')} · {affected.length} open records
          </span>
        </div>
        <div className="mapscroll">
          <div style={{ position: 'relative', width, height, margin: 'auto' }}>
            <svg width={width} height={height} aria-label="Dependencies point to their consumers">
              <defs>
                <marker
                  id="tip"
                  viewBox="0 0 8 8"
                  markerWidth="6"
                  markerHeight="6"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0 0L8 4L0 8Z" fill="#86a0d2" />
                </marker>
              </defs>
              {Array.from(points, ([id, to]) =>
                dependencies(byId.get(id)!).map((fromId) => {
                  const p = points.get(fromId)
                  if (!p) return null
                  const x = p.x + 208,
                    y = p.y + 43,
                    mid = (x + to.x) / 2
                  return (
                    <path
                      key={id + fromId}
                      stroke="#86a0d2"
                      strokeWidth="1.8"
                      markerEnd="url(#tip)"
                      fill="none"
                      d={
                        'M' +
                        x +
                        ' ' +
                        y +
                        ' C' +
                        mid +
                        ' ' +
                        y +
                        ' ' +
                        mid +
                        ' ' +
                        (to.y + 43) +
                        ' ' +
                        (to.x - 3) +
                        ' ' +
                        (to.y + 43)
                      }
                    />
                  )
                }),
              )}
            </svg>
            {Array.from(points, ([id, p]) => {
              const r = byId.get(id)!
              const Icon =
                r.table === 'service'
                  ? Cloud
                  : r.table === 'application'
                    ? Box
                    : r.fields.Class === 'Database'
                      ? Database
                      : r.fields.Class === 'Application'
                        ? AppWindow
                        : r.fields.Class === 'Network device'
                          ? Network
                          : Server
              return (
                <button
                  key={id}
                  style={{ left: p.x, top: p.y }}
                  className={'node ' + (id === root.id ? 'focus' : '')}
                  onClick={() => (id === root.id ? show(r) : go('map/' + id))}
                >
                  <div className="row">
                    <Icon size={16} />
                    {r.fields.Class || r.table} · {r.state}
                  </div>
                  <b className="clip">{r.title}</b>
                </button>
              )
            })}
          </div>
        </div>
      </section>
      <section className="card pad stack" style={{ marginTop: 18 }}>
        <h2>Open work on this map</h2>
        {affected.map((r) => (
          <Related key={r.id} r={r} />
        ))}
        {!affected.length && <Empty>No open work on this map</Empty>}
      </section>
    </>
  )
}
type Edge = {
  table: string
  from: string
  to: string
  count: number
  duration: number
  records: string[]
}
export function Transitions({ table, days }: { table: string; days: number }) {
  const { notify, byKey } = useApp()
  const [data, set] = useState<Edge[]>([]),
    [key, choose] = useState(-1)
  const items = useRows({ ids: data[key]?.records.join(',') || 'none' })?.rows || []
  useEffect(() => {
    let active = true
    choose(-1)
    api('transitions?table=' + table + '&days=' + days)
      .then((rows) => {
        if (active) set(rows)
      })
      .catch((e) => notify(e.message, true))
    return () => {
      active = false
    }
  }, [table, days])
  return (
    <section className="card">
      <div className="sectionhead">
        <h2>State transitions</h2>
        <button
          className="btn thin"
          onClick={() => download('transitions.json', JSON.stringify(data, null, 2))}
        >
          Export transitions
        </button>
      </div>
      <p style={{ padding: '0 22px 16px' }}>
        Transitions recorded during the period. Select a path to inspect the records that took it.
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Record type</th>
              <th>Transition</th>
              <th>Count</th>
              <th>Average time in source state</th>
            </tr>
          </thead>
          <tbody>
            {data.map((edge, i) => (
              <tr className={i === key ? 'checked' : ''} key={i}>
                <td>{byKey[edge.table].label}</td>
                <td>
                  <button className="link" onClick={() => choose(i)}>
                    {edge.from}
                    <ArrowRight size={14} />
                    {edge.to}
                  </button>
                </td>
                <td>{edge.count}</td>
                <td>
                  {edge.duration / edge.count < 60000
                    ? 'Under 1 min'
                    : (edge.duration / edge.count / 3600000).toFixed(2) + ' h'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data[key] && (
        <div className="pad stack">
          {items
            .filter((r) => data[key].records.includes(r.id))
            .slice(0, 25)
            .map((r) => (
              <Related key={r.id} r={r} />
            ))}
        </div>
      )}
      {!data.length && <Empty>Move a record to a new state to start tracking transitions.</Empty>}
    </section>
  )
}
