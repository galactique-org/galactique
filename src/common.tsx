import type { DraftVisit } from './visits'
import { locale } from './locale'
import { workingMinutes } from '../shared/incident-clock'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  X,
  ChevronDown,
  Search,
  ArrowUpRight,
  Inbox,
  Monitor,
  Boxes,
  Headphones,
  Users,
  ShieldCheck,
  ShieldAlert,
  ChartNoAxesCombined,
  Handshake,
  Wrench,
  ShoppingCart,
  Scale,
  Factory,
  Blocks,
  Layers,
  Server,
  SignalHigh,
  SignalMedium,
  SignalLow,
  Signal,
  Check,
  Clock3,
} from 'lucide-react'
import { areas } from '../shared/catalog'
import { priorities, day, hour, overdue } from '../shared/model'
import type { Item, Schema, Snapshot, Draft, Settings } from '../shared/model'
import type { Recording } from '../shared/agent-recordings'
export type Panel = {
  type:
    | 'new'
    | 'record'
    | 'search'
    | 'create'
    | 'profile'
    | 'impersonation'
    | 'replay'
    | 'alerts'
    | 'help'
    | 'order'
    | 'menu'
    | 'schema'
    | 'flow'
    | 'reconcile'
    | 'import'
    | 'settings'
    | 'report'
  id?: string
  draft?: Draft
}
export type Session = Snapshot & {
  queueVisit: (id: string, draft?: DraftVisit) => void
  visits: Record<string, DraftVisit>
  mailEnabled?: boolean
  passkeys?: boolean
  internalTesting?: boolean
  canRecover?: boolean
  canImpersonate?: boolean
  impersonatedBy?: string
  externalLogin?: boolean
  workspace?: string
  model: boolean
  byKey: Record<string, Schema>
  mine: number
  pending: number
  open: (p: Panel) => void
  close: () => void
  show: (r: Item | string) => void
  create: (key?: string, draft?: Draft) => void
  save: (url: string, body: unknown, message?: string, method?: string) => Promise<any>
  reload: () => Promise<void>
  notify: (text: string, error?: boolean) => void
  pref: (patch: Partial<Settings>) => void
  go: (url: string) => void
  busy: boolean
}
export const Context = createContext<Session>(null!)
export const useApp = () => useContext(Context)
declare global {
  interface Window {
    agentRecordings?: Recording[]
    harbor?: (url: string, method: string, body: unknown) => Promise<any>
    portable?: (url: string, method: string, body: unknown, persona: string) => Promise<any>
  }
}
export const practice =
  !!window.portable && new URLSearchParams(location.search).get('practice') === 'company'
export const personaKey = practice ? 'galactique-practice-persona' : 'galactique-persona'
// Pin every request from this document to its original tab. Even a late save
// during a transition must never run with the permissions of the next page.
export const actingTab =
  window.portable || window.harbor ? null : sessionStorage.getItem('galactique-impersonation')
