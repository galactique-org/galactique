import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, RefreshCw, Server, ShieldCheck } from 'lucide-react'
import { BrandMark } from './shell'
import { productDomain, productOrigin } from '../shared/brand'
import { availableJobs, basePrice, jobNames, validCompanyName } from '../shared/hosting'
import type { Instance, HostingOverview } from '../shared/hosting'

async function request(route: string, body?: unknown) {
  const result = await fetch('/api/' + route, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
  })
  const json = await result.json()
  if (!result.ok)
    throw Object.assign(new Error(json.error || 'Please try again.'), { status: result.status })
  return json
}
const price = (cents: number) => '$' + (cents / 100).toFixed(2)
const date = (ms: number) => new Date(ms).toLocaleString()
const domain = (slug: string) => slug + '.' + productDomain
function Brand() {
  return (
    <a href={productOrigin} className="row">
      <BrandMark />
      <b>Galactique</b>
    </a>
  )
}
export function RequestInstance() {
  const [slug, change] = useState(''),
    [busy, wait] = useState(false),
    [sent, done] = useState(false),
    [error, fail] = useState('')
  return (
    <main className="hosting requestPage">
      <header>
        <Brand />
        <a className="link" href="/">
          Try the live demo <ArrowUpRight size={16} />
        </a>
      </header>
      <div className="requestGrid">
        <div className="stack">
          <div className="hostTag">Managed hosting · Early access</div>
          <h1>Give your team its own workspace.</h1>
          <p>
            Start with a clean installation at your company’s address. You decide who joins and what each
            person can do.
          </p>
          <div className="hostFeature">
            <Server />
            <div>
              <h2>Dedicated infrastructure</h2>
              <p>Your own server, database, credentials and backups. Demo records stay in the demo.</p>
            </div>
          </div>
          <div className="hostFeature">
            <ShieldCheck />
            <div>
              <h2>Your team manages access</h2>
              <p>We verify the first administrator. They can add teammates without a per-seat fee.</p>
            </div>
          </div>
          <div className="hostFeature">
            <Check />
            <div>
              <h2>Hosting at cost</h2>
              <p>
                We agree on infrastructure costs before setup. Local commands are included. Live AI is
                optional and requires separate provider setup.
              </p>
            </div>
          </div>
        </div>
        <section className="card pad stack">
          {sent ? (
            <>
              <h2>Request received</h2>
              <p>
                We review each company personally. This request reserves no address and creates no
                charges. If approved, we’ll arrange a private handoff with your administrator.
              </p>
              <a href="/" className="link">
                Explore the demo while you wait
              </a>
            </>
          ) : (
            <>
              <h2>Request an instance</h2>
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (busy) return
                  if (!validCompanyName(slug))
                    return fail('Choose an available format for the company address.')
                  wait(true)
                  fail('')
                  try {
                    await request('instance-request', Object.fromEntries(new FormData(e.currentTarget)))
                    done(true)
                  } catch (e: any) {
                    fail(e.message)
                  } finally {
                    wait(false)
                  }
                }}
              >
                <label>
                  Company name
                  <input
                    name="company"
                    autoComplete="organization"
                    required
                    minLength={2}
                    maxLength={100}
                  />
                </label>
                <label>
                  Work email
                  <input name="email" type="email" autoComplete="email" required maxLength={254} />
                </label>
                <label>
                  Preferred address
                  <span className="slugInput">
                    <input
                      name="slug"
                      aria-label="Preferred address"
                      autoCapitalize="none"
                      autoCorrect="off"
                      placeholder="company"
                      required
                      minLength={3}
                      maxLength={30}
                      value={slug}
                      onChange={(e) => change(e.target.value.toLowerCase())}
                    />
                    <span>.{productDomain}</span>
                  </span>
                </label>
                {slug && !validCompanyName(slug) && (
                  <small>
                    Use 3–30 letters, digits or single hyphens. Start with a letter and end with a letter
                    or digit. Some names are reserved.
                  </small>
                )}
                <label>
                  What would you use Galactique for?
                  <textarea
                    name="purpose"
                    rows={3}
                    minLength={8}
                    maxLength={500}
                    required
                    placeholder="For example, handling service requests across three offices."
                  />
                </label>
                <small>
                  Please omit confidential data. The hosting owner reviews these details. Pending
                  requests expire after 30 days. We retain your contact details for approved
                  installations.
                </small>
                {error && <p role="alert">{error}</p>}
                <button className="btn primary" disabled={busy || !validCompanyName(slug)}>
                  {busy ? 'Submitting…' : 'Submit request'}
                  <ArrowRight size={17} />
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  )
}

