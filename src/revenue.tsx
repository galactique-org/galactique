import { useState } from 'react'
import { Plus, ArrowRight, Camera } from 'lucide-react'
import { useResource, useData } from './data'
import { Heading, Select, Filter, useApp, stamp, download } from './common'
import { changes, units, bySeller, cents } from '../shared/revenue'
import { mayWork } from '../shared/model'
import type { Forecast } from '../shared/revenue'
import type { Capture, Market, Outlook } from '../shared/revenue'
import { fingerprint } from '../shared/staging'

export function Revenue({ tab = 'leads' }: { tab?: string }) {
  const { create, user } = useApp()
  return (
    <div className="enterprise stack">
      <Heading
        title="Sales pipeline"
        sub="Qualify leads, connect customer relationships and compare monthly forecasts."
      >
        <button className="btn" onClick={() => create('opportunity')}>
          <Plus />
          Opportunity
        </button>
        <button className="btn primary" onClick={() => create('lead')}>
          <Plus />
          Lead
        </button>
      </Heading>
      <div className="tabs">
        {Object.entries({ leads: 'Leads', contacts: 'Contacts', forecast: 'Forecast' }).map(
          ([key, name]) => (
            <a key={key} href={'#revenue/' + key} className={tab === key ? 'on' : ''}>
              {name}
            </a>
          ),
        )}
      </div>
      {tab === 'forecast' ? (
        <Pipeline key={user.name} />
      ) : (
        <Directory key={user.name} contacts={tab === 'contacts'} />
      )}
    </div>
  )
}
function Directory({ contacts }: { contacts: boolean }) {
  const { show, save, busy, create } = useApp()
  const resource = useResource<Market>('revenue')
  const data = resource?.data
  const [filter, set] = useState(''),
    [id, pick] = useState('')
  if (!data) return <p>{resource?.error || 'Loading sales records…'}</p>
  const match = (text: string) => text.toLowerCase().includes(filter.toLowerCase())
  const selected = data.leads.find((l) => l.id === id)
  const visible = data.leads.filter((l) => match([l.title, l.id, ...Object.values(l.fields)].join(' ')))
  if (contacts) {
    const rows = data.contacts.filter((c) => match([c.email, c.name, ...c.accounts].join(' ')))
    return (
      <section className="card pad stack">
        <div className="appLine">
          <h2>Contacts · {rows.length}</h2>
          <Filter value={filter} change={set} hint="Name, email or account ID" />
        </div>
        {!rows.length && <p>No contacts here yet. Convert a qualified lead to create a contact.</p>}
        {rows.map((c) => (
          <div key={c.id} className="appLine">
            <div>
              <strong>{c.name}</strong>
              <p>{c.email}</p>
            </div>
            <div className="chipRow">
              {c.accounts.map((a) => (
                <button key={a} className="link" onClick={() => show(a)}>
                  {data.accounts.find((r) => r.id === a)?.title || a}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
    )
  }
  return (
    <>
      {selected?.state === 'Qualified' && (
        <Convert
          key={selected.id + '-' + selected.version}
          data={data}
          lead={selected}
          close={() => pick('')}
        />
      )}
      <section className="card pad stack">
        <div className="appLine">
          <h2>Open leads · {visible.length}</h2>
          <Filter value={filter} change={set} hint="Search leads…" />
        </div>
        {!visible.length && (
          <p>
            No matching leads.{' '}
            <button className="link" onClick={() => create('lead')}>
              Add a lead
            </button>
          </p>
        )}
        {visible.map((l) => (
          <div key={l.id} className="appLine enterpriseLine">
            <div>
              <button className="link" onClick={() => show(l.id)}>
                {l.title}
              </button>
              <p>{[l.id, l.fields.Company, l.fields.Contact].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="chipRow">
              <span className={'badge ' + (l.state === 'Qualified' ? 'green' : 'blue')}>{l.state}</span>
              <button
                className="btn"
                disabled={busy || resource.refreshing}
                onClick={async () => {
                  if (l.state === 'Qualified') {
                    pick(l.id)
                    document.querySelector('main')?.scrollIntoView()
                    return
                  }
                  const to = l.state === 'New' ? 'Contacted' : 'Qualified'
                  const updated = await save(
                    'records/' + l.id,
                    { version: l.version, to },
                    'Lead updated',
                    'PATCH',
                  )
                  if (updated && to === 'Qualified') pick(l.id)
                }}
              >
                {l.state === 'New'
                  ? 'Mark contacted'
                  : l.state === 'Contacted'
                    ? 'Qualify'
                    : 'Review conversion'}{' '}
                <ArrowRight />
              </button>
            </div>
          </div>
        ))}
      </section>
      {!!data.receipts.length && (
        <section className="card pad stack">
          <h2>Recent conversions</h2>
          {data.receipts.map((r) => (
            <div key={r.lead} className="appLine">
              <div className="chipRow">
                {[r.lead, r.account, r.deal].map(
                  (key) =>
                    key && (
                      <button key={key} className="link" onClick={() => show(key)}>
                        {key}
                      </button>
                    ),
                )}
                {data.contacts.find((c) => c.id === r.contact)?.name}
              </div>
              <small>
                {r.actor} · {stamp(r.at)}
              </small>
            </div>
          ))}
        </section>
      )}
    </>
  )
}

function Convert({
  data,
  lead,
  close,
}: {
  data: Market
  lead: Market['leads'][number]
  close: () => void
}) {
  const { save, show, busy } = useApp()
  const { Contact, Company, Email } = lead.fields
  const known = data.contacts.find((c) => c.email === Email?.trim().toLowerCase())
  const [account, set] = useState(''),
    [deal, toggle] = useState(true)
  const company = data.accounts.find((a) => a.id === account)
  const match = data.accounts.find((a) => a.title.trim().toLowerCase() === Company?.trim().toLowerCase())
  return (
    <form
      className="card pad stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const fields = Object.fromEntries(new FormData(e.currentTarget))
        if (
          await save(
            'revenue',
            {
              action: 'convert',
              id: lead.id,
              version: lead.version,
              contact: known?.id,
              account: company ? { id: company.id, version: company.version } : undefined,
              deal: deal
                ? {
                    title: fields.title,
                    amount: fields.amount,
                    close: fields.close,
                    probability: Number(fields.probability),
                  }
                : undefined,
            },
            'Lead converted',
          )
        )
          close()
      }}
    >
      <div className="appLine">
        <h2>Convert {lead.title}</h2>
        <button className="link" type="button" onClick={close}>
          Dismiss
        </button>
      </div>
      <p>
        {Company} · {Contact} · {Email}{' '}
        <button type="button" className="link" onClick={() => show(lead.id)}>
          Review lead
        </button>
      </p>
      <label>
        Destination account
        <Select
          value={account}
          onChange={set}
          placeholder={
            match ? 'Select an active account' : 'Create and activate ' + (Company || 'a new account')
          }
          required={!!match}
          options={data.accounts.map((a) => [a.id, a.title + ' · ' + a.id])}
        />
      </label>
      {known && (
        <label className="enterpriseCheck">
          <input type="checkbox" required key={known.id + account} />
          Link existing contact {known.name} ({known.email}) to this account
        </label>
      )}
      <label className="enterpriseCheck">
        <input type="checkbox" checked={deal} onChange={(e) => toggle(e.target.checked)} />
        Create a linked opportunity
      </label>
      {deal && (
        <div className="formgrid">
          <label>
            Opportunity name
            <input name="title" required defaultValue={lead.title} />
          </label>
          <label>
            Deal amount
            <input type="number" min="0" step=".01" name="amount" required />
          </label>
          <label>
            Probability (%)
            <input type="number" min={0} max={100} name="probability" defaultValue={25} required />
          </label>
          <label>
            Expected close
            <input type="date" name="close" required />
          </label>
        </div>
      )}
      <div className="chipRow">
        <button className="btn primary" disabled={busy || !Company || !Contact || !Email}>
          Convert and close lead
        </button>
        <span className="muted">
          {Company && Contact && Email
            ? 'The account, contact and lead update together.'
            : 'Complete the company, contact and email first.'}
        </span>
      </div>
    </form>
  )
}

function Pipeline() {
  const { show, busy, save } = useApp()
  const [month, choose] = useState(
      new URLSearchParams(location.hash.split('?')[1]).get('month') ||
        new Date().toISOString().slice(0, 7),
    ),
    [id, pick] = useState(''),
    [label, edit] = useState('')
  const resource = useResource<Outlook>(month ? 'revenue?month=' + month : '')
  const saved = useData<Capture>(id ? 'revenue?capture=' + id : '')
  const data = resource?.data
  const f = data?.forecast
  const delta = f && saved ? changes(saved.forecast, f) : []
  return (
    <>
      <section className="card pad stack">
        <div className="appLine">
          <h2>Monthly forecast</h2>
          <input
            aria-label="Forecast month"
            type="month"
            value={month}
            onChange={(e) => {
              choose(e.target.value)
              pick('')
            }}
          />
        </div>
        <p>
          Grouped by close date in one reporting currency. Weighted pipeline includes open deals only.
          Each deal is rounded to the nearest cent.
        </p>
        {resource?.error && <p role="alert">{resource.error}</p>}
        {f && (
          <>
            <div className="enterpriseStats">
              {(
                [
                  ['Open', f.open],
                  ['Weighted', f.weighted],
                  ['Won', f.won],
                  ['Lost', f.lost],
                ] as const
              ).map(([name, n]) => (
                <div key={name}>
                  <small>{name}</small>
                  <strong>{units(n)}</strong>
                </div>
              ))}
            </div>
            <form
              className="chipRow"
              onSubmit={async (e) => {
                e.preventDefault()
                const result = await save(
                  'revenue',
                  { action: 'capture', label, month, signature: await fingerprint(f) },
                  'Snapshot saved',
                )
                if (result) {
                  pick(result.id)
                  edit('')
                }
              }}
            >
              <input
                aria-label="Snapshot name"
                placeholder="Snapshot name"
                value={label}
                maxLength={100}
                required
                onChange={(e) => edit(e.target.value)}
              />
              <button className="btn" disabled={busy || resource?.refreshing}>
                <Camera />
                Save snapshot
              </button>
              {!!data?.saved.length && (
                <Select
                  label="Compare snapshot"
                  value={id}
                  placeholder="Compare snapshot"
                  onChange={pick}
                  options={data.saved.map((s) => [s.id, s.label + ' · ' + stamp(s.at)])}
                />
              )}
            </form>
          </>
        )}
      </section>
      {f && <Targets key={month} forecast={f} prior={saved?.forecast} />}
      {f && saved && (
        <section className="card pad stack">
          <div className="appLine">
            <h2>
              {saved.label} · {saved.actor}
            </h2>
            <button
              className="link"
              onClick={() => download('forecast-' + month + '.json', JSON.stringify(saved))}
            >
              Export snapshot
            </button>
          </div>
          <p>
            Weighted change · {units(BigInt(f.weighted) - BigInt(saved.forecast.weighted))} ·{' '}
            {delta.length} {delta.length === 1 ? 'deal' : 'deals'} changed
          </p>
          {delta.map((d) => (
            <div key={d.id} className="appLine">
              <button className="link" onClick={() => show(d.id)}>
                {d.title}
              </button>
              <span>{d.reason}</span>
              <strong>{units(d.delta)}</strong>
            </div>
          ))}
        </section>
      )}
      {f && (
        <section className="card pad stack">
          <h2>Opportunities · {f.deals.length}</h2>
          {!f.deals.length && <p>No eligible opportunities close this month.</p>}
          {f.deals.map((d) => (
            <div className="appLine enterpriseLine" key={d.id}>
              <div>
                <button className="link" onClick={() => show(d.id)}>
                  {d.title}
                </button>
                <p>
                  {d.owner || 'Unassigned'} · {d.close}
                </p>
              </div>
              <div className="chipRow">
                <span className="badge blue">{d.state}</span>
                <strong>{units(cents(d.amount))}</strong>
                {d.probability && d.probability + '%'}
              </div>
            </div>
          ))}
          {!!f.omissions.length && (
            <details>
              <summary>Excluded or undated · {f.omissions.length}</summary>
              {f.omissions.map((o) => (
                <p key={o.id}>
                  <button className="link" onClick={() => show(o.id)}>
                    {o.title}
                  </button>{' '}
                  · {o.reason}
                </p>
              ))}
            </details>
          )}
        </section>
      )}
    </>
  )
}
function Targets({ forecast, prior }: { forecast: Forecast; prior?: Forecast }) {
  const { user, directory, byKey, busy, save } = useApp()
  const [seller, select] = useState('')
  const [amount, edit] = useState('')
  const rows = bySeller(forecast)
  const quota = forecast.quotas.find((q) => q.seller === seller)
  const admin = user.role === 'admin'
  if (!rows.length && !admin) return null
  return (
    <section className="card pad stack">
      <h2>Seller targets</h2>
      <p>Attainment uses won amounts only. Each deal counts once under its current owner.</p>
      {rows.length > 0 && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Owner</th>
                <th>Open</th>
                <th>Weighted</th>
                <th>Won</th>
                <th>Target</th>
                <th>Attainment</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const old = prior?.quotas?.find((q) => q.seller === row.seller)
                return (
                  <tr key={row.seller}>
                    <td>{row.seller || 'Unassigned'}</td>
                    <td>{units(row.open)}</td>
                    <td>{units(row.weighted)}</td>
                    <td>{units(row.won)}</td>
                    <td title={row.quota ? row.quota.actor + ' · ' + stamp(row.quota.at) : ''}>
                      {row.quota ? units(row.target) : '—'}
                      {old && old.revision !== row.quota?.revision && (
                        <small> · was {units(cents(old.amount))}</small>
                      )}
                    </td>
                    <td>{row.attainment}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {admin && (
        <form
          className="chipRow"
          onSubmit={async (e) => {
            e.preventDefault()
            if (
              await save(
                'revenue',
                {
                  action: 'quota',
                  month: forecast.month,
                  seller,
                  amount,
                  revision: quota?.revision ?? 0,
                },
                'Monthly target saved',
              )
            )
              edit('')
          }}
        >
          <Select
            required
            label="Target owner"
            placeholder="Select seller"
            value={seller}
            onChange={(s) => {
              select(s)
              edit('')
            }}
            options={directory.filter((p) => mayWork(byKey.opportunity, p)).map((p) => p.name)}
          />
          <input
            aria-label="Monthly target"
            placeholder="Monthly target"
            type="number"
            required
            min=".01"
            step=".01"
            value={amount}
            onChange={(e) => edit(e.target.value)}
          />
          <button className="btn" disabled={busy}>
            {quota ? 'Revise target' : 'Set target'}
          </button>
        </form>
      )}
    </section>
  )
}