export async function api(path: string, body?: unknown, method = body ? 'POST' : 'GET') {
  if (window.harbor) return window.harbor(path, method, body)
  const persona = localStorage.getItem(personaKey) || ''
  if (window.portable) return window.portable(path, method, body, persona)
  const acting = path === 'impersonation/end' ? null : actingTab
  const response = await fetch((acting ? '/api/acting/' : '/api/') + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(persona ? { 'X-Persona': persona } : {}),
      ...(acting ? { 'X-Galactique-Impersonation': acting } : {}),
    },
    body: JSON.stringify(body),
  })
  if (
    actingTab &&
    (response.status === 401 || (response.status === 403 && path === 'impersonation/end'))
  ) {
    sessionStorage.removeItem('galactique-impersonation')
    sessionStorage.removeItem('galactique-admin-page')
    history.replaceState(null, '', '#overview')
    location.reload()
    throw Error('Sign in again')
  }
  if (response.status === 401 && path !== 'session')
    window.dispatchEvent(
      new CustomEvent('galactique-sign-in', { detail: response.headers.get('X-Galactique-Login') }),
    )
  if (!response.ok) throw Error((await response.json()).error)
  if (path.startsWith('files/')) return { file: await response.blob() }
  return response.json()
}
export const icons = [
  Headphones,
  Server,
  Monitor,
  Handshake,
  Users,
  ShieldCheck,
  ShieldAlert,
  ChartNoAxesCombined,
  Layers,
  Wrench,
  ShoppingCart,
  Scale,
  Factory,
  Blocks,
  Boxes,
]
export const palette = ['#315ff4', '#8057dd', '#069d88', '#e78c24', '#cc5286', '#1996b3']
export function AreaIcon({ area }: { area: string }) {
  const i = areas.indexOf(area),
    Icon = icons[i] || Boxes
  return (
    <span className="tile" style={{ color: palette[i % 6] }}>
      <Icon size={20} />
    </span>
  )
}
export const colors = ['#f26868', '#f5a742', '#4874f6', '#a18af6']
export const fmt = (n: number) =>
  new Date(n).toLocaleDateString(locale, { month: 'short', day: 'numeric' })