const tabs = ['Requests', 'Instances', 'Costs', 'Audit'] as const
type Tab = (typeof tabs)[number]
const instructions: Record<string, string> = {
  approve: 'I verified the company, its administrator and the proposed costs. Queue a dedicated server.',
  decline: 'Remove the pending request and contact details from the queue.',
  retry: 'I checked the previous attempt. Retry the same operation on the same deployment.',
  interrupt: 'I verified that the worker has stopped. Mark this job failed so it can be retried safely.',
  delivered: 'I delivered the administrator key privately to the verified recipient.',
  suspend: 'Stop public access and application processing. Storage and server charges continue.',
  resume: 'Restore application access and check HTTPS.',
  retire:
    'Keep the address reserved and leave access suspended. Verify the final backup. Resources remain billable until the operator removes them separately.',
  upgrade: 'Back up the database, verify recovery and install the reviewed release.',
  check: 'Check the running release, HTTPS, backup date and this month’s AI usage.',
  drill: 'Create a fresh backup and test its restore in a temporary database.',
}
export function OwnerConsole() {
  const [data, show] = useState<HostingOverview>(),
    [login, signIn] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [tab, select] = useState<Tab>('Requests')
  const [review, setReview] = useState<{ item: Instance; action: string }>()
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  async function load(route = 'hosting', body?: unknown) {
    if (busy) return
    wait(true)
    fail('')
    try {
      const value = await request(route, body)
      if (route === 'session/end') {
        show(undefined)
        signIn(true)
        setReview(undefined)
        return
      }
      const overview = body ? await request('hosting') : value
      show(overview)
      signIn(false)
      setReview(undefined)
      if ((body as any)?.action === 'approve') select('Instances')
    } catch (e: any) {
      if (e.status === 401 || e.status === 403) {
        signIn(true)
        show(undefined)
        setReview(undefined)
      }
      if (body || e.status !== 401) fail(e.message)
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    void load()
  }, [])
  useEffect(() => {
    if (review) document.querySelector('.hostReview')?.scrollIntoView({ block: 'center' })
  }, [review])
  const alert = error && (
    <p className="hostError" role="alert">
      {error}
    </p>
  )
  if (!data)
    return (
      <main className="loading hosting">
        <section className="card pad stack accessForm">
          <Brand />
          <h1>Hosting administration</h1>
          {login ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                void load('session', { key: new FormData(e.currentTarget).get('key') })
                e.currentTarget.reset()
              }}
            >
              <label>
                Owner key
                <input name="key" type="password" autoComplete="current-password" required />
              </label>
              {alert}
              <button className="btn primary" disabled={busy}>
                Sign in
              </button>
            </form>
          ) : (
            <>
              {alert}
              {error ? (
                <button className="btn" onClick={() => load()}>
                  Retry
                </button>
              ) : (
                <p>Checking session…</p>
              )}
            </>
          )}
        </section>
      </main>
    )
  const pending = data.instances.filter((x) => x.state === 'pending')
  const installed = data.instances.filter((x) => x.state !== 'pending')
  const costs = data.costs.filter((x) => x.month === month)
  function action(item: Instance, code: string, name: string) {
    return (
      <button
        className={'btn' + (code === 'approve' ? ' primary' : '')}
        disabled={busy}
        key={code}
        onClick={() => {
          fail('')
          setReview({ item, action: code })
        }}
      >
        {name}
      </button>
    )
  }
  const change = (name: Tab) => {
    select(name)
    setReview(undefined)
    fail('')
  }
  return (
    <main className="hosting ownerPage">
      <header>
        <Brand />
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => load()}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button className="btn" disabled={busy} onClick={() => load('session/end', {})}>
            Sign out
          </button>
        </div>
      </header>
      <div className="ownerBody stack">
        <h1>Hosting administration</h1>
        <nav className="row">
          {tabs.map((t) => (
            <button key={t} className="btn" aria-pressed={tab === t} onClick={() => change(t)}>
              {t}
              {t === 'Requests' ? ' · ' + pending.length : ''}
            </button>
          ))}
        </nav>
        {alert}
        {review && (
          <form
            key={review.item.id + review.action}
            className="card pad stack hostReview"
            onSubmit={(e) => {
              e.preventDefault()
              const { item, action } = review
              const values = new FormData(e.currentTarget)
              const cents = (key: string) => Math.round(Number(values.get(key)) * 100)
              const fields =
                action === 'cost'
                  ? { month, hosting: cents('hosting'), ai: cents('ai') }
                  : {
                      slug: item.slug,
                      ...(action === 'approve' ? { verified: true, price: basePrice } : {}),
                    }
              void load('hosting', { action, id: item.id, version: item.version, ...fields })
            }}
          >
            <h2>
              {review.item.company} · {domain(review.item.slug)}
            </h2>
            {review.action === 'cost' ? (
              <>
                <p>
                  Record actual costs for {month} in USD. An existing entry for this month will be
                  replaced.
                </p>
                {['hosting', 'ai'].map((k) => (
                  <label key={k}>
                    {k === 'hosting' ? 'Infrastructure' : 'AI provider'}
                    <input type="number" min="0" max="1000000" step="0.01" required name={k} />
                  </label>
                ))}
              </>
            ) : (
              <>
                {review.action === 'approve' && (
                  <p>
                    Estimated base cost {price(basePrice)} per month plus snapshots, storage, transfer
                    and any provider usage. Live AI starts off.
                  </p>
                )}
                <label className="row">
                  <input type="checkbox" required />
                  {instructions[review.action]}
                </label>
              </>
            )}
            <div className="row">
              <button className="btn primary" disabled={busy}>
                Confirm {review.action}
              </button>
              <button type="button" className="btn" onClick={() => setReview(undefined)}>
                Cancel
              </button>
            </div>
          </form>
        )}
        {tab === 'Requests' && (
          <>
            <p>
              Verify each contact independently. Approval reserves the address and queues setup. No
              automatic email is sent.
            </p>
            {!pending.length && <section className="card pad">No pending requests.</section>}
            {pending.map((x) => (
              <article key={x.id} className="card pad stack">
                <h2>{x.company}</h2>
                <p>
                  {domain(x.slug)} · {x.email} · {date(x.created)}
                </p>
                <p>{x.purpose}</p>
                <div className="row">
                  {action(x, 'approve', 'Review approval')}
                  {action(x, 'decline', 'Decline')}
                </div>
              </article>
            ))}
          </>
        )}
        {tab === 'Instances' && (
          <>
            <p>
              Queued jobs wait for the private deployment worker. Refresh to see progress. Keys are
              delivered separately.
            </p>
            {!installed.length && <section className="card pad">No company instances yet.</section>}
            {installed.map((x) => (
              <article key={x.id} className="card pad stack">
                <div className="row">
                  <h2>{x.company}</h2>
                  <span className="hostTag">
                    {x.state} {x.job && '· ' + jobNames[x.job]}
                  </span>
                </div>
                <p>
                  {x.state === 'ready' ? (
                    <a href={'https://' + domain(x.slug)} className="link">
                      {domain(x.slug)}
                    </a>
                  ) : (
                    domain(x.slug)
                  )}{' '}
                  · {x.email}
                </p>
                <small>
                  {x.id} · Updated {date(x.updated)}
                </small>
                {x.report && (
                  <p>
                    Release {x.report.release.slice(0, 12)} · Last backup {date(x.report.backup)} ·{' '}
                    {x.delivered ? 'Key delivered' : 'Key handoff pending'}
                  </p>
                )}
                {x.state === 'failed' && (
                  <p>Check the private worker log and existing resources before retrying.</p>
                )}
                {x.state === 'archived' && (
                  <p>Suspended and archived. Confirm resource removal and final billing separately.</p>
                )}
                <div className="row">
                  {x.state === 'ready' && !x.delivered && action(x, 'delivered', 'Record key handoff')}
                  {x.state === 'failed' && action(x, 'retry', 'Retry')}
                  {x.state === 'running' &&
                    x.updated < Date.now() - 3600000 &&
                    action(x, 'interrupt', 'Recover stopped job')}
                  {availableJobs[x.state]?.map((j) => action(x, j, jobNames[j]))}
                </div>
              </article>
            ))}
          </>
        )}
        {tab === 'Costs' && (
          <>
            <label>
              UTC month
              <input
                type="month"
                value={month}
                onChange={(e) => {
                  setReview(undefined)
                  setMonth(e.target.value)
                }}
              />
            </label>
            <h2>
              {price(costs.reduce((a, b) => a + b.hosting + b.ai, 0))} recorded · {costs.length} of{' '}
              {installed.length} installations
            </h2>
            <p>
              Reconcile AWS charges by tenant tag and provider invoice. Estimates exclude variable
              charges. Missing entries are unreported.
            </p>
            {installed.map((x) => {
              const c = costs.find((c) => c.id === x.id)
              const r = x.report
              return (
                <article key={x.id} className="card pad stack">
                  <h2>{domain(x.slug)}</h2>
                  <p>
                    {c
                      ? 'Infrastructure ' + price(c.hosting) + ' · AI ' + price(c.ai)
                      : 'No bill recorded · Base estimate ' + price(basePrice) + '/month'}
                  </p>
                  {r?.month === month && (
                    <p>
                      {r.requests} provider requests · {r.input} input tokens · {r.output} output tokens
                      · {r.missing} missing usage reports
                    </p>
                  )}
                  <div>
                    {x.state === 'running'
                      ? 'Record costs after this job finishes.'
                      : action(x, 'cost', 'Record costs')}
                  </div>
                </article>
              )
            })}
          </>
        )}
        {tab === 'Audit' && (
          <section className="card pad stack">
            <h2>Last 100 operator events</h2>
            {data.events.map((e, i) => (
              <p key={i}>
                {date(e.at)} · {domain(e.slug)} · {e.action}
              </p>
            ))}
          </section>
        )}
      </div>
    </main>
  )
}
