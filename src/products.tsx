import { canRepresent } from '../shared/participation'
import { useRows } from './data'
import { useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Plus,
  Laptop,
  AppWindow,
  KeyRound,
  Monitor,
  Mail,
  IdCard,
  Smartphone,
  Armchair,
  FolderPlus,
  ShoppingBag,
} from 'lucide-react'
import { areas, catalog } from '../shared/catalog'
import { money } from '../shared/logic'
import { useApp, Modal, Heading, Filter, AreaIcon, Empty, Select, State, fmt } from './common'
import { Favorite } from './shell'
export function Directory() {
  const { schemas, counts, user, open, settings } = useApp()
  const [q, set] = useState(''),
    [focus, filter] = useState('')
  const visible = schemas.filter(
    (s) =>
      (!focus || s.area === focus || (focus === 'Favorites' && settings.favorites.includes(s.key))) &&
      [s.label, s.area, s.prefix, s.key].join(' ').toLowerCase().includes(q.toLowerCase()),
  )
  return (
    <>
      <Heading title="Model library" sub={schemas.length + ' record types in your workspace'}>
        {user.role === 'admin' && (
          <button className="btn primary" onClick={() => open({ type: 'schema' })}>
            <Plus />
            New model
          </button>
        )}
      </Heading>
      <div className="toolbar">
        <Filter hint="Search models…" value={q} change={set} />
        <Select
          value={focus}
          label="Product family"
          placeholder="All families"
          onChange={filter}
          options={['Favorites', ...areas]}
        />
      </div>
      <div className="directory">
        {areas.map((area) => {
          const tables = visible.filter((s) => s.area === area)
          return tables.length ? (
            <section className="card pad" key={area}>
              <h2 className="row">
                <AreaIcon area={area} />
                {area}
              </h2>
              {tables.map((s) => (
                <div className="appitem" key={s.key}>
                  <a href={'#table/' + s.key}>
                    {s.label}
                    <span>{counts[s.key]?.open || 0}</span>
                  </a>
                  <Favorite id={s.key} />
                </div>
              ))}
            </section>
          ) : null
        })}
      </div>
      {!visible.length && <Empty>No matching models</Empty>}
    </>
  )
}
const productIcons = [
  Laptop,
  AppWindow,
  KeyRound,
  Monitor,
  Mail,
  IdCard,
  Smartphone,
  Armchair,
  FolderPlus,
]
export function Catalog() {
  const { open, create } = useApp()
  const [q, set] = useState(''),
    [category, filter] = useState('All')
  const cards = catalog.filter(
    (c) =>
      (category === 'All' || c.category === category) &&
      (c.name + ' ' + c.summary).toLowerCase().includes(q.toLowerCase()),
  )
  return (
    <>
      <Heading title="Service catalog" sub="Request equipment, software and workplace services.">
        <a className="btn" href="#requests">
          My requests
          <ChevronRight />
        </a>
        <button className="btn primary" onClick={() => create('incident')}>
          Report an issue
        </button>
      </Heading>
      <div className="toolbar wrap">
        <Filter hint="Search services…" value={q} change={set} />
        <div className="switch">
          {['All', 'Hardware', 'Software', 'Access', 'Workplace'].map((k) => (
            <button key={k} className={k === category ? 'on' : ''} onClick={() => filter(k)}>
              {k}
            </button>
          ))}
        </div>
      </div>
      <div className="gridcards">
        {cards.map((c) => {
          const Icon = productIcons[catalog.indexOf(c)]
          return (
            <button
              key={c.name}
              className="card product"
              onClick={() => open({ type: 'order', id: c.name })}
            >
              <div className="between">
                <span className="tile">
                  <Icon />
                </span>
                <small>{c.category}</small>
              </div>
              <h2>{c.name}</h2>
              <p>{c.summary}</p>
              <div className="between">
                <b>{c.cost ? money(c.cost) : 'No charge'}</b>
                <span className="link">
                  Request <ArrowRight size={15} />
                </span>
              </div>
            </button>
          )
        })}
      </div>
      {!cards.length && <Empty>No matching services</Empty>}
    </>
  )
}
export function Order({ name }: { name: string }) {
  const c = catalog.find((c) => c.name === name)!
  const { user, save, show, close, busy } = useApp()
  const [recipient, assign] = useState(user.name)
  const eligible = (user.delegations || [])
    .filter((d) => canRepresent(user, d.person, 'catalog'))
    .map((d) => d.person)
  const [option, set] = useState(c.options[1] || ''),
    [details, note] = useState(''),
    [quantity, qty] = useState('1')
  return (
    <Modal title={name}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const r = await save(
            'orders',
            { name, option, details, quantity: +quantity, requestedFor: recipient },
            'Request submitted',
          )
          if (r) {
            close()
            show(r)
          }
        }}
      >
        <div className="modalbody stack">
          <p>{c.summary}</p>
          {!!eligible.length && (
            <label>
              Requested for
              <Select value={recipient} onChange={assign} options={[user.name, ...eligible]} />
            </label>
          )}
          <label>
            {c.options[0]}
            {c.options.length === 1 ? (
              <input value={option} required onChange={(e) => set(e.target.value)} />
            ) : (
              <Select value={option} onChange={set} options={c.options.slice(1)} />
            )}
          </label>
          <label>
            Quantity
            <input
              type="number"
              value={quantity}
              min={1}
              max={20}
              required
              onChange={(e) => qty(e.target.value)}
            />
          </label>
          <label>
            Business justification
            <textarea
              value={details}
              onChange={(e) => note(e.target.value)}
              placeholder="What do you need this for?"
            />
          </label>
          <div className="notice stack">
            <div className="between">
              Requested for<b>{recipient}</b>
            </div>
            <div className="between">
              Estimated total<b>{money(c.cost * Number(quantity))}</b>
            </div>
            Approval is required before fulfillment.
          </div>
        </div>
        <div className="modalfoot">
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            <ShoppingBag />
            Submit request
          </button>
        </div>
      </form>
    </Modal>
  )
}
export function Knowledge() {
  const { byKey, show, create, user } = useApp()
  const [q, set] = useState(''),
    [category, filter] = useState('')
  const [page, turn] = useState(0)
  const results = useRows(
    {
      table: 'knowledge',
      q,
      field: 'Category',
      value: category,
      limit: '24',
      offset: String(page * 24),
    },
    100,
  )
  const rows = results?.rows || []
  return (
    <>
      <Heading title="Knowledge" sub="Find answers and share team expertise.">
        {user.role !== 'employee' && (
          <button className="btn primary" onClick={() => create('knowledge')}>
            <Plus />
            New article
          </button>
        )}
      </Heading>
      <div className="toolbar">
        <Filter
          value={q}
          change={(v) => {
            set(v)
            turn(0)
          }}
          hint="Search articles…"
        />
        <Select
          value={category}
          label="Category"
          onChange={(v) => {
            filter(v)
            turn(0)
          }}
          placeholder="All categories"
          options={byKey.knowledge.fields.find((f) => f.label === 'Category')?.options || []}
        />
      </div>
      <div className="gridcards">
        {rows.map((r) => (
          <button key={r.id} className="card product" onClick={() => show(r)}>
            <div className="between">
              <span className="row">
                <BookOpen size={18} />
                {r.fields.Category}
              </span>
              <State r={r} />
            </div>
            <h2>{r.title}</h2>
            <p>
              {r.description.slice(0, 115)}
              {r.description.length > 115 ? '…' : ''}
            </p>
            <small>
              {r.id} · Updated {fmt(r.updated)}
            </small>
          </button>
        ))}
      </div>
      {!rows.length && <Empty>No articles found</Empty>}
      {results && results.total > 24 && (
        <div className="pager">
          <button className="btn" disabled={!page} onClick={() => turn(page - 1)}>
            Previous
          </button>
          <button
            disabled={(page + 1) * 24 >= results.total}
            className="btn"
            onClick={() => turn(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  )
}