export const stamp = (n: number) =>
  new Date(n).toLocaleString(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
export function elapsed(n: number) {
  const delta = Date.now() - n
  return delta < 60000
    ? 'Just now'
    : delta < hour
      ? Math.floor(delta / 60000) + 'm ago'
      : delta < day
        ? Math.floor(delta / hour) + 'h ago'
        : delta < day * 7
          ? Math.floor(delta / day) + 'd ago'
          : fmt(n)
}
export const plural = (n: number, t: string) => n + ' ' + t + (n === 1 ? '' : 's')
export const singular = (s: string) =>
  s.endsWith('ies') ? s.slice(0, -3) + 'y' : s.endsWith('shifts') || s.endsWith('s') ? s.slice(0, -1) : s
export function Avatar({ name }: { name: string }) {
  const initials = name.startsWith('demo.')
    ? name.slice(5, 7).toUpperCase()
    : name
        .split(' ')
        .map((s) => s[0])
        .slice(0, 2)
        .join('')
  const i = Array.from(name).reduce((a, b) => a + b.charCodeAt(0), 0)
  const color =
    name === 'Alex Morgan'
      ? '#3359ce'
      : ['#7a41b1', '#2e7281', '#b4512b', '#3870b9', '#a03f72', '#246947'][i % 6]
  return (
    <span className="avatar" style={{ background: color + '22', color }}>
      {initials}
    </span>
  )
}
export function State({ r }: { r: Item }) {
  const label = r.approval === 'Pending' ? 'Awaiting approval' : r.state
  const tag = r.ended
    ? ['Rejected', 'Canceled', 'Lost'].includes(r.state)
      ? 'red'
      : 'green'
    : /hold|Pending|Await|Review|Assess/i.test(label)
      ? 'orange'
      : /New|Draft|Requested|Planned|Backlog/i.test(label)
        ? 'purple'
        : /Resolved|Active|Operational|Approved/.test(label)
          ? 'green'
          : 'blue'
  return (
    <span className={'badge ' + tag}>
      <i />
      {label}
    </span>
  )
}
export function Priority({ n }: { n: number }) {
  const Icon = [Signal, SignalHigh, SignalMedium, SignalLow][n - 1]
  return (
    <span className="prio">
      <Icon color={colors[n - 1]} size={17} strokeWidth={3} />
      {priorities[n - 1]}
    </span>
  )
}
export function SLA({ r }: { r: Item }) {
  if (!r.due) return <>—</>
  const at = r.paused || r.ended || Date.now()
  const mins = Math.abs(
    Math.round(r.timer ? workingMinutes(r.timer.calendar, at, r.due) : (r.due - at) / 60000),
  )
  return (
    <span className={'row small ' + (overdue(r) ? 'danger' : '')} title={stamp(r.due)}>
      <Clock3 size={14} />
      {overdue(r)
        ? 'Breached'
        : r.ended
          ? 'Met'
          : r.paused
            ? 'Paused'
            : Math.floor(mins / 60) + 'h ' + (mins % 60) + (r.timer ? 'm business time left' : 'm left')}
    </span>
  )
}
export function Select({
  value,
  options,
  onChange,
  placeholder,
  label,
  retainMissing = false,
  disabled = false,
  required = false,
}: {
  value: string
  options: readonly (string | readonly [string, string])[]
  onChange: (v: string) => void
  placeholder?: string
  label?: string
  retainMissing?: boolean
  disabled?: boolean
  required?: boolean
}) {
  return (
    <span className="select">
      <select
        aria-label={label}
        disabled={disabled}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {retainMissing &&
          value &&
          !options.some((o) => (typeof o === 'string' ? o : o[0]) === value) && (
            <option value={value} disabled>
              {value} (not listed)
            </option>
          )}
        {options.map((o) => {
          const [id, t] = typeof o === 'string' ? [o, o] : o
          return (
            <option key={id} value={id}>
              {t}
            </option>
          )
        })}
      </select>
      <ChevronDown size={15} />
    </span>
  )
}
export function Filter({
  value,
  change,
  hint = 'Search records…',
}: {
  value: string
  change: (v: string) => void
  hint?: string
}) {
  return (
    <div className="filter">
      <Search size={16} />
      <input
        type="search"
        placeholder={hint}
        aria-label={hint}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </div>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={28} />
      {children}
    </div>
  )
}
export function Heading({
  title,
  sub,
  children,
}: {
  title: string
  sub?: string
  children?: ReactNode
}) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="row wrap">{children}</div>
    </div>
  )
}
export function Modal({
  title,
  children,
  wide = false,
  drawer = false,
  extra,
}: {
  title: string
  children: ReactNode
  wide?: boolean
  drawer?: boolean
  extra?: ReactNode
}) {
  const { close } = useApp()
  const node = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement
    const focus = node.current!
    if (!focus.contains(document.activeElement)) focus.focus()
    function trap(e: KeyboardEvent) {
      if (e.key !== 'Tab') return
      const all = Array.from(
        focus.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),a[href],textarea,select:not(:disabled)',
        ),
      ).filter((e) => e.offsetParent)
      if (e.shiftKey && (document.activeElement === all[0] || document.activeElement === focus)) {
        all.at(-1)?.focus()
        e.preventDefault()
      }
      if (!e.shiftKey && document.activeElement === all.at(-1)) {
        all[0]?.focus()
        e.preventDefault()
      }
    }
    document.addEventListener('keydown', trap)
    return () => {
      document.removeEventListener('keydown', trap)
      prev?.focus()
    }
  }, [])
  return (
    <div
      className={'scrim ' + (drawer ? 'drawer' : '')}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div
        className={'modal ' + (wide ? 'wide' : '')}
        role="dialog"
        aria-label={title}
        aria-modal="true"
        ref={node}
        tabIndex={-1}
      >
        <div className="modalhead">
          <h2>{title}</h2>
          <div className="row">
            {extra}
            <button className="icon" title="Close" onClick={close}>
              <X />
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}
export function Related({ r }: { r: Item }) {
  const { show } = useApp()
  return (
    <button className="related" onClick={() => show(r)}>
      <span className="number">{r.id}</span>
      <span className="grow clip">{r.title}</span>
      <State r={r} />
      <ArrowUpRight size={15} />
    </button>
  )
}
export function download(name: string, data: BlobPart, type = 'application/json') {
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([data], { type }))
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function Copy({ value, label }: { value: string; label: string }) {
  const [copied, set] = useState(false)
  return (
    <button
      className="btn"
      onClick={async () => {
        await navigator.clipboard.writeText(value)
        set(true)
        setTimeout(() => set(false), 1400)
      }}
    >
      {copied ? (
        <>
          <Check /> Copied
        </>
      ) : (
        label
      )}
    </button>
  )
}
