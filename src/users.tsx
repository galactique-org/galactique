import { useState } from 'react'
import { ArrowLeft, Check, Copy, KeyRound, RefreshCw, UserPlus, UsersRound } from 'lucide-react'
import { assignable, canApprove, groups, mayWork } from '../shared/model'
import { duties, dutyModels } from '../shared/participation'
import type { Duty } from '../shared/participation'
import type { Account } from '../server/users'
import { api, Avatar, download, Empty, Filter, Heading, Select, stamp, useApp } from './common'
import { useResource } from './data'
import { Queue } from './queue'

const roles: Record<string, string> = {
  employee: 'Employee',
  agent: 'Agent',
  approver: 'Approver',
  developer: 'Developer',
  admin: 'Administrator',
}
const prompts = {
  reset: [
    'Reset key',
    'The current workspace key and all open sessions will stop working. You’ll receive a new key to share privately.',
  ],
  suspend: [
    'Suspend user',
    'This user will be signed out and their key revoked. Their records and history will stay in the workspace.',
  ],
  reactivate: [
    'Reactivate user',
    'This restores the previous permissions and issues a new workspace key. The old key stays disabled.',
  ],
}
type Action = keyof typeof prompts
type Delivery = { account: string; key?: string; invitation?: string; email?: string }
type Editor = Account | 'new'

const countOpen = (u: Account) => Object.values(u.assignments || {}).reduce((sum, n) => sum + n, 0)
const assignmentPath = (account: string) => 'users/' + encodeURIComponent(account)

function Assignments({
  person,
  params,
  back,
}: {
  person: Account
  params?: URLSearchParams
  back?: () => void
}) {
  return (
    <div className="stack usersPage">
      <div>
        {back ? (
          <button type="button" className="link" onClick={back}>
            <ArrowLeft size={16} /> Back to user
          </button>
        ) : (
          <a href="#users" className="link">
            <ArrowLeft size={16} /> All users
          </a>
        )}
      </div>
      <Heading
        title={'Open assignments for ' + person.account}
        sub={
          (person.active ? '' : 'Account suspended. ') +
          'Select records to transfer ownership. Assignment groups stay the same.'
        }
      />
      {countOpen(person) ? (
        <Queue
          path={assignmentPath(person.account)}
          params={params}
          scope={{ owner: person.account, status: 'open' }}
        />
      ) : (
        <div className="card pad">
          <Empty>No open assignments</Empty>
        </div>
      )}
    </div>
  )
}

function AssignmentLink({ person }: { person: Account }) {
  const count = countOpen(person)
  if (!count && ['employee', 'external'].includes(person.role)) return null
  return (
    <a
      className="link"
      href={'#' + assignmentPath(person.account)}
      aria-label={'Open assignments for ' + person.account}
    >
      {count} open {count === 1 ? 'record' : 'records'}
    </a>
  )
}

