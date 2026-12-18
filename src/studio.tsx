import { Inventory } from './inventory'
import { Runtime } from './operations'
import { Deliveries } from './integrations'
import { Migration } from './migration'
import { Staging } from './staging'
import { ServiceCalendar } from './service-calendar'
import { useState, useEffect } from 'react'
import {
  Plus,
  Trash2,
  Workflow,
  Database,
  Upload,
  ArrowDown,
  Play,
  Pause,
  Download,
  Pencil,
  Code2,
  ArrowRight,
} from 'lucide-react'
import { groups, field } from '../shared/model'
import type { Action, Flow, Field, Entry, DecisionRow } from '../shared/model'
import { Modal, Heading, useApp, Select, Empty, Filter, api, stamp, download, Copy } from './common'
import type { Panel } from './common'
export function Studio({ tab = 'tables' }: { tab?: string }) {
  const { user, flows, schemas, open, save, counts, notify } = useApp()
  const [q, set] = useState('')
  const [logs, log] = useState<Entry[]>([])
  useEffect(() => {
    if (tab === 'audit') api('logs').then(log)
  }, [tab])
  const filtered = schemas.filter((s) =>
    (s.label + ' ' + s.key + ' ' + s.area).toLowerCase().includes(q.toLowerCase()),
  )
  const spec = { tables: schemas.filter((s) => s.custom), flows }
  return (
    <>
      <Heading title="Platform studio" sub="Define models, automate work and review changes.">
        <a href="#design" className="btn">
          New application
        </a>
        {tab === 'tables' && (
          <button className="btn primary" onClick={() => open({ type: 'schema' })}>
            <Plus />
            New model
          </button>
        )}
        {tab === 'flows' && (
          <button className="btn primary" onClick={() => open({ type: 'flow' })}>
            <Plus />
            New flow
          </button>
        )}
        <button className="btn" onClick={() => open({ type: 'import', id: 'package' })}>
          <Upload />
          Install package
        </button>
        <button
          className="btn"
          onClick={() => download('workspace-config.json', JSON.stringify(spec, null, 2))}
        >
          <Download />
          Export configuration
        </button>
      </Heading>
      <div className="tabs studio">
        {Object.entries({
          tables: 'Models',
          flows: 'Flows',
          imports: 'Data & API',
          migration: 'Migration',
          staging: 'Staging',
          hours: 'Service hours',
          deliveries: 'Integrations',
          audit: 'Audit log',
          ...(user.managed && !window.harbor ? { operations: 'Server & AI' } : {}),
        }).map(([k, v]) => (
          <a className={tab === k ? 'on' : ''} key={k} href={'#studio/' + k}>
            {v}
          </a>
        ))}
      </div>
      {tab === 'operations' && user.managed && !window.harbor ? (
        <Runtime />
      ) : tab === 'hours' ? (
        <ServiceCalendar />
      ) : tab === 'staging' ? (
        <Staging key={user.name} />
      ) : tab === 'migration' ? (
        <Migration key={user.name} />
      ) : tab === 'deliveries' ? (
        <Deliveries />
      ) : tab === 'tables' ? (
        <section className="card">
          <div className="sectionhead">
            <h2>Model library</h2>
            <Filter value={q} change={set} hint="Find a model…" />
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Key</th>
                  <th>Family</th>
                  <th>Fields</th>
                  <th>Records</th>
                  <th>Definition</th>
                </tr>
              </thead>
              <tbody>
                {filtered
                  .sort((a, b) => Number(!!b.custom) - Number(!!a.custom))
                  .map((s) => (
                    <tr key={s.key}>
                      <td>
                        <a href={'#table/' + s.key} className="link">
                          {s.label}
                        </a>
                      </td>
                      <td>{s.key}</td>
                      <td>{s.area}</td>
                      <td>{s.fields.length}</td>
                      <td>{counts[s.key]?.total || 0}</td>
                      <td>
                        <button className="link" onClick={() => open({ type: 'schema', id: s.key })}>
                          {s.custom ? 'Edit' : 'Inspect'}
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'flows' ? (
        <div className="gridcards">
          {flows.map((f) => (
            <section className="card pad stack" key={f.id}>
              <div className="between">
                <span className="tile">
                  <Workflow />
                </span>
                <button
                  className="btn thin"
                  onClick={() =>
                    save(
                      'flows',
                      { ...f, active: !f.active },
                      f.active ? 'Flow paused' : 'Flow activated',
                    )
                  }
                >
                  {f.active ? (
                    <>
                      <Pause />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play />
                      Activate
                    </>
                  )}
                </button>
              </div>
              <h2>{f.name}</h2>
              <p>
                {schemas.find((s) => s.key === f.table)?.label} · {f.when}
              </p>
              {f.condition && (
                <b>
                  If {f.condition} = {f.equals}
                </b>
              )}
              {f.actions.map((a, i) => (
                <div key={i} className="row">
                  <ArrowRight size={15} />
                  {a.kind} · {a.value}
                </div>
              ))}
              <button className="btn" onClick={() => open({ type: 'flow', id: f.id })}>
                <Pencil />
                Edit flow
              </button>
            </section>
          ))}
          {!flows.length && <Empty>Create your first automation</Empty>}
        </div>
      ) : tab === 'audit' ? (
        <section className="card pad">
          <Filter value={q} change={set} hint="Filter activity…" />
          {logs
            .filter((e) => JSON.stringify(e).toLowerCase().includes(q.toLowerCase()))
            .map((e) => (
              <div key={e.id} className="audit">
                <small>{stamp(e.at)}</small>
                <b>{e.actor}</b>
                <div>
                  {e.kind} · {e.record} {e.text}
                </div>
              </div>
            ))}
        </section>
      ) : (
        <div className="gridcards">
          <section className="card pad stack">
            <h2>Developer sandbox</h2>
            <p>
              Export open task and incident counts by priority, capped at 25 per group. The template
              excludes record contents and accounts.
            </p>
            <button
              className="btn"
              onClick={async () => {
                try {
                  download('sample.json', JSON.stringify(await api('sample-template'), null, 2))
                } catch (e: any) {
                  notify(e.message, true)
                }
              }}
            >
              Download sample template
            </button>
            <small>
              From a built local checkout, run <code>npm run sandbox -- /path/to/sample.json</code>. The
              in-memory workspace expires after one hour.
            </small>
          </section>
          <section className="card pad stack">
            <h2>Import records</h2>
            <p>Load a JSON array of up to 250 records in one transaction.</p>
            <a className="link" href="#studio/migration">
              Assess an incident migration first
            </a>
            <button className="btn" onClick={() => open({ type: 'import' })}>
              <Upload />
              Import JSON
            </button>
          </section>
          <section className="card pad stack">
            <h2>Configuration sources</h2>
            <p>Match a configuration item by serial number. Compare source priority for each field.</p>
            <button className="btn" onClick={() => open({ type: 'reconcile' })}>
              <Database />
              Reconcile item
            </button>
            <Inventory />
          </section>
          <section className="card pad stack">
            <h2>Record API</h2>
            <p>
              {window.portable
                ? 'Available in the Node server build.'
                : 'Read and write workspace data from a local integration.'}
            </p>
            <pre>
              GET /api/tables{'\n'}GET /api/records?table=incident{'\n'}POST /api/records/incident{'\n'}
              PATCH /api/records/:id
            </pre>
            <button
              className="btn"
              onClick={() => download('schema.json', JSON.stringify(schemas, null, 2))}
            >
              <Code2 />
              Download schema
            </button>
          </section>
        </div>
      )}
    </>
  )
}
export function StudioPanel({ panel }: { panel: Panel }) {
  if (panel.type === 'schema') return <Builder id={panel.id} />
  if (panel.type === 'flow') return <Designer id={panel.id} />
  return <Import reconcile={panel.type === 'reconcile'} pack={panel.id === 'package'} />
}
function Builder({ id }: { id?: string }) {
  const { schemas, byKey, save, close, busy, go } = useApp()
  const s = id ? byKey[id] : undefined
  const [label, title] = useState(s?.label || ''),
    [key, setKey] = useState(s?.key || ''),
    [prefix, number] = useState(s?.prefix || '')
  const [group, assign] = useState(s?.group || groups[0]),
    [restricted, restrict] = useState(!!s?.private)
  const [states, change] = useState(s?.states.join(', ') || 'New, In progress, Completed'),
    [gate, approve] = useState(s?.gate || '')
  const [fields, set] = useState<Field[]>(s?.fields || []),
    [sla, hours] = useState(s?.sla?.toString() || '')
  const steps = states
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)
  function update(i: number, patch: Partial<Field>) {
    set(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)))
  }
  if (s && !s.custom)
    return (
      <Modal
        wide
        title={s.label + ' definition'}
        extra={<Copy label="Copy JSON" value={JSON.stringify(s, null, 2)} />}
      >
        <div className="modalbody">
          <pre>{JSON.stringify(s, null, 2)}</pre>
        </div>
      </Modal>
    )
  return (
    <Modal drawer wide title={s ? 'Edit model' : 'Create a model'}>
      <form
        className="flexform"
        onSubmit={async (e) => {
          e.preventDefault()
          if (
            await save(
              'tables',
              {
                label,
                key,
                prefix,
                group,
                states: steps,
                fields: fields.map((f) => ({
                  ...f,
                  options: f.options?.map((x) => x.trim()).filter(Boolean),
                })),
                private: restricted,
                gate,
                ...(sla ? { sla: +sla } : {}),
              },
              'Application saved',
            )
          )
            go('table/' + key)
        }}
      >
        <div className="modalbody stack">
          <h3>Model</h3>
          <p>Inherits task fields, assignments, attachments, service levels and history.</p>
          <label>
            Application name
            <input
              required
              value={label}
              placeholder="Equipment loans"
              onChange={(e) => {
                title(e.target.value)
                if (!s) {
                  setKey(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_'))
                  number(
                    e.target.value
                      .replace(/[^a-z]/gi, '')
                      .slice(0, 4)
                      .toUpperCase(),
                  )
                }
              }}
            />
          </label>
          <div className="formgrid">
            <label>
              Model key
              <input
                value={key}
                disabled={!!s}
                required
                pattern="[a-z][a-z0-9_]{1,39}"
                onChange={(e) => setKey(e.target.value)}
              />
            </label>
            <label>
              Number prefix
              <input
                required
                value={prefix}
                disabled={!!s}
                pattern="[A-Z]{2,8}"
                onChange={(e) => number(e.target.value.toUpperCase())}
              />
            </label>
            <label>
              Default group
              <Select options={groups} value={group} onChange={assign} />
            </label>
            <label>
              SLA hours
              <input
                placeholder="Based on priority"
                type="number"
                min={1}
                max={8760}
                value={sla}
                onChange={(e) => hours(e.target.value)}
              />
            </label>
          </div>
          <label className="inline">
            <input type="checkbox" checked={restricted} onChange={(e) => restrict(e.target.checked)} />
            Restrict to group, requester and admins
          </label>
          <hr />
          <h3>Lifecycle</h3>
          <label>
            States in order, separated by commas
            <input required value={states} onChange={(e) => change(e.target.value)} />
          </label>
          <div className="lifecycle">
            {steps.map((s, i) => (
              <span key={i}>{s}</span>
            ))}
          </div>
          <label>
            Require approval at
            <Select
              options={steps.slice(0, -1)}
              value={gate}
              onChange={approve}
              placeholder="No approval"
            />
          </label>
          <hr />
          <div className="between">
            <h3>Custom fields</h3>
            <button className="btn thin" type="button" onClick={() => set([...fields, field('')])}>
              <Plus />
              Add field
            </button>
          </div>
          {fields.map((f, i) => (
            <div className="notice stack" key={i}>
              <div className="row">
                <input
                  required
                  value={f.label}
                  placeholder="Field label"
                  onChange={(e) => update(i, { label: e.target.value })}
                />
                <Select
                  options={[
                    'text',
                    'number',
                    'money',
                    'date',
                    'datetime-local',
                    'textarea',
                    'email',
                    'url',
                    'select',
                    'reference',
                  ]}
                  value={f.type}
                  onChange={(type) => update(i, { type, ref: undefined, options: undefined })}
                />
                <button
                  type="button"
                  className="icon"
                  title="Remove field"
                  onClick={() => set(fields.filter((_, j) => i !== j))}
                >
                  <Trash2 />
                </button>
              </div>
              {f.type === 'select' && (
                <input
                  required
                  placeholder="Options separated by commas"
                  value={f.options?.join(',') || ''}
                  onChange={(e) => update(i, { options: e.target.value.split(',') })}
                />
              )}
              {f.type === 'reference' && (
                <Select
                  required
                  options={schemas.map((s) => [s.key, s.label])}
                  placeholder="Referenced model"
                  value={f.ref || ''}
                  onChange={(ref) => update(i, { ref })}
                />
              )}
              <label className="inline">
                <input
                  type="checkbox"
                  checked={!!f.required}
                  onChange={(e) => update(i, { required: e.target.checked })}
                />
                Required field
              </label>
            </div>
          ))}
        </div>
        <div className="modalfoot">
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            Save model
          </button>
        </div>
      </form>
    </Modal>
  )
}
function Designer({ id }: { id?: string }) {
  const { directory: people, schemas, flows, byKey, save, busy, close } = useApp()
  const [f, set] = useState<Flow>(
    flows.find((f) => f.id === id) || {
      id: '',
      name: '',
      active: true,
      table: 'incident',
      when: 'created',
      condition: '',
      equals: '',
      actions: [{ kind: 'route', value: groups[0] }],
    },
  )
  const change = (patch: Partial<Flow>) => set({ ...f, ...patch })
  const update = (i: number, patch: Partial<Action>) =>
    change({ actions: f.actions.map((a, j) => (j === i ? { ...a, ...patch } : a)) })
  const options = (k: string) =>
    k === 'decide'
      ? ['priority', 'group', 'owner', 'state', ...byKey[f.table].fields.map((x) => x.label)]
      : k === 'assign'
        ? people.filter((p) => p.role !== 'employee').map((p) => p.name)
        : k === 'route'
          ? groups
          : k === 'priority'
            ? ['1', '2', '3', '4']
            : k === 'create'
              ? schemas
                  .filter(
                    (s) =>
                      s.kind === 'task' &&
                      !s.fields.some((f) => f.required) &&
                      !['request', 'request_item'].includes(s.key),
                  )
                  .map((s) => [s.key, s.label] as [string, string])
              : null
  return (
    <Modal title={id ? 'Edit flow' : 'New flow'} wide drawer>
      <form
        className="flexform"
        onSubmit={async (e) => {
          e.preventDefault()
          if (await save('flows', f, 'Flow saved')) close()
        }}
      >
        <div className="modalbody stack">
          <label>
            Flow name
            <input value={f.name} required onChange={(e) => change({ name: e.target.value })} />
          </label>
          <label className="inline">
            <input
              type="checkbox"
              checked={f.active}
              onChange={(e) => change({ active: e.target.checked })}
            />
            Active
          </label>
          <div className="step stack">
            <h3>When a record changes</h3>
            <div className="row">
              <Select
                options={schemas.map((s) => [s.key, s.label])}
                value={f.table}
                onChange={(table) => change({ table, condition: '', equals: '' })}
              />
              <Select
                value={f.when}
                options={[
                  ['created', 'Created'],
                  ['updated', 'Fields updated'],
                  ['transition', 'State changed'],
                  ['breached', 'SLA breached'],
                ]}
                onChange={(v) => change({ when: v as Flow['when'] })}
              />
            </div>
          </div>
          <ArrowDown className="connector" />
          <div className="step stack">
            <h3>Condition</h3>
            <div className="row">
              <Select
                value={f.condition}
                placeholder="Always run"
                options={[
                  'priority',
                  'group',
                  'state',
                  'owner',
                  ...byKey[f.table].fields.map((x) => x.label),
                ]}
                onChange={(condition) => change({ condition })}
              />
              {f.condition && (
                <>
                  equals
                  <input
                    value={f.equals}
                    placeholder={f.condition === 'priority' ? '1 to 4' : 'Exact value'}
                    required
                    onChange={(e) => change({ equals: e.target.value })}
                  />
                </>
              )}
            </div>
          </div>
          {f.actions.map((a, i) => {
            const choices = options(a.kind)
            return (
              <div key={i} className="stack">
                <ArrowDown className="connector" />
                <div className="step stack">
                  <h3>Action {i + 1}</h3>
                  <div className="row">
                    <Select
                      value={a.kind}
                      options={[
                        ['route', 'Route to group'],
                        ['assign', 'Assign to user'],
                        ['priority', 'Set priority'],
                        ['note', 'Add work note'],
                        ['notify', 'Post notification'],
                        ['create', 'Create child'],
                        ['decide', 'Decision table'],
                      ]}
                      onChange={(v) =>
                        update(i, {
                          kind: v as Action['kind'],
                          value: '',
                          rows: v === 'decide' ? [{ equals: '', group: groups[0] }] : undefined,
                          title: undefined,
                        })
                      }
                    />
                    {choices ? (
                      <Select
                        required
                        options={choices}
                        placeholder="Choose…"
                        value={a.value}
                        onChange={(value) => update(i, { value })}
                      />
                    ) : (
                      <input
                        required
                        value={a.value}
                        onChange={(e) => update(i, { value: e.target.value })}
                      />
                    )}
                    <button
                      type="button"
                      className="icon"
                      disabled={f.actions.length === 1}
                      title="Remove action"
                      onClick={() => change({ actions: f.actions.filter((_, j) => i !== j) })}
                    >
                      <Trash2 />
                    </button>
                  </div>
                  {a.kind === 'create' && (
                    <label>
                      Child title
                      <input
                        maxLength={160}
                        placeholder="Use {id} to insert the parent number"
                        value={a.title || ''}
                        onChange={(e) => update(i, { title: e.target.value })}
                      />
                    </label>
                  )}
                  {a.kind === 'decide' && (
                    <Matrix rows={a.rows || []} set={(rows) => update(i, { rows })} />
                  )}
                </div>
              </div>
            )
          })}
          <button
            className="btn"
            disabled={f.actions.length >= 10}
            type="button"
            onClick={() => change({ actions: [...f.actions, { kind: 'note', value: '' }] })}
          >
            <Plus />
            Add action
          </button>
        </div>
        <div className="modalfoot">
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            Save flow
          </button>
        </div>
      </form>
    </Modal>
  )
}
function Import({ reconcile, pack }: { reconcile: boolean; pack: boolean }) {
  const { save, notify, close, show, busy } = useApp()
  const [json, set] = useState(
    JSON.stringify(
      pack
        ? { tables: [], flows: [] }
        : reconcile
          ? {
              serial: 'GW-538',
              source: 'Inventory',
              title: 'VPN gateway – West',
              fields: { Location: 'San Jose' },
            }
          : [{ table: 'incident', data: { title: 'Example outage', priority: 2 } }],
      null,
      2,
    ),
  )
  return (
    <Modal
      title={
        pack
          ? 'Install configuration package'
          : reconcile
            ? 'Reconcile configuration item'
            : 'Import records'
      }
    >
      <div className="modalbody stack">
        <p>
          {pack
            ? 'Choose a trusted workspace configuration export. New models and flows will be installed together. Conflicting names or keys stop the import.'
            : reconcile
              ? 'Sources from highest to lowest priority are Discovery, Inventory and Manual. Values expire after seven days.'
              : 'Edit the JSON or choose a file. All records must validate before import.'}
        </p>
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f) set(await f.text())
          }}
        />
        <textarea rows={13} className="code" value={json} onChange={(e) => set(e.target.value)} />
      </div>
      <div className="modalfoot">
        <button className="btn" onClick={close}>
          Cancel
        </button>
        <button
          className="btn primary"
          disabled={busy}
          onClick={async () => {
            try {
              const r = await save(
                pack ? 'package' : reconcile ? 'reconcile' : 'import',
                JSON.parse(json),
                '',
              )
              if (!r) return
              close()
              if (pack) notify('Configuration installed')
              else if (r.record) {
                notify('Reconciled · ' + r.ignored.length + ' fields skipped')
                show(r.record)
              } else notify(r.ids.length + ' records imported')
            } catch {
              notify('Invalid JSON', true)
            }
          }}
        >
          {pack ? 'Install' : reconcile ? 'Reconcile' : 'Import'}
        </button>
      </div>
    </Modal>
  )
}

