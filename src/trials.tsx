import { useState } from 'react'
import { ArrowLeft, ArrowUpRight, Check, ShieldCheck } from 'lucide-react'
import { api, useApp } from './common'
import { useResource } from './data'
import { BrandMark } from './shell'

export function RequestAccess() {
  const [sent, done] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  return (
    <main className="loading">
      <section className="card pad stack accessForm">
        <a className="row" href="/">
          <BrandMark />
          <b>Galactique</b>
        </a>
        {sent ? (
          <>
            <h1>Request received</h1>
            <p>
              The team reviews requests personally. If approved, you’ll receive a private workspace key.
            </p>
          </>
        ) : (
          <>
            <h1>Request AI access</h1>
            <p>
              We review requests personally. Approved users get a key to the shared workspace and five
              live AI turns in total. All accounts share a limit of 25 turns and 75 provider requests per
              UTC month.
            </p>
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault()
                if (busy) return
                const input = Object.fromEntries(new FormData(e.currentTarget))
                wait(true)
                try {
                  await api('trial-request', input)
                  done(true)
                } catch (e: any) {
                  fail(e.message)
                } finally {
                  wait(false)
                }
              }}
            >
              <label>
                Email address
                <input name="email" required type="email" maxLength={254} autoComplete="email" />
              </label>
              <label>
                What would you like to try?
                <textarea
                  name="purpose"
                  minLength={8}
                  maxLength={400}
                  rows={3}
                  required
                  placeholder="For example, triaging a service request."
                />
              </label>
              <small>
                Use fictional examples. Only administrators can review your request. We remove it from
                the queue on review or after 30 days. Please keep private data out of the beta.
              </small>
              {error && <p role="alert">{error}</p>}
              <button className="btn primary" disabled={busy}>
                {busy ? 'Sending…' : 'Request access'}
                <ArrowUpRight />
              </button>
            </form>
          </>
        )}
        <a href="/workspace#agent" className="link">
          Already have a key? Sign in to the shared workspace
        </a>
        <a href="/" className="row">
          <ArrowLeft size={16} /> Open public demo without a key
        </a>
      </section>
    </main>
  )
}

type Entry = { id: string; email: string; purpose: string; created: number }
export function TrialQueue() {
  const { save, busy } = useApp()
  const requests = useResource<Entry[]>('trial-requests')
  const [selected, choose] = useState<string>()
  const [delivery, show] = useState<{ account: string; email: string; key: string }>()
  async function decide(entry: Entry, approve: boolean) {
    const result = await save(
      'trial-requests',
      { id: entry.id, approve },
      approve ? 'Account created' : 'Request dismissed',
    )
    if (!result) return
    choose(undefined)
    if (approve) show({ ...result, email: entry.email })
  }
  return (
    <section className="stack">
      <h1>AI access requests</h1>
      <p>
        Verify the requester yourself before approving. Each approval creates an employee account in the
        shared beta with five AI turns. No email goes out automatically.
      </p>
      <a className="link" href="#users">
        Manage users
      </a>
      {delivery ? (
        <section className="card pad stack">
          <h2>Deliver the key for {delivery.account}</h2>
          <p>
            Share this key privately with {delivery.email} and direct them to {location.origin}
            /workspace#agent. The key appears only once.
          </p>
          <label>
            New workspace key
            <input
              readOnly
              type="password"
              value={delivery.key}
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
          <div className="row wrap">
            <button
              className="btn"
              onClick={async (e) => {
                const b = e.currentTarget
                try {
                  await navigator.clipboard.writeText(delivery.key)
                  b.textContent = 'Copied'
                } catch {
                  b.textContent = 'Select and copy the key above'
                }
              }}
            >
              Copy key
            </button>
            <button className="btn primary" onClick={() => show(undefined)}>
              Done
            </button>
          </div>
        </section>
      ) : !requests?.data ? (
        <p>{requests?.error || 'Loading requests…'}</p>
      ) : requests.data.length === 0 ? (
        <p className="card pad">No pending requests</p>
      ) : (
        requests.data.map((r) => (
          <article key={r.id} className="card pad stack trialEntry">
            <b>{r.email}</b>
            <small>{new Date(r.created).toLocaleString()}</small>
            <p>{r.purpose}</p>
            {selected === r.id ? (
              <div className="row wrap">
                <button className="btn primary" disabled={busy} onClick={() => decide(r, true)}>
                  <Check /> Verified · Create employee account
                </button>
                <button className="btn" disabled={busy} onClick={() => decide(r, false)}>
                  Dismiss request
                </button>
                <button className="link" onClick={() => choose(undefined)}>
                  Cancel
                </button>
              </div>
            ) : (
              <div>
                <button className="btn" onClick={() => choose(r.id)}>
                  <ShieldCheck /> Review
                </button>
              </div>
            )}
          </article>
        ))
      )}
    </section>
  )
}
