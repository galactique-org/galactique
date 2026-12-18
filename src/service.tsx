import { useState } from 'react'
import { Check, Laptop, MessageSquareText, Plus } from 'lucide-react'
import { assetStates, feedbackTopics } from '../shared/service'
import { mayWork } from '../shared/model'
import type { hardware, feedback } from '../server/service'
import { Heading, Empty, Select, Filter, stamp, useApp } from './common'
import { useResource } from './data'

type Equipment = Awaited<ReturnType<typeof hardware>>
type Pulse = Awaited<ReturnType<typeof feedback>>
function Pager({ page, turn, more }: { page: number; turn: (n: number) => void; more: boolean }) {
  if (!page && !more) return null
  return (
    <div className="appLine">
      <button className="btn thin" disabled={!page} onClick={() => turn(page - 1)}>
        Previous
      </button>
      Page {page + 1}
      <button className="btn thin" disabled={!more} onClick={() => turn(page + 1)}>
        Next
      </button>
    </div>
  )
}
function Device({ r, audit }: { r: Equipment['rows'][number]; audit: boolean }) {
  const { show, save, create, busy } = useApp()
  const [answer, choose] = useState('')
  const [note, write] = useState('')
  const act = (action: string) =>
    save(
      'equipment',
      { id: r.id, version: r.version, action, ...(action === 'review' ? { note } : {}) },
      action === 'review'
        ? 'Review saved'
        : action === 'request'
          ? 'Confirmation requested'
          : 'Response saved',
    )
  const missing = r.status === 'Missing'
  return (
    <article className="card pad stack">
      <div className="appLine">
        <div className="row">
          <span className="tileIcon">
            <Laptop size={18} />
          </span>
          <div>
            <small>
              {r.id}
              {audit && ' · ' + (r.holder || 'No holder')}
            </small>
            <h2>{r.title}</h2>
          </div>
        </div>
        {r.status !== 'Unrequested' && (
          <span className={'badge ' + (missing ? 'orange' : r.status === 'Pending' ? '' : 'green')}>
            {r.status}
          </span>
        )}
      </div>
      <div className="appLine">
        <p>
          {[r.model, r.serial && 'Serial ' + r.serial].filter(Boolean).join(' · ') ||
            'No model or serial number'}
        </p>
        {r.at && <small>{stamp(r.at)}</small>}
      </div>
      {audit ? (
        <>
          {missing && (
            <label>
              Investigation outcome
              <textarea
                rows={2}
                value={note}
                maxLength={1200}
                placeholder="What did you find? Update the asset separately if its holder changed."
                onChange={(e) => write(e.target.value)}
              />
            </label>
          )}
          <div className="row wrap">
            <button className="btn" onClick={() => show(r.id)}>
              Open asset
            </button>
            {missing ? (
              <button
                className="btn primary"
                disabled={busy || !note.trim()}
                onClick={() => act('review')}
              >
                Complete review
              </button>
            ) : (
              r.status !== 'Pending' &&
              (r.holder && r.serial ? (
                <button className="btn primary" disabled={busy} onClick={() => act('request')}>
                  {r.status === 'Unrequested' ? 'Request confirmation' : 'Request again'}
                </button>
              ) : (
                <small>Add a holder and serial number to request confirmation.</small>
              ))
            )}
          </div>
        </>
      ) : (
        <>
          {r.status === 'Pending' && (
            <div className="notice stack">
              <b>Do you have this device?</b>
              <div className="row wrap">
                {['confirm', 'missing'].map((value, i) => (
                  <button
                    key={value}
                    aria-pressed={answer === value}
                    className={'btn ' + (answer === value ? 'tint' : '')}
                    onClick={() => choose(value)}
                  >
                    {answer === value && <Check />}
                    {i ? 'No, I don’t' : 'Yes, I do'}
                  </button>
                ))}
                <button className="btn primary" disabled={!answer || busy} onClick={() => act(answer)}>
                  Send response
                </button>
              </div>
              {answer === 'missing' && (
                <small>The asset team will see this discrepancy for review.</small>
              )}
            </div>
          )}
          <div>
            <button
              className="link"
              onClick={() =>
                create('incident', {
                  title: ('Help with ' + r.title).slice(0, 180),
                  description: 'Equipment ' + r.id + '\n',
                })
              }
            >
              Report an issue with this device
            </button>
          </div>
        </>
      )}
    </article>
  )
}