export function UsersPage({ id, params }: { id?: string; params: URLSearchParams }) {
  const { user, reload, canImpersonate, open, internalTesting } = useApp()
  const canManage = !internalTesting || user.name === 'admin'
  const state = useResource<Account[]>('users')
  const [term, search] = useState('')
  const [status, filter] = useState('')
  const [editing, edit] = useState<Editor>()
  const [delivery, deliver] = useState<Delivery>()
  const [limit, more] = useState(25)
  const [copied, copy] = useState(false)
  const [history, showHistory] = useState(false)
  const rows = state?.data || []
  if (id) {
    const person = rows.find((u) => encodeURIComponent(u.account) === id)
    if (person) return <Assignments person={person} params={params} />
    return (
      <div className="stack usersPage">
        <div>
          <a href="#users" className="link">
            <ArrowLeft size={16} />
            All users
          </a>
        </div>
        <Empty>{state?.error || (state?.data ? 'Account unavailable' : 'Loading assignments…')}</Empty>
      </div>
    )
  }
  const visible = rows.filter(
    (u) =>
      (!status || (u.active ? 'active' : 'suspended') === status) &&
      [u.account, u.group, roles[u.role] || u.role].some((text) =>
        text.toLowerCase().includes(term.trim().toLowerCase()),
      ),
  )
  const active = rows.filter((u) => u.active).length
  if (history) return <AccountHistory back={() => showHistory(false)} />
  if (delivery)
    return (
      <div className="chatPage">
        <Heading
          title={delivery.invitation ? 'Passkey invitation' : 'Workspace key'}
          sub={'Sign-in for ' + delivery.account}
        />
        <section className="card pad stack">
          {delivery.invitation ? (
            <>
              <h2>Invite {delivery.email}</h2>
              <p>
                Verify the recipient before sharing this private link. Anyone with the link and matching
                email can register the first passkey. It expires in 24 hours and works once. No email has
                been sent.
              </p>
            </>
          ) : (
            <>
              <h2>Save this key now</h2>
              <p>
                Share it privately with {delivery.account}. Anyone with this key can sign in as them. You
                won’t be able to view it again after you leave this page.
              </p>
            </>
          )}
          <label>
            {delivery.invitation ? 'Private setup link' : 'New workspace key'}
            <input
              readOnly
              value={delivery.invitation || delivery.key}
              onFocus={(e) => e.target.select()}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <div className="row wrap">
            <button
              className="btn primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(delivery.invitation || delivery.key!)
                  copy(true)
                } catch {
                  document.querySelector<HTMLInputElement>('.chatPage input[readonly]')?.select()
                }
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? 'Copied' : delivery.invitation ? 'Copy link' : 'Copy key'}
            </button>
            <button
              className="btn"
              onClick={() => {
                deliver(undefined)
                copy(false)
              }}
            >
              Done
            </button>
          </div>
        </section>
      </div>
    )
  if (editing)
    return (
      <UserEditor
        current={editing === 'new' ? undefined : editing}
        latest={editing === 'new' ? undefined : rows.find((u) => u.account === editing.account)}
        done={(result) => {
          edit(undefined)
          if (result?.key || result?.invitation) {
            deliver(result)
            search('')
            filter('')
          }
        }}
      />
    )
  return (
    <div className="stack usersPage">
      <Heading
        title="Users"
        sub={
          state?.data
            ? active + ' active · ' + (rows.length - active) + ' suspended'
            : 'Workspace accounts'
        }
      >
        <button className="btn" onClick={() => showHistory(true)}>
          Account activity
        </button>
        {internalTesting && canManage && canImpersonate && !window.harbor && (
          <a className="btn" href="https://admin.galactique.org/">
            Hosting administration
          </a>
        )}
        {canImpersonate && (
          <button className="btn" onClick={() => open({ type: 'impersonation' })}>
            <UsersRound />
            Impersonate user
          </button>
        )}
        {!window.harbor && canManage && (
          <button className="btn primary" onClick={() => edit('new')}>
            <UserPlus />
            Add user
          </button>
        )}
      </Heading>
      {internalTesting && (
        <p>
          {canManage
            ? 'Invite internal testers only. For customer access, approve a separate company instance.'
            : 'Only the hosting owner can manage internal testers.'}
        </p>
      )}
      <section className="card">
        <div className="toolbar userTools">
          <Filter hint="Search by account, role or group" value={term} change={search} />
          <Select
            label="User status"
            value={status}
            onChange={filter}
            placeholder="All statuses"
            options={[
              ['active', 'Active'],
              ['suspended', 'Suspended'],
            ]}
          />
          <button className="btn" title="Refresh users" aria-label="Refresh users" onClick={reload}>
            <RefreshCw />
          </button>
        </div>
        <div className="userLine userHead">
          <span>Account</span>
          <span>Role</span>
          <span>Group</span>
          <span>Status</span>
          <span>Access</span>
        </div>
        {!state?.data ? (
          <p className="pad">{state?.error || 'Loading users…'}</p>
        ) : !visible.length ? (
          <Empty>No matching users</Empty>
        ) : (
          visible.slice(0, limit).map((u) => (
            <div key={u.account} className="userLine">
              <div className="row">
                <Avatar name={u.account} />
                <div className="userName">
                  <b>
                    {u.account}
                    {u.account === user.name && <small> (you)</small>}
                  </b>
                  <AssignmentLink person={u} />
                </div>
              </div>
              <span>{roles[u.role] || u.role}</span>
              <span>{u.group}</span>
              <div>
                <span className={'badge ' + (u.active ? 'green' : 'orange')}>
                  <i />
                  {u.active ? 'Active' : 'Suspended'}
                </span>
              </div>
              {u.editable ? (
                <button className="btn thin" aria-label={'Manage ' + u.account} onClick={() => edit(u)}>
                  Manage
                </button>
              ) : (
                <small>{u.account === user.name ? 'Your account' : 'Server managed'}</small>
              )}
            </div>
          ))
        )}
        {visible.length > limit && (
          <div className="pad">
            <button className="btn" onClick={() => more(limit + 25)}>
              Show more users
            </button>
          </div>
        )}
      </section>
      <small>
        {window.harbor
          ? 'This demo has a fixed roster. Choose Impersonate user to try a role.'
          : 'The original administrator and accounts provisioned on the server are protected. You can manage accounts added here.'}
      </small>
    </div>
  )
}

