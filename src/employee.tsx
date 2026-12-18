import type { Answers } from '../shared/answers'
import { Agent } from './agent'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  Headset,
  Users,
  ShoppingBag,
  Clock3,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react'
import { catalog } from '../shared/catalog'
import { useRows, useData } from './data'
import { useApp, State, Empty, elapsed, Filter, Heading } from './common'
const requests = 'incident,hr_case,workplace,case,reservation,request,journey,legal,safety,privacy'
const actions = [
  ['incident', 'Report an issue', Headset],
  ['hr_case', 'Ask People Ops', Users],
  ['workplace', 'Get workplace help', Building2],
  ['reservation', 'Reserve a room', CalendarDays],
] as const
export function Employee({ all = false }: { all?: boolean }) {
  const { user, create, show, byKey, open, outstanding } = useApp()
  const [query, search] = useState(''),
    [page, turn] = useState(0),
    [status, filter] = useState('open')
  const size = all ? 15 : 5
  const rows = useRows(
    {
      models: requests,
      queue: 'personal',
      status,
      limit: String(size),
      offset: String(size * page),
      q: all ? query : '',
    },
    all ? 130 : 0,
  )
  const articles = useData<Answers>(
    all ? '' : 'answers?' + new URLSearchParams({ q: query.slice(0, 300), limit: '5' }),
    120,
  )
  useEffect(() => {
    if (rows && page > 0 && !rows.rows.length) turn(Math.max(0, Math.ceil(rows.total / size) - 1))
  }, [rows, page, size])
  const matches = catalog
    .filter((s) =>
      (s.name + ' ' + s.summary + ' ' + s.category).toLowerCase().includes(query.trim().toLowerCase()),
    )
    .slice(0, 4)
  return (
    <div className="employee">
      {all ? (
        <Heading title="My requests" sub="Check progress, see decisions or send an update.">
          <Filter
            value={query}
            change={(v) => {
              search(v)
              turn(0)
            }}
            hint="Search my requests…"
          />
        </Heading>
      ) : (
        <>
          <div className="appLine portalTitle">
            <h1>How can we help, {user.name.split(' ')[0]}?</h1>
            <Filter value={query} change={search} hint="Find a service or answer…" />
          </div>
          <Agent mini />
          <p className="pad">
            <a href="#learn" className="link">
              Learning and updates →
            </a>
          </p>
          {!!user.delegations?.length && (
            <details className="delegateDetails" open>
              <summary>Request on behalf of a colleague</summary>
              {user.delegations.map((d) => (
                <p key={d.person}>
                  <b>{d.person}</b> ·{' '}
                  {d.services.map((s) => (s === 'hr' ? 'HR inquiries' : s)).join(', ')}
                </p>
              ))}
              <p>Choose a recipient in the form. HR inquiries stay between you and the HR team.</p>
            </details>
          )}
          <div className="helpActions">
            {actions.map(([k, name, Icon]) => (
              <button key={k} className="card" onClick={() => create(k)}>
                <Icon size={19} />
                {name}
              </button>
            ))}
          </div>
          <div className="row wrap" style={{ marginBottom: 20 }}>
            {[
              ['legal', 'Ask Legal'],
              ['privacy', 'Make a privacy request'],
              ['safety', 'Report a hazard'],
            ].map(([id, label]) => (
              <button key={id} className="link" onClick={() => create(id)}>
                {label} ↗
              </button>
            ))}
          </div>
        </>
      )}
      <div className={all ? '' : 'helpLayout'}>
        {!all && (
          <div className="designPanels">
            <section className="card pad">
              <div className="appLine">
                <h2 className="row">
                  <ShoppingBag size={18} />
                  {query ? 'Services' : 'Popular services'}
                </h2>
                <a href="#catalog" className="link">
                  View catalog
                </a>
              </div>
              {matches.map((s) => (
                <button
                  className="helpRow"
                  key={s.name}
                  onClick={() => open({ type: 'order', id: s.name })}
                >
                  <div>
                    <b>{s.name}</b>
                    <p>{s.summary}</p>
                  </div>
                  <ArrowRight size={17} />
                </button>
              ))}
              {!matches.length && <Empty>No services found</Empty>}
            </section>
            <section className="card pad">
              <div className="appLine">
                <h2 className="row">
                  <BookOpen size={18} />
                  Answers
                </h2>
                <a href="#knowledge" className="link">
                  Browse knowledge
                </a>
              </div>
              {articles?.rows.map((r) => (
                <button className="helpRow" key={r.id} onClick={() => show(r.id)}>
                  <span>{r.title}</span>
                  <ArrowRight size={17} />
                </button>
              ))}
              {articles && !articles.total && (
                <p className="helpSmall">
                  No answers found.{' '}
                  <button className="link" onClick={() => create('incident', { title: query })}>
                    Ask for help
                  </button>
                </p>
              )}
            </section>
          </div>
        )}
        <section className="card pad requestBox">
          <div className="appLine">
            <h2 className="row">
              <Clock3 size={18} />
              {all ? 'Request history' : 'My requests'}
            </h2>
            {!all && (
              <a href="#requests" className="link">
                See all
              </a>
            )}
          </div>
          <div className="tabs">
            {['Open', 'Completed', 'All'].map((s, i) => (
              <button
                key={s}
                className={status === ['open', 'closed', ''][i] ? 'on' : ''}
                onClick={() => {
                  filter(['open', 'closed', ''][i])
                  turn(0)
                }}
              >
                {s}
              </button>
            ))}
          </div>
          {!!outstanding?.feedback && (
            <a className="link" href="#feedback">
              Rate completed requests ({outstanding.feedback})
            </a>
          )}
          {rows?.rows.map((r) => (
            <button className="helpRow" key={r.id} onClick={() => show(r)}>
              <div>
                <small>
                  {r.id} · {byKey[r.table].label}
                </small>
                <p>
                  <b>{r.title}</b>
                </p>
                <small>
                  {r.group} · {elapsed(r.updated)}
                </small>
              </div>
              <State r={r} />
            </button>
          ))}
          {rows && !rows.total && <Empty>No requests in this view</Empty>}
          {rows && all && rows.total > size && (
            <div className="appLine">
              <button className="btn" disabled={!page} onClick={() => turn(page - 1)}>
                Previous
              </button>
              {page + 1} / {Math.ceil(rows.total / size)}
              <button
                className="btn"
                disabled={size * (page + 1) >= rows.total}
                onClick={() => turn(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
export function Feedback({ id }: { id: string }) {
  const { save, busy } = useApp()
  const path = 'feedback/' + id
  const result = useData<{ yes: number; total: number; mine: boolean | null }>(path)
  return (
    <div className="appLine articleVote">
      <div>
        <b>Was this helpful?</b>
        {result && result.total > 0 && (
          <p>
            {result.yes} of {result.total} readers found this helpful
          </p>
        )}
      </div>
      <div className="row">
        {[true, false].map((value) => (
          <button
            className={'btn ' + (result?.mine === value ? 'tint' : '')}
            key={String(value)}
            disabled={busy}
            aria-pressed={result?.mine === value}
            onClick={() => save(path, { helpful: value }, 'Thanks for your feedback')}
          >
            {value ? <ThumbsUp /> : <ThumbsDown />}
            {value ? 'Yes' : 'No'}
          </button>
        ))}
      </div>
    </div>
  )
}
