import type { DraftVisit } from './visits'
import { createRoot } from 'react-dom/client'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Settings, Snapshot, Item, Draft } from '../shared/model'
import { Context, api, actingTab } from './common'
import { ImpersonationBanner, ReturnToAdmin } from './impersonation'
import type { Panel } from './common'
import { BrandMark, Shell } from './shell'
import { betaDomain, productDomain, productName } from '../shared/brand'
import { RecordEditor, RecordView } from './records'
import { Order } from './products'
import { StudioPanel } from './studio'
import { AgentReplay } from './agent-replay'
import { Quick } from './quick'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import './style.css'
import { RequestInstance, OwnerConsole } from './hosting'
import { operatorDomain } from '../shared/hosting'
import { PasskeyForm, enrolling } from './passkeys'
import { Recovery } from './recovery'
function SignIn({ gateway, managed }: { gateway: boolean; managed: boolean }) {
  if (gateway)
    return (
      <main className="loading">
        <div className="card pad">
          <h1>Company sign-in</h1>
          <p>Open your company access portal and sign in again.</p>
          <button className="btn" onClick={() => location.reload()}>
            Retry
          </button>
        </div>
      </main>
    )
  return <KeyForm managed={managed} />
}
function KeyForm({ managed }: { managed: boolean }) {
  const [recover, choose] = useState(false)
  const [key, change] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  if (recover)
    return (
      <main className="loading">
        <section className="card pad settingsCol" style={{ maxWidth: 'min(100%,430px)' }}>
          <Recovery />
          <button className="btn" onClick={() => choose(false)}>
            Back to sign in
          </button>
        </section>
      </main>
    )
  return (
    <main className="loading">
      <form
        className="card pad settingsCol"
        style={{ width: 'min(100%,410px)', textAlign: 'left' }}
        onSubmit={async (e) => {
          e.preventDefault()
          wait(true)
          try {
            await api('session', { key })
            location.reload()
          } catch (e: any) {
            fail(e.message)
            wait(false)
          }
        }}
      >
        <h1 className="row">
          <BrandMark />
          {productName}
        </h1>
        <p>An open-source platform for service requests, approvals and team workflows.</p>
        <label>
          Workspace key
          <input
            type="password"
            autoComplete="current-password"
            required
            autoFocus
            value={key}
            onChange={(e) => change(e.target.value)}
          />
        </label>

        {error && <p role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>
          Sign in
        </button>

        {managed && (
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => {
              change('')
              choose(true)
            }}
          >
            Use a recovery code
          </button>
        )}
        {location.hostname === productDomain && (
          <p className="betaNotice">
            Independent beta. Use synthetic data and a {productName} key only. This site is unaffiliated
            with ServiceNow.
          </p>
        )}
      </form>
    </main>
  )
}
function linkedRecord(): Panel[] {
  const id = location.hash.match(/^#record\/([A-Z]{2,8}[0-9]{1,20})$/)?.[1]
  return id ? [{ type: 'record', id }] : []
}
function App() {
  const [passkeys, setPasskeys] = useState(false)
  const [login, requireLogin] = useState(false)
  const [data, setData] = useState<Snapshot & { model: boolean }>()
  const [error, fail] = useState('')
  const [managed, setManaged] = useState(false)
  const [visits, setVisits] = useState<Record<string, DraftVisit>>({})
  useEffect(() => {
    if (!Object.keys(visits).length) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [visits])
  function queueVisit(id: string, draft?: DraftVisit) {
    setVisits((current) => {
      const next = { ...current }
      if (draft) next[id] = draft
      else delete next[id]
      return next
    })
  }
  const [gateway, setGateway] = useState(false)
  const [route, setRoute] = useState(location.hash.slice(1) || 'overview')
  const [stack, setStack] = useState<Panel[]>(linkedRecord)
  const [toast, setToast] = useState<{ text: string; error?: boolean }>()
  const [busy, setBusy] = useState(false)
  const saving = useRef(false),
    serial = useRef(0)
  function notify(text: string, error = false) {
    setToast({ text, error })
  }
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(undefined), toast.error ? 5500 : 2700)
      return () => clearTimeout(timer)
    }
  }, [toast])
  // Consume the demo link once so closing or switching roles leaves the local Agent.
  useEffect(() => {
    if (!window.harbor || !window.agentRecordings?.length || !data || route !== 'agent?replay=1') return
    history.replaceState(null, '', '#agent')
    setRoute('agent')
    if (data.user.name === 'admin') setStack([{ type: 'replay' }])
  }, [route, data])
  const modal = stack.at(-1)
  function open(p: Panel) {
    setStack((prev) => [...prev, p])
  }
  function close() {
    if (stack.length === 1 && modal?.type === 'record' && location.hash === '#record/' + modal.id) {
      history.replaceState(null, '', '#overview')
      setRoute('overview')
    }
    setStack((prev) => prev.slice(0, -1))
  }
  const escape = useEffectEvent(close)
  function show(r: string | Item) {
    open({ type: 'record', id: typeof r === 'string' ? r : r.id })
  }
  function create(key?: string, draft?: Draft) {
    open(key ? { type: 'new', id: key, draft } : { type: 'create' })
  }
  function go(url: string) {
    setStack([])
    location.hash = url
  }
  async function reload() {
    const token = ++serial.current
    try {
      const snapshot = await api('workspace')
      if (token === serial.current) {
        if (data && data.user.name !== snapshot.user.name) setVisits({})
        setData(snapshot)
        fail('')
      }
    } catch (e: any) {
      fail(e.message)
      notify(e.message, true)
    }
  }
  async function save(url: string, body: unknown, message = 'Saved', method = 'POST') {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    try {
      const r = await api(url, body, method)
      await reload()
      if (message) notify(message)
      return r
    } catch (e: any) {
      notify(e.issues?.[0]?.message || e.message, true)
      return null
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  useEffect(() => {
    const signIn = (event: Event) => {
      setPasskeys((event as CustomEvent).detail === 'passkey')
      setGateway((event as CustomEvent).detail === 'gateway')
      setManaged((event as CustomEvent).detail === 'managed')
      setVisits({})
      setData(undefined)
      setStack([])
      requireLogin(true)
    }
    window.addEventListener('galactique-sign-in', signIn)
    reload()
    const timer = setInterval(() => {
      if (!document.hidden && !saving.current) reload()
    }, 60000)
    const change = () => {
      setRoute(location.hash.slice(1) || 'overview')
      setStack(linkedRecord())
      window.scrollTo(0, 0)
    }
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        open({ type: 'search' })
      }
      if (e.key === 'Escape') {
        if (document.querySelector('[role="combobox"][aria-expanded="true"]')) return
        escape()
      }
    }
    window.addEventListener('hashchange', change)
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('galactique-sign-in', signIn)
      clearInterval(timer)
      window.removeEventListener('hashchange', change)
      window.removeEventListener('keydown', keys)
    }
  }, [])
  useEffect(() => {
    document.body.style.overflow = modal ? 'hidden' : ''
  }, [modal])
  if (
    (login && (passkeys || location.hostname === betaDomain)) ||
    (!window.harbor && !window.portable && enrolling)
  )
    return (
      <main className="loading hosting">
        <section className="card pad stack accessForm">
          <h1 className="row">
            <BrandMark />
            {productName}
          </h1>
          <h2>{location.hostname === betaDomain ? 'Internal testing' : 'Workspace sign-in'}</h2>
          {location.hostname === betaDomain && (
            <p>
              For the hosting owner and invited testers. Company members sign in at their company
              address.
            </p>
          )}
          <PasskeyForm />
          {location.hostname === betaDomain && (
            <>
              <a className="link" href="/">
                Open the public demo
              </a>
              <a className="link" href="/request">
                Request a company workspace
              </a>
              <p className="betaNotice">
                Independent beta. Use synthetic data only. This site is unaffiliated with ServiceNow.
              </p>
            </>
          )}
        </section>
      </main>
    )
  if (login) return <SignIn gateway={gateway} managed={managed} />
  if (!data)
    return (
      <div className="loading">
        <b>{productName}</b>
        {error || 'Opening workspace…'}
        {error && (
          <button className="btn" onClick={reload}>
            Retry
          </button>
        )}
        {error && actingTab && <ReturnToAdmin />}
      </div>
    )
  const byKey = Object.fromEntries(data.schemas.map((s) => [s.key, s]))
  const mine = Object.entries(data.counts).reduce(
    (n, [k, c]) => n + (byKey[k]?.kind === 'task' ? c.mine : 0),
    0,
  )
  const pending = Object.values(data.counts).reduce((n, c) => n + c.pending, 0)
  function pref(patch: Partial<Settings>) {
    void save('preferences', { ...data!.settings, ...patch }, '')
  }
  return (
    <Context.Provider
      value={{
        ...data,
        visits,
        queueVisit,
        byKey,
        mine,
        pending,
        open,
        close,
        show,
        create,
        notify,
        go,
        reload,
        save,
        pref,
        busy,
      }}
    >
      <ImpersonationBanner />
      <Shell route={route.startsWith('record/') ? 'overview' : route} />
      {modal && (
        <div key={stack.length + modal.type + (modal.id || '')}>
          {modal.type === 'record' ? (
            <RecordView id={modal.id!} />
          ) : modal.type === 'new' ? (
            <RecordEditor schema={byKey[modal.id!]} draft={modal.draft} />
          ) : modal.type === 'order' ? (
            <Order name={modal.id!} />
          ) : ['schema', 'flow', 'import', 'reconcile'].includes(modal.type) ? (
            <StudioPanel panel={modal} />
          ) : modal.type === 'replay' ? (
            window.harbor && data.user.name === 'admin' && window.agentRecordings?.length ? (
              <AgentReplay recordings={window.agentRecordings} />
            ) : null
          ) : (
            <Quick panel={modal} />
          )}
        </div>
      )}
      {toast && (
        <button
          role="status"
          className={'toast ' + (toast.error ? 'error' : '')}
          onClick={() => setToast(undefined)}
        >
          {toast.text}
        </button>
      )}
    </Context.Provider>
  )
}
const root = createRoot(document.getElementById('root')!)
let view = 0
function renderApp() {
  root.render(
    !window.harbor && location.hostname === operatorDomain ? (
      <OwnerConsole />
    ) : !window.harbor &&
      location.hostname === betaDomain &&
      ['/request', '/access'].includes(location.pathname) ? (
      <RequestInstance />
    ) : (
      <App key={++view} />
    ),
  )
}
if (window.harbor) window.addEventListener('harbor-switch', renderApp)
renderApp()