export function EquipmentPage({ audit }: { audit: boolean }) {
  const { user, byKey, create } = useApp()
  const staff = mayWork(byKey.asset, user)
  const [status, filter] = useState(''),
    [term, search] = useState(''),
    [page, turn] = useState(0)
  const state = useResource<Equipment>(
    'equipment?' +
      new URLSearchParams({
        view: audit ? 'audit' : 'mine',
        q: term,
        status,
        offset: String(20 * page),
      }),
    term ? 120 : 0,
  )
  return (
    <div className="stack servicePage">
      <Heading
        title={audit ? 'Equipment audit' : 'My equipment'}
        sub={
          audit
            ? 'Request confirmation for hardware in use and investigate missing devices.'
            : 'Hardware assigned to you and currently in use. Check the serial number before responding.'
        }
      >
        {staff && (
          <a className="btn" href={audit ? '#equipment' : '#equipment/audit'}>
            {audit ? 'My equipment' : 'Equipment audit'}
          </a>
        )}
        {audit && (
          <button className="btn primary" onClick={() => create('asset')}>
            <Plus />
            Add hardware
          </button>
        )}
      </Heading>
      {audit && (
        <p>
          Open{' '}
          <a className="link" href="#table/asset">
            Hardware assets
          </a>{' '}
          to assign a device and move it from Ordered through In stock to In use.
        </p>
      )}
      <div className="toolbar wrap">
        <Filter
          hint={audit ? 'Find device or holder…' : 'Find a device…'}
          value={term}
          change={(v) => {
            search(v)
            turn(0)
          }}
        />
        <Select
          label="Confirmation status"
          value={status}
          placeholder="All statuses"
          onChange={(v) => {
            filter(v)
            turn(0)
          }}
          options={assetStates}
        />
      </div>
      {state?.error ? (
        <p role="alert">{state.error}</p>
      ) : !state?.data ? (
        <p>Loading devices…</p>
      ) : (
        <>
          {state.data.rows.map((r) => (
            <Device key={r.id + r.version} r={r} audit={audit} />
          ))}
          {!state.data.rows.length && (
            <div className="card pad">
              <Empty>
                {term || status || page
                  ? 'No devices match this view'
                  : audit
                    ? 'No hardware in use yet'
                    : 'No devices assigned to you'}
              </Empty>
            </div>
          )}
          <Pager page={page} turn={turn} more={state.data.more} />
        </>
      )}
    </div>
  )
}

function Survey({ record: r }: { record: Pulse['rows'][number] }) {
  const { busy, show, save, byKey } = useApp()
  const [score, rate] = useState(0),
    [topic, choose] = useState('')
  const [skipping, skip] = useState(false)
  const submit = (pass: boolean) =>
    save(
      'service-feedback',
      {
        id: r.id,
        version: r.version,
        ...(pass ? { skip: true } : { score, topic: topic || undefined }),
      },
      pass ? 'Skipped' : 'Thanks for your feedback',
    )
  return (
    <article className="card pad stack">
      <div>
        <div className="appLine">
          <button className="link" onClick={() => show(r.id)}>
            {r.id} · {byKey[r.table].label}
          </button>
          <small>{stamp(r.ended)}</small>
        </div>
        <h2>{r.title}</h2>
      </div>
      {skipping ? (
        <div className="appLine">
          <p>Skip this survey permanently?</p>
          <div className="row">
            <button className="btn" onClick={() => skip(false)}>
              Cancel
            </button>
            <button className="btn primary" disabled={busy} onClick={() => submit(true)}>
              Confirm skip
            </button>
          </div>
        </div>
      ) : (
        <>
          <h3>How satisfied were you with the service?</h3>
          <div className="ratingScale">
            <div className="row" role="group" aria-label="Satisfaction">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  className={'btn ' + (n === score ? 'primary' : '')}
                  aria-pressed={n === score}
                  aria-label={n + ' out of 5'}
                  onClick={() => rate(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="between">
              <small>Very dissatisfied</small>
              <small>Very satisfied</small>
            </div>
          </div>
          <label>
            What mattered most?
            <Select value={topic} placeholder="Optional" options={feedbackTopics} onChange={choose} />
          </label>
          <div className="row wrap">
            <button className="btn primary" disabled={!score || busy} onClick={() => submit(false)}>
              Submit rating
            </button>
            <button className="btn" disabled={busy} onClick={() => skip(true)}>
              Skip
            </button>
          </div>
        </>
      )}
    </article>
  )
}

export function FeedbackPage() {
  const { byKey } = useApp()
  const [page, turn] = useState(0)
  const state = useResource<Pulse>('service-feedback?offset=' + page * 10)
  const data = state?.data
  return (
    <div className="stack servicePage">
      <Heading
        title="Service feedback"
        sub="Rate completed requests from the last 90 days. Responses are linked to your account. Teams see summary results."
      >
        <a href="#requests" className="btn">
          My requests
        </a>
      </Heading>
      {state?.error ? (
        <p role="alert">{state.error}</p>
      ) : !data ? (
        <p>Loading feedback…</p>
      ) : (
        <>
          {data.rows.map((r) => (
            <Survey key={r.id} record={r} />
          ))}
          {!data.rows.length && (
            <section className="card pad">
              <Empty>{page ? 'No more surveys' : 'No requests waiting for feedback'}</Empty>
            </section>
          )}
          <Pager page={page} turn={turn} more={data.more} />
          {data.staff && (
            <section className="card pad stack">
              <h2 className="row">
                <MessageSquareText size={18} />
                Team results
              </h2>
              <p>
                Ratings received in the last 90 days for services you manage. Low ratings are 1 or 2 out
                of 5.
              </p>
              {!data.results.length && <Empty>No ratings received yet</Empty>}
              {data.results.map((row) => (
                <div className="stack" key={row.table}>
                  <hr />
                  <h3>{byKey[row.table].label}</h3>
                  <div className="opsStats">
                    <div>
                      <small>Average</small>
                      <strong>{row.average} / 5</strong>
                    </div>
                    <div>
                      <small>Responses</small>
                      <strong>{row.responses}</strong>
                    </div>
                    <div>
                      <small>Low ratings</small>
                      <strong>{row.low}</strong>
                    </div>
                  </div>
                  <div className="row wrap">
                    {row.topics
                      .filter((t) => t.count)
                      .map((t) => (
                        <span className="badge" key={t.label}>
                          {t.label} · {t.count}
                        </span>
                      ))}
                  </div>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  )
}
