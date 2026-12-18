import { CalendarExport, PendingVisit } from './visits'
import { ProtectedNote } from './sealed'
import { extractFields } from '../shared/extract'
import { Connections } from './analysis'
import { StageHint } from './guides'
import {
  participantActions,
  actions as participantLabels,
  serviceFor,
  requesterLabel,
  isExternal,
  hasDuty,
} from '../shared/participation'
import type { ActionKey } from '../shared/participation'
import { assignable } from '../shared/model'
import { amount as purchaseTotal } from '../shared/business'
import { money } from '../shared/logic'
import { Feedback } from './employee'
import { Movements, Readings } from './integrations'
import { Lookup, useRows, useResource } from './data'
import { blocker, childBlocker } from '../shared/business'
import { useState } from 'react'
import {
  ArrowRight,
  Check,
  Link2,
  Paperclip,
  Plus,
  Download,
  Pencil,
  Network,
  Sparkles,
  UserPlus,
} from 'lucide-react'
import { groups, priorities, next, mayWork, canApprove, textOf } from '../shared/model'
import type { Item, Schema, Draft, Entry } from '../shared/model'
import { metrics, impact, derivePriority } from '../shared/logic'
import {
  useApp,
  Modal,
  State,
  Priority,
  Select,
  api,
  stamp,
  elapsed,
  SLA,
  Related,
  Empty,
  download,
  Avatar,
  singular,
} from './common'
function DecisionSummary({ record }: { record: Item }) {
  const data = useResource<Awaited<ReturnType<typeof import('../server/approval').approvalBrief>>>(
    'approval/' + record.id,
  )
  const brief = data?.data
  if (!brief || brief.version !== record.version) return null
  return (
    <details className="decisionNote">
      <summary>Approval summary</summary>
      <p>{brief.summary}</p>
      <p>{brief.history}</p>
      {brief.flags.map((f) => (
        <p className="breach" key={f}>
          {f}
        </p>
      ))}
    </details>
  )
}
function Computed({ table, fields }: { table: string; fields: Item['fields'] }) {
  const values = Object.entries(metrics({ table, fields }))
  return values.length ? (
    <div className="notice">
      {values.map(([k, v]) => (
        <div className="between" key={k}>
          {k}
          <b>{v}</b>
        </div>
      ))}
    </div>
  ) : null
}
export function RecordEditor({
  schema: s,
  draft = {},
  record: r,
  cancel,
}: {
  schema: Schema
  draft?: Draft
  record?: Item
  cancel?: () => void
}) {
  const { directory: people, user, save, close, show, items, busy } = useApp()
  const staff = mayWork(s, user)
  const [input, set] = useState<Required<Draft>>({
    title: '',
    description: '',
    priority: 3,
    group: s.group,
    requester: user.name,
    owner: '',
    related: [],
    parent: '',
    fields: {
      ...(s.key === 'change' ? { Type: 'Normal' } : {}),
      ...(s.key === 'journey' ? { Event: 'Onboarding' } : {}),
    },
    ...draft,
    ...(r
      ? {
          title: r.title,
          description: r.description,
          priority: r.priority,
          group: r.group,
          requester: r.requester,
          owner: r.owner,
          parent: r.parent,
          related: r.related,
          fields: r.fields,
        }
      : {}),
  })
  const [source, setSource] = useState('')
  const proposals = extractFields(source, s.fields, input.fields)
  const delegates =
    user.delegations?.filter((d) => d.services.includes(serviceFor(s.key)!)).map((d) => d.person) || []
  const [ref, link] = useState('')
  const [baseVersion] = useState(r?.version)
  const fromQuote = s.key === 'order' && !!(r?.buyer || (!r && draft.parent?.startsWith('QTE')))
  const locked =
    !!r &&
    !!s.gate &&
    (r.approval === 'Approved' ||
      (r.approval === 'Pending' && (user.managed || s.key === 'supplier_update')))
  const priority = s.key === 'incident' ? derivePriority(input.fields) : undefined
  const setField = (key: string, v: string) => set({ ...input, fields: { ...input.fields, [key]: v } })
  const parentKey = s.key === 'request_item' ? 'request' : s.key === 'catalog_task' ? 'request_item' : ''
  async function submit() {
    if (r) {
      const patch = Object.fromEntries(
        Object.entries(input).filter(
          ([k, v]) => k !== 'parent' && JSON.stringify(r[k as keyof Item]) !== JSON.stringify(v),
        ),
      )
      if (await save('records/' + r.id, { version: baseVersion, patch }, 'Changes saved', 'PATCH'))
        cancel?.()
    } else {
      const result = await save('records/' + s.key, input, 'Record created')
      if (result) {
        close()
        show(result)
      }
    }
  }
  return (
    <Modal drawer wide title={r ? 'Edit ' + r.id : 'New ' + singular(s.label).toLowerCase()}>
      <form
        className="flexform"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="modalbody stack">
          <label>
            {s.kind === 'article' ? 'Article title' : 'Short description'} *
            <input
              autoFocus
              required
              maxLength={180}
              value={input.title}
              disabled={locked}
              onChange={(e) => set({ ...input, title: e.target.value })}
              placeholder={'Describe the ' + singular(s.label).toLowerCase()}
            />
          </label>
          <label>
            {s.kind === 'article' ? 'Article content' : 'Description'}
            <textarea
              disabled={locked}
              rows={s.kind === 'article' ? 9 : 4}
              value={input.description}
              onChange={(e) => set({ ...input, description: e.target.value })}
            />
          </label>
          {staff && !r && !fromQuote && s.fields.some((f) => !f.ref) && (
            <details className="decisionNote">
              <summary>Fill details from text</summary>
              <p>
                Paste one field per line, such as “{s.fields.find((f) => !f.ref)?.label}: value”. Review
                the matches before applying them. The source text stays on this device.
              </p>
              <label>
                Source text
                <textarea
                  rows={4}
                  maxLength={24000}
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                />
              </label>
              {!!source && (
                <small>
                  Only unambiguous matches for empty fields are shown. Enter linked records manually.
                </small>
              )}
              {proposals.map((x) => (
                <p key={x.label} style={{ overflowWrap: 'anywhere' }}>
                  Line {x.line} · <b>{x.label}</b> · {x.proposed}
                </p>
              ))}
              {proposals.length > 0 ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    set({
                      ...input,
                      fields: {
                        ...input.fields,
                        ...Object.fromEntries(proposals.map((x) => [x.label, x.proposed])),
                      },
                    })
                    setSource('')
                  }}
                >
                  Apply {proposals.length} {proposals.length === 1 ? 'match' : 'matches'}
                </button>
              ) : (
                source && <p>No new field matches.</p>
              )}
            </details>
          )}
          {parentKey && !r && (
            <label>
              Parent *
              <Lookup
                required
                value={input.parent}
                onChange={(parent) => set({ ...input, parent })}
                placeholder="Select parent"
                table={parentKey}
                openOnly
              />
            </label>
          )}
          {!r && !staff && delegates.length > 0 && (
            <label>
              {s.key === 'hr_case' ? 'About employee' : requesterLabel(s.key)}
              <Select
                options={[user.name, ...delegates]}
                value={s.key === 'hr_case' ? input.fields.Employee || user.name : input.requester}
                onChange={(value) =>
                  s.key === 'hr_case' ? setField('Employee', value) : set({ ...input, requester: value })
                }
              />
              {s.key === 'hr_case' && (
                <small>The case is opened for you. Naming a colleague does not give them access.</small>
              )}
            </label>
          )}
          {staff && (
            <div className="formgrid">
              <label>
                Assignment group
                <Select
                  options={groups}
                  value={input.group}
                  onChange={(group) => set({ ...input, group })}
                />
              </label>
              <label>
                {s.key === 'asset' ? 'Asset record owner' : 'Assigned to'}
                <Select
                  retainMissing
                  placeholder="Unassigned"
                  options={people.filter((p) => assignable(s, p)).map((p) => p.name)}
                  value={input.owner}
                  onChange={(owner) => set({ ...input, owner })}
                />
              </label>
              <label>
                {requesterLabel(s.key)}
                <Select
                  retainMissing
                  disabled={
                    locked ||
                    fromQuote ||
                    !!r?.delegatedBy ||
                    !!r?.buyer ||
                    (!!r && s.key === 'case' && people.some((p) => p.name === r.requester && p.external))
                  }
                  options={people
                    .filter(
                      (p) =>
                        !p.external ||
                        s.key === 'case' ||
                        (s.key === 'quote' && p.external.purchasing) ||
                        p.name === input.requester,
                    )
                    .map((p) => p.name)}
                  value={input.requester}
                  onChange={(requester) => set({ ...input, requester })}
                />
              </label>
              <label>
                Priority{priority ? ' (calculated)' : ''}
                <Select
                  disabled={!!priority}
                  options={priorities.map((p, i) => [String(i + 1), p])}
                  value={String(priority || input.priority)}
                  onChange={(v) => set({ ...input, priority: +v })}
                />
              </label>
            </div>
          )}
          {s.fields.length > 0 && (
            <>
              <hr />
              <h3>{singular(s.label)} details</h3>
              <StageHint schema={s} state={r?.state || s.states[0]} fields={input.fields} />
              <div className="formgrid">
                {s.fields
                  .filter(
                    (f) => !isExternal(user) || s.key === 'supplier_update' || f.label === 'Product',
                  )
                  .map((f) => {
                    const v = input.fields[f.label] || '',
                      update = (value: string) => setField(f.label, value)
                    const props = {
                      value: v,
                      required: f.required,
                      disabled:
                        locked ||
                        (fromQuote && ['Account', 'Product', 'Quantity', 'Amount'].includes(f.label)) ||
                        (r?.buyer && f.label === 'Account') ||
                        (r?.table === 'stock' && f.label === 'On hand') ||
                        (r?.table === 'change' && r.state !== 'New' && f.label === 'Type'),
                    }
                    return (
                      <label key={f.label} className={f.type === 'textarea' ? 'full' : ''}>
                        {s.key === 'asset' && f.label === 'Assigned to' ? 'Device holder' : f.label}
                        {f.required ? ' *' : ''}
                        {s.key === 'asset' && f.label === 'Assigned to' ? (
                          <>
                            <input
                              {...props}
                              list="holders"
                              placeholder="Internal account name"
                              onChange={(e) => update(e.target.value)}
                            />
                            <datalist id="holders">
                              {people
                                .filter((p) => !p.external)
                                .map((p) => (
                                  <option value={p.name} key={p.name} />
                                ))}
                            </datalist>
                          </>
                        ) : f.type === 'textarea' ? (
                          <textarea rows={3} {...props} onChange={(e) => update(e.target.value)} />
                        ) : f.ref ? (
                          <Lookup {...props} table={f.ref} placeholder="Select…" onChange={update} />
                        ) : f.options ? (
                          <Select
                            {...props}
                            options={f.options}
                            placeholder="Select…"
                            onChange={update}
                          />
                        ) : (
                          <input
                            {...props}
                            type={f.type === 'money' ? 'number' : f.type}
                            step="any"
                            onChange={(e) => update(e.target.value)}
                          />
                        )}
                      </label>
                    )
                  })}
              </div>
              <Computed table={s.key} fields={input.fields} />
            </>
          )}
          {staff && (
            <>
              <hr />
              <h3>{s.key === 'ci' ? 'Depends on' : 'Related records'}</h3>
              {input.related.map((id) => (
                <div key={id} className="between">
                  <span>
                    {id} · {items.find((a) => a.id === id)?.title}
                  </span>
                  <button
                    className="link"
                    type="button"
                    onClick={() => set({ ...input, related: input.related.filter((k) => k !== id) })}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <div className="row">
                <Lookup
                  value={ref}
                  placeholder="Select a record to link"
                  table={s.key === 'ci' ? 'ci' : undefined}
                  exclude={[r?.id || '', ...input.related]}
                  onChange={link}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={!ref}
                  onClick={() => {
                    set({ ...input, related: [...input.related, ref] })
                    link('')
                  }}
                >
                  <Link2 />
                  Link
                </button>
              </div>
            </>
          )}
        </div>
        <div className="modalfoot">
          <button type="button" className="btn" onClick={cancel || close}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {r ? 'Save changes' : 'Create record'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
function Journal({ events }: { events: Entry[] }) {
  const { notify } = useApp()
  async function file(e: Entry) {
    try {
      download(e.text, (await api('files/' + e.file)).file, 'application/octet-stream')
    } catch (e: any) {
      notify(e.message, true)
    }
  }
  return (
    <div className="journal">
      {events.map((e) => (
        <div key={e.id}>
          <Avatar name={e.actor} />
          <div className="grow">
            <div className="between">
              <b>{e.actor}</b>
              <small title={stamp(e.at)}>{elapsed(e.at)}</small>
            </div>
            <small>
              {e.kind}
              {e.internal ? ' · Internal' : ''}
            </small>
            {e.file ? (
              <button className="link" onClick={() => file(e)}>
                <Download size={15} />
                {e.text}
              </button>
            ) : (
              <p>{e.text}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
function Assistance({ r }: { r: Item }) {
  const { model, notify, byKey } = useApp()
  const items = useRows({ models: 'knowledge,' + r.table, status: 'closed', limit: '100' })?.rows || []
  const [summary, set] = useState('')
  const terms = new Set((r.title + ' ' + r.description).toLowerCase().match(/\w{4,}/g))
  const related = items
    .filter(
      (a) =>
        (a.table === 'knowledge' && a.state === 'Published') ||
        (a.table === r.table && a.ended && a.resolution),
    )
    .map((a) => ({ a, n: Array.from(terms).filter((k) => textOf(a).includes(k)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 4)
  return (
    <div className="stack">
      <h3>Handoff summary</h3>
      <div className="notice">
        {r.id} · {r.title} was reported by {r.requester} on {stamp(r.created)}. {r.owner || r.group} owns
        this {priorities[r.priority - 1].toLowerCase()} priority record. Current state is{' '}
        {r.state.toLowerCase()}.{' '}
        {r.approval === 'Pending'
          ? 'Waiting for approval.'
          : r.ended
            ? r.resolution
            : 'Next steps include ' + next(byKey[r.table], r).join(' or ').toLowerCase() + '.'}
      </div>
      {model && (
        <>
          <button
            className="btn"
            disabled={summary === 'Generating…'}
            onClick={async () => {
              set('Generating…')
              try {
                set((await api('assist/' + r.id, {})).summary)
              } catch (e: any) {
                notify(e.message, true)
                set('')
              }
            }}
          >
            <Sparkles />
            Summarize with local model
          </button>
          <p>{summary}</p>
        </>
      )}
      <h3>Matching articles and resolutions</h3>
      <small>Ranked by shared terms in this record</small>
      {related.map(({ a }) => (
        <Related r={a} key={a.id} />
      ))}
      {!related.length && <Empty>No related material</Empty>}
    </div>
  )
}
export function RecordView({ id }: { id: string }) {
  const {
    visits,
    queueVisit,
    user,
    byKey,
    save,
    notify,
    create,
    show,
    busy: saving,
    close,
    go,
  } = useApp()
  const resource = useResource<{
    independent: boolean
    current: Item
    related: Item[]
    more: boolean
    events: Entry[]
    versions: Item[]
  }>('records/' + id + '/detail')
  const busy = saving || resource?.refreshing
  const data = resource?.data
  const r = data?.current,
    items = data?.related || []
  const [tab, setTab] = useState('Details'),
    [edit, editing] = useState(false)
  const journal = data || { events: [], versions: [] }
  const [note, type] = useState(''),
    [linkFallback, share] = useState(''),
    [internal, privateNote] = useState(false),
    [extra, setExtra] = useState({ parts: '', hours: '', reference: '' }),
    [target, ask] = useState(''),
    [reason, explain] = useState('')
  if (!r)
    return (
      <Modal title="Record">
        <Empty>{resource?.error || 'Opening record…'}</Empty>
      </Modal>
    )
  const s = byKey[r.table],
    staff = mayWork(s, user)
  if (edit) return <RecordEditor schema={s} record={r} cancel={() => editing(false)} />
  const refs = items.filter(
    (a) =>
      a.id !== id &&
      (a.parent === id ||
        a.id === r.parent ||
        a.related.includes(id) ||
        r.related.includes(a.id) ||
        Object.values(r.fields).includes(a.id) ||
        Object.values(a.fields).includes(id)),
  )
  const responses = participantActions(r, user)
  const selected = responses.find((a) => participantLabels[a] === target)
  const outside = isExternal(user)
  const supplier = user.external?.kind === 'supplier'
  const referenceOnly = !staff && hasDuty(user, 'payables') && ['purchase', 'supplier'].includes(r.table)
  const steps =
    hasDuty(user, 'dispatcher') && r.table === 'visit' && r.state !== 'Pending' ? [] : next(s, r)
  const depends = impact(items, id)
  const details = [
    ...(!outside
      ? [
          ['Assignment group', r.group],
          [s.key === 'asset' ? 'Asset record owner' : 'Assigned to', r.owner || 'Unassigned'],
        ]
      : []),
    ...(!supplier ? [[requesterLabel(r.table), r.requester]] : []),
    ...(!outside && r.openedBy && r.openedBy !== r.requester ? [['Submitted by', r.openedBy]] : []),
    ...(r.acknowledged ? [['Supplier confirmed', stamp(r.acknowledged)]] : []),
    ...(r.invoice ? [['Invoice', r.invoice]] : []),
    ['Created', stamp(r.created)],
    ...Object.entries(r.fields).filter(([k, v]) => v && !(k === 'Requested for' && v === r.requester)),
  ]
  const tabs = [
    'Details',
    ...(staff && s.key === 'stock' ? ['Movements'] : []),
    ...(staff && s.key === 'monitor' ? ['Readings'] : []),
    ...((!outside || s.key === 'case') && !referenceOnly ? ['Activity'] : []),
    ...(!outside || refs.length ? ['Related (' + refs.length + ')'] : []),
    ...(staff ? ['History', 'Assist', 'Connections', 'Protected'] : []),
  ]
  async function update(data: object) {
    if (busy) return
    const result = await save(
      'records/' + id,
      { version: r!.version, ...data },
      'Record updated',
      'PATCH',
    )
    if (result) {
      ask('')
      explain('')
      if ('note' in data && !target) {
        type('')
        privateNote(false)
      }
    }
  }
  async function attach(file: File) {
    if (file.size > 2 * 1024 * 1024) return notify('Attachments are limited to 2 MB.', true)
    const reader = new FileReader()
    reader.onload = () =>
      save(
        'records/' + id + '/files',
        { name: file.name, data: String(reader.result).split(',')[1] },
        'File attached',
      )
    reader.readAsDataURL(file)
  }
  function follow(key: string) {
    const reason = childBlocker(r!, key, items)
    if (reason) return notify(reason, true)
    const target = byKey[key]
    const fields: Item['fields'] = {}
    for (const f of target.fields) {
      if (f.ref === r!.table) fields[f.label] = id
      else if (r!.fields[f.label] && (!f.options || f.options.includes(r!.fields[f.label])))
        fields[f.label] = r!.fields[f.label]
    }
    if (key === 'dispute_appeal' && r!.table === 'dispute') fields['Original dispute'] = id
    if (key === 'quote' && r!.table === 'agreement') {
      fields.Quantity = r!.fields['Committed units']
      fields.Expires = r!.fields.End
    }
    if (key === 'order' && r!.table === 'quote') fields.Amount = String(purchaseTotal(r!))
    if (key === 'invoice' && r!.table === 'purchase')
      fields.Amount = String(Number(r!.fields.Quantity || 0) * Number(r!.fields['Unit price'] || 0))
    create(key, {
      title: r!.title,
      description: key === 'knowledge' ? r!.resolution : r!.description,
      priority: r!.priority,
      requester: r!.requester,
      parent: id,
      fields,
    })
  }
  const actions =
    r.approval === 'Pending'
      ? canApprove(s, user) && data?.independent !== false
        ? ['Approve', 'Reject']
        : []
      : steps
  return (
    <Modal
      drawer
      wide
      title={s.label + ' / ' + id}
      extra={
        staff &&
        !r.ended && (
          <button className="btn thin" disabled={busy} onClick={() => editing(true)}>
            <Pencil />
            Edit
          </button>
        )
      }
    >
      <div className="modalbody stack">
        <h2 className="recordtitle">{r.title}</h2>
        {r.approval === 'Pending' && canApprove(s, user) && <DecisionSummary record={r} />}
        {r.approval === 'Pending' && data?.independent === false && (
          <p className="notice">This approval needs an independent reviewer.</p>
        )}
        <div className="row wrap">
          <button
            type="button"
            className="link"
            onClick={async () => {
              const href = new URL('#record/' + id, location.href).href
              try {
                await navigator.clipboard.writeText(href)
                notify('Record link copied')
              } catch {
                share(href)
              }
            }}
          >
            <Link2 size={15} />
            Copy link
          </button>
          <a className="link" href={'#agent?record=' + encodeURIComponent(id)}>
            Ask agent ↗
          </a>
          <State r={r} />
          {!outside && <Priority n={r.priority} />}
          {!!r.due && <SLA r={r} />}
          {staff && !r.ended && r.owner !== user.name && (
            <button
              className="link right"
              disabled={busy}
              onClick={() => update({ patch: { owner: user.name } })}
            >
              <UserPlus size={15} />
              Assign to me
            </button>
          )}
        </div>
        {r.timer && (
          <details>
            <summary>
              Service hours · {r.timer.calendar.zone} · v{r.timer.version}
            </summary>
            <p>
              Weekdays {r.timer.calendar.startHour}:00 – {r.timer.calendar.endHour}:00 · Deadline in your
              time zone {stamp(r.due)}
            </p>
            {r.timer.calendar.holidays.length > 0 && (
              <p>Excluded dates · {r.timer.calendar.holidays.join(', ')}</p>
            )}
            {r.timer.holds.map((h, i) => (
              <p key={i}>
                {h.reason} · {stamp(h.start)} –{' '}
                {h.end ? stamp(h.end) : r.ended ? 'clock stopped' : 'paused'}
              </p>
            ))}
          </details>
        )}
        {linkFallback && (
          <label>
            Record link
            <input autoFocus readOnly value={linkFallback} onFocus={(e) => e.target.select()} />
          </label>
        )}
        <div className="lifecycle">
          {(s.states.includes(r.state) ? s.states : [...s.states, r.state]).map((state, i) => (
            <span
              key={state}
              className={r.state === state ? 'here' : i < s.states.indexOf(r.state) ? 'passed' : ''}
            >
              {state}
            </span>
          ))}
        </div>
        <div className="tabs wideTabs">
          {tabs.map((t) => (
            <button
              disabled={busy}
              key={t}
              className={tab.split(' ')[0] === t.split(' ')[0] ? 'on' : ''}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === 'Protected' && staff ? (
          <ProtectedNote id={id} />
        ) : tab === 'Connections' ? (
          <Connections id={id} table={s.key} />
        ) : tab === 'Movements' ? (
          <Movements record={r} />
        ) : tab === 'Readings' ? (
          <Readings record={r} />
        ) : tab === 'Details' ? (
          <>
            {staff && <StageHint schema={s} state={r.state} fields={r.fields} />}
            {r.description && <p className="prose">{r.description}</p>}
            {r.table === 'knowledge' && r.state === 'Published' && <Feedback id={r.id} />}
            {r.resolution && <div className="notice">Resolution · {r.resolution}</div>}
            <div className="details">
              {details.map(([k, v]) => {
                const ref = items.find((a) => a.id === v)
                return (
                  <div key={k}>
                    <small>{s.key === 'asset' && k === 'Assigned to' ? 'Device holder' : k}</small>
                    {ref ? (
                      <button className="link" onClick={() => show(ref)}>
                        {ref.id} · {ref.title}
                      </button>
                    ) : (
                      <div>{v}</div>
                    )}
                  </div>
                )
              })}
            </div>
            {(staff || (r.table === 'visit' && r.owner === user.name)) && <CalendarExport record={r} />}
            <Computed table={s.key} fields={r.fields} />
            {['ci', 'service'].includes(s.key) && (
              <>
                <h3 className="row">
                  <Network size={17} />
                  Downstream impact{' '}
                  <button className="link right" onClick={() => go('map/' + id)}>
                    Service map
                  </button>
                </h3>
                {depends.map((d) => (
                  <div key={d.id} className="row">
                    <small>Level {d.depth}</small>
                    <Related r={items.find((a) => a.id === d.id)!} />
                  </div>
                ))}
                {!depends.length && <small>No dependent items</small>}
              </>
            )}
            {refs.length > 0 && (
              <>
                <h3>Related work</h3>
                {refs.slice(0, 4).map((a) => (
                  <Related key={a.id} r={a} />
                ))}
              </>
            )}
            {staff && s.links.length > 0 && (
              <div className="row wrap">
                {s.links
                  .filter((k) => mayWork(byKey[k], user) && !childBlocker(r, k, items))
                  .map((k) => (
                    <button key={k} className="btn thin" onClick={() => follow(k)}>
                      <Plus />
                      {singular(byKey[k].label)}
                    </button>
                  ))}
              </div>
            )}
            {journal.events.length > 0 && (
              <>
                <hr />
                <h3>Recent activity</h3>
                <Journal events={journal.events.slice(0, 3)} />
              </>
            )}
          </>
        ) : tab === 'Activity' ? (
          <>
            <textarea
              disabled={busy}
              value={note}
              placeholder={internal ? 'Add an internal work note…' : 'Add a comment…'}
              onChange={(e) => type(e.target.value)}
            />
            <div className="row wrap">
              {staff && (
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={internal}
                    onChange={(e) => privateNote(e.target.checked)}
                  />
                  Internal work note
                </label>
              )}
              <label className="btn thin">
                <Paperclip />
                Attach file
                <input
                  type="file"
                  hidden
                  onChange={(e) => e.target.files?.[0] && attach(e.target.files[0])}
                />
              </label>
              <button
                className="btn primary thin right"
                disabled={!note.trim() || busy}
                onClick={() => update({ note, internal })}
              >
                Post
              </button>
            </div>
            <Journal events={journal.events} />
          </>
        ) : tab === 'History' ? (
          <div className="stack">
            {journal.versions.map((a, i) => {
              const old = journal.versions[i + 1]
              const changes = Object.keys(a).filter(
                (k) =>
                  !['version', 'updated'].includes(k) &&
                  (!old || JSON.stringify(a[k as keyof Item]) !== JSON.stringify(old[k as keyof Item])),
              )
              return (
                <details key={a.version}>
                  <summary>
                    Version {a.version} · {stamp(a.updated)}
                  </summary>
                  <pre>
                    {JSON.stringify(
                      Object.fromEntries(changes.map((k) => [k, a[k as keyof Item]])),
                      null,
                      2,
                    )}
                  </pre>
                </details>
              )
            })}
          </div>
        ) : tab === 'Assist' ? (
          <Assistance r={r} />
        ) : (
          <>
            {refs.map((a) => (
              <Related key={a.id} r={a} />
            ))}
            {data?.more && (
              <a href={'#work?linked=' + id} className="link" onClick={close}>
                Show all links
              </a>
            )}
            {!refs.length && <Empty>No linked records</Empty>}
          </>
        )}
      </div>
      {visits[id] ? (
        <PendingVisit id={id} draft={visits[id]} />
      ) : target ? (
        <form
          className="actionform stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (selected) {
              if (
                !navigator.onLine &&
                (selected === 'travel' || selected === 'arrive' || selected === 'finish')
              ) {
                queueVisit(id, {
                  participate: selected,
                  version: r.version,
                  note: reason,
                  ...(selected === 'finish' ? { parts: extra.parts, hours: Number(extra.hours) } : {}),
                })
                ask('')
                explain('')
                return
              }
              update({
                participate: selected,
                note: reason,
                ...(selected === 'finish'
                  ? { parts: extra.parts, hours: Number(extra.hours) }
                  : selected === 'invoice'
                    ? { reference: extra.reference }
                    : {}),
              })
              return
            }
            update({
              ...(target === 'Cancel record'
                ? { cancel: true }
                : target === 'Approve'
                  ? { decision: 'Approved' }
                  : target === 'Reject'
                    ? { decision: 'Rejected' }
                    : { to: target }),
              note: reason,
            })
          }}
        >
          {selected === 'finish' && (
            <div className="formgrid">
              <label>
                Hours worked
                <input
                  type="number"
                  step="0.01"
                  required
                  min="0.01"
                  max="24"
                  value={extra.hours}
                  onChange={(e) => setExtra({ ...extra, hours: e.target.value })}
                />
              </label>
              <label>
                Parts used
                <input
                  maxLength={250}
                  value={extra.parts}
                  onChange={(e) => setExtra({ ...extra, parts: e.target.value })}
                />
              </label>
            </div>
          )}
          {selected === 'acceptQuote' && (
            <b>
              Confirm {r.fields.Quantity} × {r.fields.Product} for {money(purchaseTotal(r))}
            </b>
          )}
          {selected === 'invoice' && (
            <label>
              Invoice reference · {money(purchaseTotal(r))}
              <input
                required
                maxLength={100}
                value={extra.reference}
                onChange={(e) => setExtra({ ...extra, reference: e.target.value })}
              />
            </label>
          )}
          <label>
            {target} · {target === 'Resolved' || target === 'Closed' ? 'Resolution notes' : 'Comment'}
            <textarea
              autoFocus
              rows={2}
              required={
                (selected &&
                  ['withdraw', 'reply', 'finish', 'decline', 'declineQuote', 'reopen'].includes(
                    selected,
                  )) ||
                ['Cancel record', 'Reject', 'Resolved'].includes(target)
              }
              placeholder={selected ? 'Add a message for the team…' : 'Add context for this decision…'}
              value={reason}
              onChange={(e) => explain(e.target.value)}
            />
          </label>
          <div className="row right">
            <button className="btn" type="button" onClick={() => ask('')}>
              Back
            </button>
            <button disabled={busy} className="btn primary">
              {selected
                ? (
                    {
                      confirmFix: 'Close incident',
                      withdraw: 'Confirm withdrawal',
                      reopen: 'Send to service desk',
                      acceptQuote: 'Confirm acceptance',
                      declineQuote: 'Confirm decline',
                      reply: 'Send reply',
                      decline: 'Send feedback',
                      accept: 'Confirm resolution',
                      acknowledge: 'Confirm receipt of order',
                      invoice: 'Submit invoice',
                      release: 'Release reservation',
                      checkin: 'Confirm check-in',
                      travel: 'Confirm departure',
                      arrive: 'Confirm arrival',
                      finish: 'Save and complete',
                    } as const
                  )[selected]
                : 'Confirm ' + target.toLowerCase()}
            </button>
          </div>
        </form>
      ) : (
        <div className="modalfoot wrap">
          {staff && !r.ended && (
            <button
              disabled={busy}
              className="link subtle"
              style={{ marginRight: 'auto' }}
              onClick={() => {
                explain('')
                ask('Cancel record')
              }}
            >
              Cancel record
            </button>
          )}
          {staff &&
            actions.map((a, i) => (
              <button
                disabled={busy}
                key={a}
                className={'btn ' + (i ? '' : 'primary')}
                onClick={() => {
                  const problem = blocker(r, a, items)
                  if (problem) return notify(problem, true)
                  explain('')
                  ask(a)
                }}
              >
                {a === 'Approve' ? <Check /> : <ArrowRight />}
                {a}
              </button>
            ))}
          {responses.map((a: ActionKey, i) => (
            <button
              key={a}
              className={'btn ' + (i ? '' : 'primary')}
              disabled={busy}
              onClick={() => {
                ask(participantLabels[a])
                explain('')
              }}
            >
              {participantLabels[a]}
            </button>
          ))}
          {(!staff || !actions.length) && (
            <button className="btn" onClick={close}>
              Done
            </button>
          )}
        </div>
      )}
    </Modal>
  )
}
