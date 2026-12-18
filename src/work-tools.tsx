import { mayWork } from '../shared/model'
import { useState } from 'react'
import { useApp, Heading, Filter, Empty, Select, stamp } from './common'
import { useResource } from './data'
import type { ToolResult, WorkTool } from '../shared/work-tools'
export function WorkTools({ tools }: { tools: WorkTool[] }) {
  const { byKey, show, user } = useApp()
  const [name, pick] = useState(tools[0].name),
    [table, select] = useState(''),
    [q, search] = useState(''),
    [status, set] = useState('open')
  const tool = tools.find((t) => t.name === name) || tools[0]
  const params = new URLSearchParams({ status, ...(q ? { q } : {}), ...(table ? { table } : {}) })
  const result = useResource<ToolResult>('work-tools/' + tool.name + '?' + params, 200)
  return (
    <div className="stack">
      <Heading
        title="MCP tools"
        sub="Preview read-only results under your current account. Each client uses its own configured account."
      />
      <details className="card pad">
        <summary>Model and automation discovery</summary>
        <p>
          The bridge also offers work_capabilities for permitted record types, automation_catalog for
          events and preview_automation for local sample outcomes. These tools cannot activate rules.
        </p>
        <a className="link" href="#automations">
          Open Automations
        </a>
      </details>
      <div className="toolbar">
        <Select
          label="Tool"
          value={tool.name}
          options={tools.map((t) => [t.name, t.title])}
          onChange={(v) => {
            pick(v)
            select('')
            search('')
          }}
        />
        <Select
          label="Tool record type"
          placeholder="All available types"
          options={tool.models.map((m) => [m, byKey[m].label])}
          value={table}
          onChange={select}
        />
        <Select
          label="Tool status"
          value={status}
          onChange={set}
          options={[
            ['open', 'Open'],
            ['closed', 'Closed'],
            ['all', 'All statuses'],
          ]}
        />
        <Filter value={q} change={(v) => search(v.slice(0, 180))} hint="Search tool results…" />
      </div>
      {Object.values(byKey).some((s) => s.kind === 'task' && mayWork(s, user)) && <Reporting />}
      <section className="card pad stack">
        <div className="between wrap">
          <h2>{tool.title}</h2>
          <code>{tool.name}</code>
        </div>
        <small>{tool.models.map((m) => byKey[m].label).join(' · ')}</small>
        {!result ? (
          <p>Loading…</p>
        ) : result.error ? (
          <p role="alert">{result.error}</p>
        ) : !result.data?.total ? (
          <Empty>No matching records</Empty>
        ) : (
          <>
            <p>
              Showing {result.data.rows.length} of {result.data.total}
            </p>
            {result.data.rows.map((r) => (
              <div key={r.id} className="appLine row wrap">
                <button className="link" onClick={() => show(r.id)}>
                  {r.id} · {r.title}
                </button>
                <span>{r.state}</span>
                <small>{stamp(r.updated)}</small>
              </div>
            ))}
          </>
        )}
        <details>
          <summary>Example request</summary>
          <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {JSON.stringify(
              {
                jsonrpc: '2.0',
                id: 1,
                method: 'tools/call',
                params: { name: tool.name, arguments: Object.fromEntries(params) },
              },
              null,
              2,
            )}
          </pre>
        </details>
      </section>
    </div>
  )
}

function Reporting() {
  const schema = useResource<{ tables: { name: string; label: string }[]; dimensions: string[] }>(
    'analytics',
  )?.data
  const [name, pick] = useState(''),
    [by, group] = useState('state'),
    [days, period] = useState('30')
  const table = schema?.tables.find((t) => t.name === name)?.name || schema?.tables[0]?.name
  const path = table
    ? 'analytics/' + encodeURIComponent(table) + '?' + new URLSearchParams({ by, days })
    : ''
  const result = useResource<{
    partial: boolean
    rows: { bucket: string; total: number; open: number; closed: number; overdue: number }[]
  }>(path)?.data
  if (!table || !schema) return null
  return (
    <details className="card pad stack">
      <summary>Live reporting API</summary>
      <p>
        Preview aggregate counts for records created in a rolling window. A dashboard can refresh this
        authenticated URL. Months use UTC.
      </p>
      <div className="toolbar">
        <Select
          label="Reporting table"
          options={schema.tables.map((t) => [t.name, t.label])}
          value={table}
          onChange={pick}
        />
        <Select label="Group totals by" options={schema.dimensions} value={by} onChange={group} />
        <Select
          label="Days included"
          options={['7', '30', '60', '90', '365']}
          value={days}
          onChange={period}
        />
      </div>
      <p style={{ overflowWrap: 'anywhere' }}>
        <code>/api/{path}</code>
      </p>
      {result?.rows.map((r) => (
        <p key={r.bucket}>
          <b>{r.bucket || 'Unspecified'}</b> · {r.total} total · {r.open} open · {r.overdue} overdue ·{' '}
          {r.closed} closed
        </p>
      ))}
      {result?.partial && <small>Showing the 50 largest groups.</small>}
      {result && !result.rows.length && <Empty>No work created in this period</Empty>}
    </details>
  )
}