function UserEditor({
  current,
  latest,
  done,
}: {
  current?: Account
  latest?: Account
  done: (result?: Delivery) => void
}) {
  const { save, busy, schemas, byKey, passkeys } = useApp()
  const [email, setEmail] = useState(current?.email || '')
  const labels = passkeys
    ? {
        reset: [
          'Reset passkey',
          'Verify the recipient first. This signs them out, revokes their current passkey and issues a new private setup link.',
        ],
        suspend: [
          'Suspend user',
          'This signs the user out and revokes their passkey and any pending invitations. Records stay in the workspace.',
        ],
        reactivate: [
          'Reactivate user',
          'Restore the previous permissions and issue a new passkey invitation.',
        ],
      }
    : prompts
  const address = (
    <label>
      Sign-in email
      <input
        name="email"
        type="email"
        autoComplete="off"
        required
        maxLength={254}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
    </label>
  )
  const [account, name] = useState(current?.account || '')
  const [role, setRole] = useState(current?.role || 'employee')
  const [group, setGroup] = useState(current?.group || 'Operations')
  const [scope, setScope] = useState<Duty[]>(current?.duties || [])
  const [models, setModels] = useState<string[]>(current?.models || [])
  const [action, ask] = useState<Action>()
  const [reviewing, review] = useState(false)
  const [confirm, approve] = useState(false)
  const [term, search] = useState('')
  const staff = ['agent', 'approver', 'developer'].includes(role)
  const missing = staff && !scope.length && !models.length
  const toggle = <T extends string>(items: T[], key: T) =>
    items.includes(key) ? items.filter((i) => i !== key) : [...items, key]
  const proposed = {
    name: account,
    managed: true,
    role,
    group,
    duties: staff ? scope : undefined,
    models: staff ? models : undefined,
  }
  const selected = new Set([...models, ...scope.flatMap(dutyModels)])
  const restricted = schemas.filter((s) => selected.has(s.key) && !mayWork(s, proposed))
  const approvals = schemas.filter((s) => s.gate && canApprove(s, proposed))
  const owner = latest || current
  const openCount = owner ? countOpen(owner) : 0
  const affected = Object.entries(owner?.assignments || {}).reduce(
    (sum, [key, n]) => sum + (!byKey[key] || !assignable(byKey[key], proposed) ? n : 0),
    0,
  )
  const changed =
    !current ||
    role !== current.role ||
    group !== current.group ||
    (staff &&
      (scope.length !== current.duties.length ||
        scope.some((d) => !current.duties.includes(d)) ||
        models.length !== current.models.length ||
        models.some((m) => !current.models.includes(m))))
  async function submit(kind: Action | 'create' | 'update') {
    const profile =
      kind === 'create' || kind === 'update'
        ? {
            role,
            group,
            ...(staff && scope.length ? { duties: scope } : {}),
            ...(staff && models.length ? { models } : {}),
          }
        : undefined
    const result = await save(
      'users',
      {
        action: kind,
        account,
        profile,
        ...(passkeys && ['create', 'reset', 'reactivate'].includes(kind) ? { email: email.trim() } : {}),
        revision: current?.revision || 0,
      },
      kind === 'update' ? 'User updated' : kind === 'suspend' ? 'User suspended' : '',
    )
    if (result) done(result)
  }
  if (reviewing && owner) return <Assignments person={owner} back={() => review(false)} />
  return (
    <div className="chatPage userEditor">
      <div>
        <button className="link" disabled={busy} onClick={() => done()}>
          <ArrowLeft size={16} />
          All users
        </button>
      </div>
      <Heading
        title={current ? current.account : 'Add user'}
        sub={
          current
            ? roles[current.role] +
              ' · ' +
              current.group +
              ' · ' +
              (current.active ? 'Active' : 'Suspended')
            : passkeys
              ? 'Choose a role and create a private passkey invitation.'
              : 'Create a workspace account and issue a private sign-in key.'
        }
      />
      {openCount > 0 && action !== 'reset' && (
        <section className="card pad stack">
          <h2>
            {openCount} open {openCount === 1 ? 'assignment' : 'assignments'}
          </h2>
          {action === 'suspend' || !current?.active ? (
            <p>Suspension leaves records assigned to this account. You can transfer them at any time.</p>
          ) : affected > 0 ? (
            <p role="status">
              With these permissions, {account} would be ineligible for {affected} of these assignments.
              Saving won’t transfer them.
            </p>
          ) : null}
          <div>
            <button className="link" disabled={busy} onClick={() => review(true)}>
              Review and reassign
            </button>
          </div>
        </section>
      )}
      {action ? (
        <section className="card pad stack">
          <h2>
            {labels[action][0]} for {account}?
          </h2>
          <p>{labels[action][1]}</p>
          {passkeys && action !== 'suspend' && address}
          <div className="row wrap">
            <button
              className="btn primary"
              disabled={busy || !!(passkeys && action !== 'suspend' && !email.trim())}
              onClick={() => submit(action)}
            >
              Confirm {labels[action][0].toLowerCase()}
            </button>
            <button className="btn" disabled={busy} onClick={() => ask(undefined)}>
              Cancel
            </button>
          </div>
        </section>
      ) : (
        <>
          {(!current || current.active) && (
            <form
              className="card pad stack"
              onSubmit={(e) => {
                e.preventDefault()
                if (!missing && changed) void submit(current ? 'update' : 'create')
              }}
            >
              {!current && (
                <label>
                  Account name
                  <input
                    autoFocus
                    value={account}
                    required
                    autoComplete="off"
                    maxLength={80}
                    pattern="[a-z][a-z0-9_.@\x2d]{1,79}"
                    title="Start with a lowercase letter. Use 2–80 lowercase letters, numbers, dots, hyphens, underscores or @."
                    placeholder="e.g. sam.taylor"
                    onChange={(e) => name(e.target.value)}
                  />
                  <small>
                    Use 2–80 characters, beginning with a lowercase letter. The account name is
                    permanent.
                  </small>
                </label>
              )}
              {!current && passkeys && address}
              <div className="formgrid">
                <label>
                  Role
                  <Select
                    label="Role"
                    value={role}
                    options={Object.entries(roles)}
                    onChange={(r) => {
                      setRole(r)
                      approve(false)
                    }}
                  />
                </label>
                <label>
                  Group
                  <Select label="Group" value={group} options={groups} onChange={setGroup} />
                </label>
              </div>
              {role === 'admin' && current?.role !== 'admin' && (
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={confirm}
                    required
                    onChange={(e) => approve(e.target.checked)}
                  />
                  Grant full administrator access, including user management
                </label>
              )}
              {staff && (
                <>
                  <div>
                    <h2>Responsibilities</h2>
                    <p>
                      Choose one or more responsibilities or record types. Private records still require
                      the right group.
                    </p>
                  </div>
                  <div className="scopeOptions">
                    {(Object.keys(duties) as Duty[]).map((id) => (
                      <label key={id} className="inline">
                        <input
                          type="checkbox"
                          checked={scope.includes(id)}
                          onChange={() => setScope(toggle(scope, id))}
                        />
                        {duties[id][0]}
                      </label>
                    ))}
                  </div>
                  <details>
                    <summary>Individual record types ({models.length})</summary>
                    <Filter hint="Find record types" value={term} change={search} />
                    <div className="scopeOptions">
                      {schemas
                        .filter((s) =>
                          (s.label + ' ' + s.key).toLowerCase().includes(term.toLowerCase()),
                        )
                        .map((s) => (
                          <label key={s.key} className="inline">
                            <input
                              type="checkbox"
                              checked={models.includes(s.key)}
                              onChange={() => setModels(toggle(models, s.key))}
                            />
                            {s.label}
                          </label>
                        ))}
                    </div>
                  </details>
                  {!!restricted.length && (
                    <div className="notice" role="status">
                      <b>Group restrictions</b>
                      <p>These selections won’t grant staff access in {group}.</p>
                      {restricted.map((s) => (
                        <p key={s.key}>
                          {s.label} · Required group {s.group}
                        </p>
                      ))}
                    </div>
                  )}
                  {role === 'approver' && (
                    <small>
                      {approvals.length
                        ? 'Eligible for independent review of ' +
                          approvals.map((s) => s.label).join(', ') +
                          '.'
                        : 'No approval steps are available with this selection.'}
                    </small>
                  )}
                </>
              )}
              {current && (
                <small>
                  Saving permissions ends this user’s sessions and clears their cached agent
                  conversations. Their {passkeys ? 'passkey' : 'workspace key'} stays valid.
                </small>
              )}
              <div className="row wrap">
                <button className="btn primary" disabled={busy || missing || !changed}>
                  {current ? 'Save changes' : 'Create user'}
                </button>
                <button className="btn" type="button" disabled={busy} onClick={() => done()}>
                  Cancel
                </button>
              </div>
            </form>
          )}
          {current && (
            <section className="card pad stack">
              <h2>Sign-in access</h2>
              <div className="row wrap">
                {current.active ? (
                  <>
                    <button className="btn" onClick={() => ask('reset')}>
                      <KeyRound />
                      {labels.reset[0]}
                    </button>
                    <button className="btn danger" onClick={() => ask('suspend')}>
                      Suspend user
                    </button>
                  </>
                ) : (
                  <button className="btn primary" onClick={() => ask('reactivate')}>
                    Reactivate user
                  </button>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}

const verbs: Record<string, string> = {
  LOGIN: 'Signed in',
  LOGOUT: 'Signed out',
  END_OTHERS: 'Signed out other sessions',
  IMPERSONATE: 'Started impersonating',
  END_IMPERSONATION: 'Stopped impersonating',
  ACTING: 'All impersonation activity',
  ENROLL: 'Saved recovery code for',
  RECOVER: 'Recovered access for',
  JOIN: 'Added from directory',
  MOVE: 'Changed directory access for',
  LEAVE: 'Removed from directory',
  RETURN: 'Restored directory access for',
  CREATE: 'Created user',
  UPDATE: 'Updated user',
  RESET: 'Reset access for',
  REGISTER_PASSKEY: 'Registered a passkey for',
  SUSPEND: 'Suspended user',
  REACTIVATE: 'Reactivated user',
}
type Activity = {
  id: string
  at: number
  actor: string
  verb: string
  route: string
  administrator?: string
}
function AccountHistory({ back }: { back: () => void }) {
  const { notify } = useApp()
  const [term, search] = useState('')
  const [verb, filter] = useState('')
  const [pages, turn] = useState<string[]>([])
  const [exporting, setExporting] = useState(false)
  const path = (before = '', limit = 26) =>
    'users/activity?' +
    new URLSearchParams({
      q: term,
      verb,
      limit: String(limit),
      ...(before ? { before } : {}),
    })
  const state = useResource<Activity[]>(path(pages.at(-1)), 120)
  const rows = state?.data
  async function exportHistory() {
    setExporting(true)
    try {
      const output: Activity[] = []
      for (;;) {
        const page: Activity[] = await api(path(output.at(-1)?.id, 100))
        output.push(...page)
        if (output.length > 10000) throw Error('Narrow your filters to export up to 10,000 events.')
        if (page.length < 100) break
      }
      download('account-activity.json', JSON.stringify(output, null, 2))
      notify(output.length + ' events exported')
    } catch (e: any) {
      notify(e.message, true)
    } finally {
      setExporting(false)
    }
  }
  return (
    <div className="stack usersPage">
      <div>
        <button className="link" onClick={back}>
          <ArrowLeft size={16} /> All users
        </button>
      </div>
      <Heading
        title="Account activity"
        sub="Search by the person who acted or the account they changed."
      >
        <button className="btn" disabled={exporting || !rows?.length} onClick={exportHistory}>
          {exporting ? 'Exporting…' : 'Export filtered JSON'}
        </button>
      </Heading>
      <section className="card">
        <div className="toolbar userTools">
          <Filter
            hint="Search account activity…"
            value={term}
            change={(v) => {
              search(v)
              turn([])
            }}
          />
          <Select
            label="Account action"
            placeholder="All actions"
            options={Object.entries(verbs)}
            value={verb}
            onChange={(v) => {
              filter(v)
              turn([])
            }}
          />
        </div>
        {state?.error ? (
          <p role="alert" className="pad">
            {state.error}
          </p>
        ) : !rows ? (
          <p className="pad">Loading activity…</p>
        ) : !rows.length ? (
          <Empty>No account activity</Empty>
        ) : (
          rows.slice(0, 25).map((row) => (
            <div className="appLine activityEntry" key={row.id}>
              <div>
                {row.administrator ? (
                  <>
                    <b>{row.administrator}</b> · {row.route === 'session' ? verbs[row.verb] : 'Acted as'}{' '}
                    <b>{row.actor}</b>
                    {row.route !== 'session' && ' · ' + row.verb + ' ' + row.route}
                  </>
                ) : (
                  <>
                    <b>{row.actor}</b> · {verbs[row.verb] || row.verb}{' '}
                    {row.route.startsWith('users/') && <b>{row.route.slice(6)}</b>}
                  </>
                )}
              </div>
              <small>{stamp(row.at)}</small>
            </div>
          ))
        )}
        <div className="pager">
          <button className="btn thin" disabled={!pages.length} onClick={() => turn(pages.slice(0, -1))}>
            Newer
          </button>
          <span>Page {pages.length + 1}</span>
          <button
            className="btn thin"
            disabled={!rows || rows.length <= 25}
            onClick={() => rows && turn([...pages, rows[24].id])}
          >
            Older
          </button>
        </div>
      </section>
    </div>
  )
}
