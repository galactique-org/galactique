import { labelFor, locale } from './locale'
import { personaKey } from './common'
import { toolsFor } from '../shared/work-tools'
import { guideFor } from '../shared/guides'
import { analysisChoices } from '../shared/work-analysis'
import { roleName } from './portals'
import { isExternal, intake } from '../shared/participation'
import type { Application } from '../shared/apps'
import { useData } from './data'
import { useState } from 'react'
import {
  Search,
  Plus,
  ArrowRight,
  ChevronRight,
  Check,
  X,
  BookOpen,
  RefreshCcw,
  UsersRound,
} from 'lucide-react'
import { people, mayWork } from '../shared/model'
import { catalog } from '../shared/catalog'
import {
  useApp,
  Modal,
  Related,
  Empty,
  Filter,
  Avatar,
  AreaIcon,
  elapsed,
  singular,
  api,
} from './common'
import { Recovery } from './recovery'
import { ImpersonationPicker } from './impersonation'
import type { Panel } from './common'
export function Quick({ panel }: { panel: Panel }) {
  const {
    externalLogin,
    mailEnabled,
    passkeys,
    internalTesting,
    canRecover,
    canImpersonate,
    impersonatedBy,
    workspace,
    user,
    items,
    schemas,
    close,
    go,
    create,
    open,
    settings,
    events,
    pref,
    show,
    reload,
    save,
    busy,
  } = useApp()
  const [confirmOtherSessions, confirmSignOut] = useState(false)
  const [q, set] = useState(''),
    term = q.toLowerCase()
  const search = useData<{ rows: import('../shared/model').Item[] }>(
    panel.type === 'search' && term ? 'query?' + new URLSearchParams({ q: term, limit: '6' }) : '',
    100,
  )
  const apps =
    useData<Application[]>(
      panel.type === 'search' && user.role !== 'employee' && !isExternal(user) ? 'apps' : '',
    )?.filter((a) => (a.name + ' ' + a.purpose).toLowerCase().includes(term)) || []
  const matching = term ? search?.rows || [] : items
  const staff = !isExternal(user) && user.role !== 'employee'
  const manages = !!workspace && !externalLogin && user.role === 'admin'
  const destinations =
    !term || isExternal(user)
      ? []
      : [
          ['Automations', 'automations', 'agent event rules automate recurring tasks workflow'],
          ['Team space', 'team', 'channels discussion chat team messages'],
          ...(mailEnabled || window.harbor || window.portable
            ? [['Mail', 'mail', 'inbox email gmail microsoft 365 imap sent']]
            : []),
          ['Team inbox', 'team?kind=mail', 'inbox shared mailbox internal mail'],
          ['Calendar', 'team?kind=mail&view=calendar', 'meetings schedule agenda'],
          ['Pages', 'team?kind=channels&view=pages', 'docs documents word processor'],
          ['Sheets', 'team?kind=channels&view=grid', 'spreadsheet formulas'],
          ['Budget', 'team?kind=channels&view=sheet', 'spreadsheet budget excel'],
          ['Company workspace', 'company', 'business workflows imports'],
          ['People & leave', 'staffing', 'time staffing'],
          ['My requests', 'requests', 'request history'],
          ['My equipment', 'equipment', 'my assets devices hardware'],
          ['Service feedback', 'feedback', 'surveys rate a request'],
          ...(schemas.some((s) => s.key === 'asset' && mayWork(s, user))
            ? [['Equipment audit', 'equipment/audit', 'asset confirmation']]
            : []),
          ['Service catalog', 'catalog', 'order services'],
          ['Learning and updates', 'learn', 'courses lessons announcements'],
          ['Knowledge', 'knowledge', 'articles'],
          ...(staff
            ? [
                ...(toolsFor(user, schemas).length ? [['MCP tools', 'tools', 'tool console']] : []),
                ...(analysisChoices(user, schemas).length
                  ? [['Work insights', 'analysis', 'automation opportunities events exposure']]
                  : []),
                ...schemas.flatMap((s) => {
                  const guide = guideFor(s.key)
                  return guide && mayWork(s, user)
                    ? [[guide.label, 'guides/' + s.key, 'guided ' + s.key]]
                    : []
                }),
                ['Workflow library', 'guides', 'guided workflows processes'],
                ['Data catalog', 'guides/all', 'data fields dictionary'],
                ['All work', 'work', 'team queue'],
                ['My work', 'mine', 'assigned to me'],
                ['Unassigned work', 'work?status=open&owner=-', 'unassigned tickets'],
              ]
            : []),
          ...(user.role === 'admin'
            ? [
                ['Access analyzer', 'access-review', 'permissions'],
                ['Platform studio', 'studio', 'administration'],
              ]
            : []),
          ...(manages
            ? [['Users', 'users', 'manage users accounts people user management add user']]
            : []),
        ].filter(([label, , keywords]) => (label + ' ' + keywords).toLowerCase().includes(term.trim()))
  const services =
    !term || isExternal(user)
      ? []
      : catalog
          .filter((c) => (c.name + ' ' + c.category).toLowerCase().includes(term.trim()))
          .slice(0, 4)
  switch (panel.type) {
    case 'impersonation':
      return <ImpersonationPicker />
    case 'profile':
      if (workspace)
        return (
          <Modal title="My account">
            <div className="modalbody stack">
              <h2>{user.name}</h2>
              <p>
                {workspace} · {user.group} · {roleName(user)}
              </p>
              {manages && (
                <button className="btn" onClick={() => go('users')}>
                  Manage users
                </button>
              )}
              {canImpersonate && (
                <button className="btn" onClick={() => open({ type: 'impersonation' })}>
                  <UsersRound />
                  Impersonate user
                </button>
              )}
              {canRecover && <Recovery enroll />}
              {!window.harbor &&
                !externalLogin &&
                !impersonatedBy &&
                (confirmOtherSessions ? (
                  <div className="stack">
                    <p>
                      Keep this browser signed in and end your other sessions. Your{' '}
                      {passkeys ? 'passkey' : 'workspace key'} will still work.
                    </p>
                    <div className="row wrap">
                      <button
                        className="btn primary"
                        disabled={busy}
                        onClick={async () => {
                          if (await save('session/end-others', {}, 'Other sessions signed out'))
                            confirmSignOut(false)
                        }}
                      >
                        Confirm sign-out
                      </button>
                      <button className="btn" onClick={() => confirmSignOut(false)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button className="btn" onClick={() => confirmSignOut(true)}>
                    End other sessions
                  </button>
                ))}
              {window.harbor ? (
                <>
                  <p>
                    Independent beta. Use fictional data only. Galactique is unaffiliated with
                    ServiceNow.
                  </p>
                  <a className="btn" href="/request">
                    Request an instance
                  </a>
                </>
              ) : impersonatedBy ? (
                <p>Signed in as {impersonatedBy}. Return to admin to manage your session or sign out.</p>
              ) : externalLogin ? (
                <p>Use your company access portal to sign out.</p>
              ) : (
                <button
                  className="btn"
                  onClick={async () => {
                    await api('session/end', {})
                    location.hash = 'overview'
                    location.reload()
                  }}
                >
                  Sign out
                </button>
              )}
            </div>
          </Modal>
        )
      return (
        <Modal title="Switch demo user">
          <div className="modalbody">
            <p>Preview the workspace with a different role.</p>
            <Filter value={q} change={set} hint="Find a name, team or role…" />
            {people
              .filter((p) => (p.name + ' ' + p.group + ' ' + roleName(p)).toLowerCase().includes(term))
              .map((p) => (
                <button
                  key={p.name}
                  className="choice"
                  onClick={() => {
                    localStorage.setItem(personaKey, p.name)
                    location.hash = 'overview'
                    location.reload()
                  }}
                >
                  <Avatar name={p.name} />
                  <div className="grow">
                    {p.name}
                    <small>
                      {p.group} · {roleName(p)}
                    </small>
                  </div>
                  {p.name === user.name && <Check />}
                </button>
              ))}
          </div>
        </Modal>
      )
    case 'alerts':
      return (
        <Modal
          title="Notifications"
          drawer
          extra={
            <button className="link" onClick={() => pref({ read: events[0]?.id || 0 })}>
              Mark all read
            </button>
          }
        >
          <div className="modalbody">
            {events.slice(0, 80).map((e) => (
              <button
                className="choice"
                key={e.id}
                onClick={() => (e.record ? show(e.record) : go('studio/audit'))}
              >
                <Avatar name={e.actor} />
                <div className="grow">
                  {e.text}
                  <small>
                    {e.record || 'Platform'} · {e.actor} · {elapsed(e.at)}
                  </small>
                </div>
                {e.id > settings.read && <i className="dot" />}
              </button>
            ))}
            {!events.length && <Empty>No notifications</Empty>}
          </div>
        </Modal>
      )
    case 'settings':
      return (
        <Modal title={labelFor('Settings')}>
          <div className="modalbody stack">
            {!window.harbor && (
              <label>
                {labelFor('Language and dates')}
                <select
                  value={locale}
                  onChange={(e) => {
                    localStorage.setItem('galactique-language', e.currentTarget.value)
                    location.reload()
                  }}
                >
                  <option value="en-US">English (US)</option>
                  <option value="en-GB">English (UK)</option>
                  <option value="es-ES">Español (España)</option>
                </select>
                <small>
                  {locale === 'es-ES'
                    ? 'Se aplica a la navegación y las fechas de este navegador. Se recargará la página.'
                    : 'Applies to navigation and dates on this browser. Changing it reloads this page.'}
                </small>
              </label>
            )}
            <h3>
              {window.harbor
                ? 'Public demo'
                : internalTesting
                  ? 'Internal testing'
                  : workspace
                    ? 'Customer workspace'
                    : 'Local workspace'}
            </h3>
            <p>
              {window.harbor
                ? 'Reloading clears your copy of the demo.'
                : window.portable
                  ? 'Records are stored in this browser on this device.'
                  : 'Records are stored in PostgreSQL on the workspace server.'}{' '}
              {workspace ? 'Signed in to ' + workspace + '.' : 'This demo supports role previews.'} Use
              sample data only.
            </p>
            <button className="choice" onClick={() => open({ type: 'profile' })}>
              <Avatar name={user.name} />
              <div className="grow">
                {user.name}
                <small>
                  {user.role} · {user.group}
                </small>
              </div>
              <ChevronRight />
            </button>
            <h3>Saved views</h3>
            {settings.views.map((v) => (
              <div className="between" key={v.name}>
                <button className="link" onClick={() => go(v.route)}>
                  {v.name}
                </button>
                <button
                  className="icon"
                  title="Remove"
                  onClick={() => pref({ views: settings.views.filter((a) => a.name !== v.name) })}
                >
                  <X />
                </button>
              </div>
            ))}
            {!settings.views.length && (
              <p>Use the bookmark in any full list to save its filters here.</p>
            )}
            <button
              className="btn"
              onClick={() => {
                reload()
                close()
              }}
            >
              <RefreshCcw />
              Refresh workspace
            </button>
          </div>
        </Modal>
      )
    case 'help':
      return (
        <Modal title="Workspace guide">
          <div className="modalbody stack">
            <h3>Find work</h3>
            <p>
              Press ⌘ K or Ctrl K to search for a record, page or catalog service. Press Escape to
              return.
            </p>
            {manages && (
              <>
                <h3>Manage access</h3>
                <p>
                  Open Users to add a teammate, change their permissions, reset a{' '}
                  {passkeys ? 'passkey' : 'workspace key'} or see account activity.
                </p>
                <button className="btn" onClick={() => go('users')}>
                  Manage users
                </button>
              </>
            )}
            <h3>Try a request</h3>
            <p>
              Order a laptop from the service catalog. Approve the requested item from Approvals, then
              complete its catalog task. The parent request updates automatically.
            </p>
            <h3>Build an app</h3>
            <p>
              In All applications, choose New application. Combine models into shared views and add a
              playbook. Platform studio lets administrators define new models and routing rules.
            </p>
            <button className="btn" onClick={() => go('catalog')}>
              <BookOpen />
              Browse catalog
            </button>
          </div>
        </Modal>
      )
  }
  const creating = panel.type === 'create'
  const types = isExternal(user)
    ? []
    : schemas.filter(
        (s) =>
          ((!creating && user.role !== 'employee') || mayWork(s, user) || intake.includes(s.key)) &&
          [s.label, s.area, s.prefix, s.key].join(' ').toLowerCase().includes(term),
      )
  return (
    <Modal title={creating ? 'Create a record' : 'Search workspace'}>
      <div className="modalbody quick">
        <div className="filter">
          <Search size={18} />
          <input
            autoFocus
            type="search"
            value={q}
            onChange={(e) => set(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key === 'Enter') {
                if (!creating) {
                  const exact = destinations.find(([label]) => label.toLowerCase() === term.trim())
                  if (exact) return go(exact[1])
                }
                const first =
                  matching[0] ||
                  (!creating && term
                    ? (await api('records?limit=1&q=' + encodeURIComponent(term)))[0]
                    : undefined)
                if (!creating && first) {
                  close()
                  show(first)
                } else if (!creating && destinations[0]) {
                  go(destinations[0][1])
                } else if (!creating && services[0]) {
                  close()
                  open({ type: 'order', id: services[0].name })
                } else if (!creating && apps[0]) {
                  go('app/' + apps[0].slug)
                } else if (types[0]) {
                  close()
                  creating ? create(types[0].key) : go('table/' + types[0].key)
                }
              }
            }}
            placeholder={creating ? 'Find a record type…' : 'Search by keyword or number…'}
          />
        </div>
        {!creating && destinations.length > 0 && (
          <>
            <h5>Go to</h5>
            {destinations.slice(0, 10).map(([label, path]) => (
              <button key={path} className="choice" onClick={() => go(path)}>
                <ArrowRight />
                {label}
              </button>
            ))}
          </>
        )}
        {!creating && services.length > 0 && (
          <>
            <h5>Request a service</h5>
            {services.map((c) => (
              <button
                key={c.name}
                className="choice"
                onClick={() => {
                  close()
                  open({ type: 'order', id: c.name })
                }}
              >
                <Plus />
                {c.name}
              </button>
            ))}
          </>
        )}
        {!creating && (
          <>
            {matching.length > 0 && <h5>{term ? 'Records' : 'Recently updated'}</h5>}
            {matching.slice(0, 6).map((r) => (
              <Related key={r.id} r={r} />
            ))}
            {!matching.length &&
              !apps.length &&
              !types.length &&
              !services.length &&
              !destinations.length && <Empty>No matches</Empty>}
          </>
        )}
        {!creating && !!apps.length && (
          <>
            <h5>Applications</h5>
            {apps.slice(0, 4).map((a) => (
              <button className="choice" key={a.slug} onClick={() => go('app/' + a.slug)}>
                <ArrowRight />
                {a.name}
              </button>
            ))}
          </>
        )}
        {types.length > 0 && <h5>Record types</h5>}
        {types.slice(0, creating ? types.length : 8).map((s) => (
          <button
            className="choice"
            key={s.key}
            onClick={() => {
              close()
              creating ? create(s.key) : go('table/' + s.key)
            }}
          >
            <AreaIcon area={s.area} />
            <div className="grow">
              {creating ? singular(s.label) : s.label}
              <small>
                {s.area} · {s.prefix}
              </small>
            </div>
            {creating ? <Plus /> : <ArrowRight />}
          </button>
        ))}
        {creating && !types.length && <Empty>No matching types</Empty>}
      </div>
    </Modal>
  )
}
