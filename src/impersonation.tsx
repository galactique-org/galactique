import { useState } from 'react'
import { ArrowLeft, ChevronRight, Play, Search, UsersRound } from 'lucide-react'
import type { Person } from '../shared/model'
import { actingTab, api, Avatar, Empty, Modal, useApp } from './common'
import { useResource } from './data'
import { roleName } from './portals'

type Candidate = Person & { hint?: string; delegate?: boolean }

let demoPage = ''
function switchView(page: string) {
  history.replaceState(null, '', page.startsWith('#') ? page : '#overview')
  window.scrollTo(0, 0)
  if (window.harbor) window.dispatchEvent(new Event('harbor-switch'))
  else location.reload()
}

export function ImpersonationPicker() {
  const { canImpersonate, busy, visits, notify } = useApp()
  const [query, search] = useState('')
  const [starting, start] = useState('')
  const [limit, more] = useState(40)
  const people = useResource<Candidate[]>(canImpersonate ? 'impersonation' : '')
  if (!canImpersonate) return null
  const terms = query.toLowerCase().trim().split(/\s+/)
  const results = people?.data?.filter((p) => {
    const text = [p.name, p.role, p.group, p.hint, p.delegate && 'delegate', roleName(p)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return terms.every((term) => text.includes(term))
  })
  async function choose(account: string) {
    if (starting || busy) return
    start(account)
    try {
      if (window.harbor) {
        demoPage = location.hash
        await api('impersonation', { account })
        switchView('#overview')
        return
      }
      sessionStorage.setItem('galactique-admin-page', location.hash)
      const { id } = await api('impersonation', { account })
      sessionStorage.setItem('galactique-impersonation', id)
      switchView('#overview')
    } catch (e: any) {
      start('')
      notify(e.message, true)
    }
  }
  const unsent = Object.keys(visits).length > 0
  return (
    <Modal title="Impersonate user">
      <div className="pickerIntro stack">
        <p>
          Choose an account to use its permissions in this tab.{' '}
          {window.harbor
            ? 'Changes stay in this demo until you reload.'
            : 'Changes are saved on the beta and logged under both names.'}
        </p>
        <div className="filter">
          <Search size={17} />
          <input
            autoFocus
            type="search"
            aria-label="Find a user to impersonate"
            placeholder="Search by name, role, team or task…"
            value={query}
            onChange={(e) => {
              search(e.currentTarget.value)
              more(40)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !unsent && !e.nativeEvent.isComposing && results?.length === 1)
                void choose(results[0].name)
            }}
          />
        </div>
        {unsent && <p role="alert">Send or discard your visit drafts before switching accounts.</p>}
        <small aria-live="polite">
          {starting
            ? 'Opening ' + starting + '…'
            : results
              ? results.length + (results.length === 1 ? ' account' : ' accounts')
              : people?.error || 'Loading accounts…'}
        </small>
      </div>
      <div className="modalbody pickerRows" key={query}>
        {results?.slice(0, limit).map((person) => (
          <button
            key={person.name}
            className="choice"
            disabled={!!starting || busy || unsent}
            onClick={() => choose(person.name)}
          >
            <Avatar name={person.name} />
            <div className="grow">
              <b>{person.name}</b>
              <small>
                {person.group} · {person.role[0].toUpperCase() + person.role.slice(1)}
              </small>
              <span>
                {person.hint ||
                  (person.delegate
                    ? 'Delegate'
                    : roleName(person) !== person.role
                      ? roleName(person)
                      : '')}
              </span>
            </div>
            <ChevronRight />
          </button>
        ))}
        {results && results.length > limit && (
          <button className="btn" onClick={() => more(limit + 40)}>
            Show more users
          </button>
        )}
        {results && !results.length && (
          <Empty>{people?.data?.length ? 'No matching accounts' : 'No active non-admin accounts'}</Empty>
        )}
      </div>
    </Modal>
  )
}

export function ReturnToAdmin({ disabled = false }: { disabled?: boolean }) {
  const [pending, wait] = useState(false)
  const [error, fail] = useState('')
  async function leave() {
    wait(true)
    try {
      await api('impersonation/end', { id: actingTab })
      if (window.harbor) return switchView(demoPage)
      const page = sessionStorage.getItem('galactique-admin-page')
      sessionStorage.removeItem('galactique-impersonation')
      sessionStorage.removeItem('galactique-admin-page')
      switchView(page || '#overview')
    } catch (e: any) {
      fail(e.message)
      wait(false)
    }
  }
  return (
    <>
      {error && (
        <div className="toast error" role="alert">
          {error}
        </div>
      )}
      <button className="btn thin" disabled={disabled || pending} onClick={leave}>
        <ArrowLeft />
        Return to admin
      </button>
    </>
  )
}

export function ImpersonationBanner() {
  const { impersonatedBy, user, busy, open, internalTesting } = useApp()
  if (window.harbor && !impersonatedBy)
    return (
      <div className="impersonationBar demoBar" role="region" aria-label="Public demo">
        <UsersRound size={18} />
        <b>Harbor demo</b>
        <span>
          You’re admin. Use fictional data only. Reload to reset. Independent beta, unaffiliated with
          ServiceNow.
        </span>
        <a href="/request" className="demoAccess">
          Request an instance
        </a>
        {!!window.agentRecordings?.length && (
          <button className="btn thin watchAI" onClick={() => open({ type: 'replay' })}>
            <Play fill="currentColor" /> Watch AI demos
          </button>
        )}
        <button className="btn thin" disabled={busy} onClick={() => open({ type: 'impersonation' })}>
          Impersonate user
        </button>
      </div>
    )
  if (internalTesting && !impersonatedBy)
    return (
      <div className="impersonationBar" role="region" aria-label="Internal testing">
        <b>Internal testing</b>
        <span>Changes are saved. Use fictional data only.</span>
        <a href="/" className="demoAccess" target="_blank" rel="noopener noreferrer">
          Public demo
        </a>
      </div>
    )
  if (!impersonatedBy) return null
  return (
    <div className="impersonationBar" role="region" aria-label="Impersonation">
      <UsersRound size={18} />
      <div className="actingLabel">
        Impersonating{' '}
        <b title={user.name} className="clip">
          {user.name}
        </b>
      </div>
      <span>
        {window.harbor
          ? 'Harbor demo · Changes stay in this tab until reload'
          : 'Signed in as ' + impersonatedBy + ' · Changes are saved and logged'}
      </span>
      <ReturnToAdmin disabled={busy} />
    </div>
  )
}