function Matrix({ rows, set }: { rows: DecisionRow[]; set: (rows: DecisionRow[]) => void }) {
  const edit = (i: number, patch: Partial<DecisionRow>) =>
    set(rows.map((r, j) => (i === j ? { ...r, ...patch } : r)))
  return (
    <div className="stack">
      <p>Match the selected field exactly. Unmatched values keep the current team and priority.</p>
      {rows.map((r, i) => (
        <div className="row wrap" key={i}>
          <input
            required
            aria-label="Input value"
            placeholder="Input value"
            value={r.equals}
            onChange={(e) => edit(i, { equals: e.target.value })}
          />
          <ArrowRight size={15} />
          <Select
            label="Output group"
            value={r.group}
            onChange={(group) => edit(i, { group })}
            options={groups}
          />
          <Select
            label="Output priority"
            value={r.priority || ''}
            onChange={(priority) => edit(i, { priority })}
            placeholder="Keep priority"
            options={['1', '2', '3', '4']}
          />
          <button
            className="icon"
            type="button"
            disabled={rows.length === 1}
            onClick={() => set(rows.filter((_, j) => i !== j))}
            title="Remove decision"
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <button
        className="btn thin"
        type="button"
        disabled={rows.length >= 50}
        onClick={() => set([...rows, { equals: '', group: groups[0] }])}
      >
        <Plus />
        Add decision
      </button>
    </div>
  )
}
