import { controllerAccess } from '../shared/ledger'
import { CompanyImport } from './company-import'
import { useState } from 'react'
import { ArrowRight, ArrowLeft, Plus, Download, Search, Layers } from 'lucide-react'
import { useApp, Heading, download, api } from './common'
import { useResource } from './data'
import type { Inbox, Field, Form, Workspace, Module, Detail } from '../shared/company'
import { digest } from '../shared/staging'
import { isExternal } from '../shared/participation'

function url(kind: string, code = '', search = '') {
  return (
    'company?' + new URLSearchParams({ kind, ...(code ? { code } : {}), ...(search ? { search } : {}) })
  )
}
function MyWork() {
  const [page, change] = useState(0)
  const r = useResource<Inbox>('company/inbox?page=' + page)
  const view = r?.data
  if (!view) return <small>{r?.error || 'Checking your decisions…'}</small>
  if (!view.items.length && !view.more && !page) return null
  return (
    <section className="card pad stack">
      <div className="appLine">
        <h2>Reviews and follow-ups</h2>
        <small>Page {page + 1} · latest activity first</small>
      </div>
      {view.items.map((item) => (
        <a
          className="enterpriseLine appLine"
          key={item.kind + ':' + item.code}
          href={'#' + url(item.kind, item.code) + '&step=' + item.step}
        >
          <div>
            <small>
              {item.module} · {item.code}
            </small>
            <h3>{item.title}</h3>
            <small>{item.status}</small>
          </div>
          <span className="chipRow">
            {item.label}
            <ArrowRight size={16} />
          </span>
        </a>
      ))}
      {!view.items.length && <small>No pending reviews on this page.</small>}
      {(page > 0 || view.more) && (
        <div className="chipRow">
          <button className="btn" disabled={!page} onClick={() => change(page - 1)}>
            Newer
          </button>
          <button className="btn" disabled={!view.more} onClick={() => change(page + 1)}>
            Older
          </button>
        </div>
      )}
    </section>
  )
}
export function Company({ params }: { params: string }) {
  const query = new URLSearchParams(params),
    kind = query.get('kind') || '',
    code = query.get('code') || ''
  const [term, search] = useState('')
  const list = useResource<Module[]>(kind ? '' : 'company')
  if (kind) return <Desk key={params} kind={kind} code={code} step={query.get('step') || ''} />
  const modules = list?.data?.filter((m) =>
    [m.title, m.description, m.section].join(' ').toLowerCase().includes(term.trim().toLowerCase()),
  )
  return (
    <div className="enterprise stack">
      <Heading
        title="Company workspace"
        sub="Run company workflows with synthetic data. Each team sees the actions available to its role."
      />
      <div className="chipRow">
        <Search size={18} />
        <input
          type="search"
          aria-label="Find a workflow"
          placeholder="Search workflows…"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      {!term && <MyWork />}
      {!modules ? (
        <p>{list?.error || 'Loading workflows…'}</p>
      ) : !modules.length ? (
        <p>No workflows match this search.</p>
      ) : (
        Array.from(new Set(modules.map((m) => m.section))).map((section) => (
          <section key={section} className="stack">
            <h2>{section}</h2>
            <div className="practiceGrid">
              {modules
                .filter((m) => m.section === section)
                .map((m) => (
                  <a className="companyTile card pad" key={m.key} href={'#' + url(m.key)}>
                    <div className="appLine">
                      <strong>{m.title}</strong>
                      <ArrowRight size={16} />
                    </div>
                    <p>{m.description}</p>
                    <small>{m.start ? 'Create and review' : 'View assigned work'}</small>
                  </a>
                ))}
            </div>
          </section>
        ))
      )}
    </div>
  )
}
function Desk({ kind, code, step }: { kind: string; code: string; step: string }) {
  const [term, search] = useState('')
  const { user } = useApp()
  const [filter, apply] = useState('')
  const r = useResource<Workspace>(url(kind, filter ? '' : code, filter))
  const [creating, toggle] = useState(false)
  const data = r?.data
  return (
    <div className="enterprise stack companyDesk">
      <div className="chipRow">
        <a className="link" href="#company">
          <ArrowLeft size={14} />
          All workflows
        </a>
      </div>
      {data ? (
        <>
          {data.detail && ['mail', 'channels'].includes(kind) && (
            <div className="card pad tsLine row wrap">
              <div className="grow">
                <strong>{data.detail.title}</strong>
                <p>
                  {kind === 'mail'
                    ? 'Read the inbox, compose mail or open the calendar.'
                    : 'Chat with your team, write a page or open a spreadsheet.'}
                </p>
              </div>
              <a className="btn primary" href={'#team?kind=' + kind + '&code=' + data.detail.code}>
                Open in Team space <ArrowRight size={14} />
              </a>
            </div>
          )}
          <Heading title={data.module.title} sub={data.module.description}>
            {data.module.start && (
              <button className="btn primary" onClick={() => toggle(!creating)}>
                <Plus />
                New
              </button>
            )}
          </Heading>
          <CompanyImport module={data.module} />
          {(creating || (!data.items.length && !data.detail && !filter)) && data.module.start && (
            <section className="card pad stack">
              <h2>New · {data.module.title}</h2>
              <CommandForm
                kind={kind}
                form={data.module.start}
                stale={!!r.refreshing}
                done={(key) => {
                  toggle(false)
                  apply('')
                  search('')
                  location.hash = url(kind, key)
                }}
              />
            </section>
          )}
          <div className="companyTools">
            <label>
              Assigned work
              <select
                value={data.detail?.code || ''}
                onChange={(e) => {
                  search('')
                  apply('')
                  location.hash = url(kind, e.target.value)
                }}
              >
                {!data.items.length && !data.detail && <option value="">No records</option>}
                {data.detail && !data.items.some((i) => i.code === data.detail?.code) && (
                  <option value={data.detail.code}>{data.detail.code}</option>
                )}
                {data.items.map((i) => (
                  <option key={i.code} value={i.code}>
                    {i.code} · {i.title} · {i.status}
                  </option>
                ))}
              </select>
            </label>
            <form
              className="companyLookup"
              onSubmit={(e) => {
                e.preventDefault()
                apply(term.trim())
              }}
            >
              <label>
                Find by code
                <input type="search" value={term} onChange={(e) => search(e.target.value)} />
              </label>
              <button className="btn">
                <Search size={15} />
                Search
              </button>
            </form>
          </div>
          {data.more && <small>First 100 results. Filter by code to find older work.</small>}
          {controllerAccess(user) &&
            [
              'contracts',
              'receiving',
              'payments',
              'projects',
              'equipment',
              'group',
              'grants',
              'pay',
            ].includes(kind) && (
              <p>
                <a href="#ledger">Open the general ledger for journal review</a>
              </p>
            )}
          {data.detail ? (
            <RecordView
              key={data.detail.code + '-' + data.detail.version}
              kind={kind}
              step={data.detail.code === code ? step : ''}
              detail={data.detail}
              stale={!!r.refreshing}
            />
          ) : (
            <p className="card pad">
              {filter ? 'No matching codes.' : 'No records visible to your account yet.'}
            </p>
          )}
        </>
      ) : (
        <p>{r?.error || 'Loading work…'}</p>
      )}
    </div>
  )
}
function RecordView({
  kind,
  detail: d,
  stale,
  step,
}: {
  kind: string
  detail: Detail
  stale: boolean
  step: string
}) {
  const [action, choose] = useState(step || d.actions[0]?.id || '')
  const [term, search] = useState('')
  const { notify, show } = useApp()
  const form = d.actions.find((a) => a.id === action) ?? d.actions[0]
  const rows = d.rows.filter((r) =>
    [r.title, r.detail, r.tag].join(' ').toLowerCase().includes(term.trim().toLowerCase()),
  )
  async function file(hash: string) {
    try {
      const result = await api(url(kind, d.code) + '&file=' + hash)
      const bytes = Uint8Array.from(atob(result.bytes), (c) => c.charCodeAt(0))
      if ((await digest(bytes)) !== hash) throw Error('File changed')
      download('attachment-' + hash.slice(0, 12) + '.bin', bytes, 'application/octet-stream')
    } catch (e) {
      notify((e as Error).message, true)
    }
  }
  return (
    <>
      <section className="card pad stack">
        <div className="appLine">
          <div>
            <small>
              {d.code} · Revision {d.version}
            </small>
            <h2>{d.title}</h2>
          </div>
          <span className="badge blue">{d.status}</span>
        </div>
        <div className="enterpriseStats">
          {Object.entries(d.facts).map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
        {d.rows.length > 0 && (
          <label>
            Search visible entries
            <input type="search" value={term} onChange={(e) => search(e.target.value)} />
          </label>
        )}
        {rows.map((r, i) => (
          <div key={i} className="enterpriseLine">
            <div className="appLine">
              <strong>{r.title}</strong>
              {r.tag && <span className="badge">{r.tag}</span>}
            </div>
            <p style={{ whiteSpace: 'pre-wrap' }}>{r.detail}</p>
            {r.task && (
              <button className="link" onClick={() => show(r.task!)}>
                Open task {r.task}
              </button>
            )}
            {r.file && (
              <button className="link" onClick={() => file(r.file!)}>
                <Download size={14} />
                Download verified file
              </button>
            )}
          </div>
        ))}
        {term && !rows.length && <p>No visible entries match.</p>}
      </section>
      {form && (
        <section className="card pad stack">
          <div className="chipRow">
            <Layers size={17} />
            <h2>Available actions</h2>
          </div>
          <div className="prompts">
            {d.actions.map((a) => (
              <button
                key={a.id}
                aria-pressed={form.id === a.id}
                className={form.id === a.id ? 'companySelected' : ''}
                onClick={() => choose(a.id)}
              >
                {a.label}
              </button>
            ))}
          </div>
          <CommandForm key={form.id} kind={kind} form={form} detail={d} stale={stale} />
        </section>
      )}
    </>
  )
}
function Input({ field: x }: { field: Field }) {
  const { directory } = useApp()
  const shared = { name: x.name, required: !x.optional, defaultValue: x.initial || '' }
  const choices =
    x.type === 'person'
      ? directory.filter((p) => !isExternal(p)).map((p) => [p.name, p.name])
      : x.options
  const number = ['integer', 'amount', 'signed'].includes(x.type)
  return (
    <label>
      {x.label}
      {x.optional ? ' (optional)' : ''}
      {choices ? (
        <select {...shared}>
          <option value="">Select…</option>
          {choices.map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      ) : x.type === 'notes' ? (
        <textarea {...shared} maxLength={8000} />
      ) : x.type === 'file' ? (
        <input type="file" name={x.name} required={!x.optional} />
      ) : (
        <input
          {...shared}
          type={number ? 'number' : x.type === 'code' ? 'text' : x.type}
          min={number && x.type !== 'signed' ? 0 : undefined}
          step={number ? (x.type === 'integer' ? 1 : 0.01) : undefined}
          maxLength={x.type === 'code' ? 48 : 180}
        />
      )}
    </label>
  )
}
export function CommandForm({
  kind,
  form,
  detail,
  done,
  stale,
}: {
  kind: string
  form: Form
  detail?: Detail
  done?: (s: string) => void
  stale: boolean
}) {
  const { save, busy, notify } = useApp()
  const [suggested] = useState(() =>
    ['mail', 'channels'].includes(kind)
      ? kind.slice(0, 2).toUpperCase() + '-' + crypto.randomUUID().slice(0, 6).toUpperCase()
      : '',
  )
  const [intent, set] = useState<{ token: string; data: string }>()
  const [loading, wait] = useState(false)
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const raw = new FormData(e.currentTarget)
        wait(true)
        try {
          const values: Record<string, string> = {}
          for (const field of form.fields) {
            const v = raw.get(field.name)
            if (typeof v === 'string') values[field.name] = v
            else if (v?.size) {
              if (v.size > 375000) throw Error('Choose a file up to 375 KB.')
              const bytes = new Uint8Array(await v.arrayBuffer())
              let binary = ''
              for (let i = 0; i < bytes.length; i += 16384)
                binary += String.fromCharCode(...bytes.subarray(i, i + 16384))
              values[field.name] = btoa(binary)
            }
          }
          const code = detail?.code ?? String(raw.get('_code'))
          const data = JSON.stringify({ values, code })
          const token = intent?.data === data ? intent.token : crypto.randomUUID()
          set({ token, data })
          const response = await save(
            'company',
            { kind, code, action: form.id, version: detail?.version ?? 0, token, values },
            'Saved',
          )
          if (response) done?.(response.code)
        } catch (e) {
          notify((e as Error).message, true)
        } finally {
          wait(false)
        }
      }}
    >
      <div className="formgrid">
        {!detail && (
          <label>
            Record code
            <input
              required
              name="_code"
              defaultValue={suggested}
              maxLength={48}
              pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]*"
              placeholder="Example ABC-001"
            />
          </label>
        )}
        {form.fields.map((x) => (
          <Input field={x} key={x.name} />
        ))}
      </div>
      <div>
        <button className="btn primary" disabled={busy || stale || loading}>
          {form.label}
        </button>
      </div>
    </form>
  )
}
