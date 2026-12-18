import { useState } from 'react'
import {
  Activity,
  Users,
  Handshake,
  ShoppingCart,
  Layers,
  ShieldCheck,
  Wrench,
  Shield,
  Scale,
  Factory,
  Headphones,
  Network,
  Blocks,
  ArrowUpRight,
  Plus,
  Play,
  Workflow,
  Check,
  Download,
  PenLine,
  Clock,
  ArrowRight,
} from 'lucide-react'
import { criteria } from '../shared/apps'
import type { Application, Run } from '../shared/apps'
import { mayWork } from '../shared/model'
import { useApp, Empty, Filter, Heading, Select, download, elapsed } from './common'
import { useData } from './data'
import { Queue } from './queue'
import { Designer } from './designer'
const icons = new Map([
  ['restore', Activity],
  ['first-day', Users],
  ['launch', Handshake],
  ['procure', ShoppingCart],
  ['release', Layers],
  ['assure', ShieldCheck],
  ['dispatch', Wrench],
  ['response', Shield],
  ['contracts', Scale],
  ['operations', Factory],
  ['frontline', Headphones],
  ['estate', Network],
] as const)
export function AppIcon({ slug }: { slug: string }) {
  const Icon = (icons as Map<string, typeof Activity>).get(slug) || Blocks
  return <Icon size={20} />
}
type Props = { apps?: Application[]; mode: string; slug: string; path: string; params: URLSearchParams }
export function Applications({ apps, mode, slug, path, params }: Props) {
  const { user, byKey, busy, save, go, create } = useApp()
  const [q, search] = useState(''),
    [kind, filter] = useState('')
  const [token, start] = useState(''),
    [name, change] = useState('')
  const target = apps?.find((x) => x.slug === slug)
  const policyPath =
    target?.steps.length &&
    user.role !== 'employee' &&
    target.steps.every((s) => byKey[s.model] && mayWork(byKey[s.model], user))
      ? 'launch-policy/' + target.slug
      : ''
  const policy = useData<{ version: number; paused: boolean; reason?: string; actor?: string }>(
    policyPath,
  )
  const admin = user.role === 'admin'
  if (!apps) return <p>Loading applications…</p>
  const a = apps.find((x) => x.slug === slug)
  if (slug && !a) return <Empty>Application unavailable</Empty>
  if (mode === 'design') return <Designer apps={apps} original={a} />
  if (!a) {
    const list = apps.filter(
      (x) =>
        (
          x.name +
          ' ' +
          x.purpose +
          ' ' +
          x.views.map((v) => v.name + ' ' + v.models.map((m) => byKey[m]?.label).join(' ')).join(' ')
        )
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        (!kind || (kind === 'With playbooks' ? x.steps.length : !x.steps.length)),
    )
    return (
      <>
        <Heading
          title="All applications"
          sub="Choose a goal to see the work, people and decisions involved."
        >
          <a href="#library" className="btn">
            <Layers />
            Model library
          </a>
          {(admin || user.role === 'developer') && (
            <a href="#design" className="btn primary">
              <Plus />
              New application
            </a>
          )}
        </Heading>
        <div className="toolbar">
          <Filter value={q} change={search} hint="Find an application or model…" />
          <Select
            value={kind}
            label="Application type"
            placeholder="All applications"
            options={['With playbooks', 'Views only']}
            onChange={filter}
          />
        </div>
        <div className="applicationGrid">
          {list.map((x) => (
            <a className="card pad appTile" key={x.slug} href={'#app/' + x.slug}>
              <div className="appLine">
                <span className="tileIcon">
                  <AppIcon slug={x.slug} />
                </span>
                <ArrowUpRight size={18} />
              </div>
              <h2>{x.name}</h2>
              <p>{x.purpose}</p>
              <div className="tileStats">
                <Layers size={15} />
                {x.views.length} {x.views.length === 1 ? 'view' : 'views'}
                {!!x.steps.length && (
                  <>
                    <Workflow size={16} />
                    {x.steps.length} {x.steps.length === 1 ? 'step' : 'steps'}
                  </>
                )}
                <span>v{x.revision}</span>
              </div>
            </a>
          ))}
        </div>
        {!list.length && <Empty>No matching applications</Empty>}
      </>
    )
  }
  const url = 'app/' + a.slug,
    section = path.split('/')[2]
  const runs = user.role !== 'employee' && section === 'runs'
  const index = Number(section) || 0,
    v = a.views[index] || a.views[0]
  const launchable =
    a.steps.length > 0 &&
    user.role !== 'employee' &&
    a.steps.every((s) => byKey[s.model] && mayWork(byKey[s.model], user))
  const options = v.models.filter(
    (k) =>
      byKey[k] &&
      (mayWork(byKey[k], user) ||
        ['incident', 'hr_case', 'case', 'workplace', 'reservation'].includes(k)),
  )
  return (
    <>
      <Heading title={a.name} sub={a.purpose}>
        {(admin || (user.role === 'developer' && a.slug.startsWith('dev-'))) && (
          <a className="btn" href={'#design/' + slug}>
            <PenLine />
            Edit application
          </a>
        )}
        {launchable && policy && !policy.paused && (
          <button className="btn primary" onClick={() => start(crypto.randomUUID())}>
            <Play />
            Start playbook
          </button>
        )}
      </Heading>
      {policy?.paused && (
        <p role="status" className="notice">
          New runs are paused. Existing runs can continue.
        </p>
      )}
      {admin && policy && (
        <details className="card pad" key={policyPath + policy.version}>
          <summary>Playbook launch policy · {policy.paused ? 'Paused' : 'Active'}</summary>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const reason = new FormData(e.currentTarget).get('reason')
              if (
                await save(
                  policyPath,
                  { version: policy.version, paused: !policy.paused, reason },
                  'Launch policy updated',
                )
              )
                start('')
            }}
          >
            {policy.reason && (
              <p>
                {policy.actor} · {policy.reason}
              </p>
            )}
            <p>This changes future launches on all revisions. Existing runs continue.</p>
            <label>
              Reason for change
              <input name="reason" required minLength={3} maxLength={240} />
            </label>
            <button className="btn" disabled={busy}>
              {policy.paused ? 'Resume new runs' : 'Pause new runs'}
            </button>
          </form>
        </details>
      )}
      {token && policy && !policy.paused && (
        <form
          className="card pad launchForm"
          onSubmit={async (e) => {
            e.preventDefault()
            const r: Run = await save(
              'apps/' + a.slug + '/start',
              { name, token, revision: a.revision },
              'Playbook started',
            )
            if (r) {
              change('')
              start('')
              go(url + '/runs/' + r.id)
            }
          }}
        >
          <h2>
            Start {a.name.toLowerCase()} · v{a.revision}
          </h2>
          <p>
            {a.steps.length} steps, starting with{' '}
            {a.steps
              .filter((s) => !s.after.length)
              .map((s) => s.title)
              .join(', ')}
            .
          </p>
          <div className="appLine">
            <input
              autoFocus
              aria-label="Run name"
              required
              placeholder="Name this run"
              maxLength={80}
              value={name}
              onChange={(e) => change(e.target.value)}
            />
            <button disabled={busy} className="btn primary">
              Launch
            </button>
            <button type="button" className="btn" onClick={() => start('')}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="tabs studio appTabs">
        {a.views.map((l, i) => (
          <a key={l.name} className={!runs && v === l ? 'on' : ''} href={'#' + url + '/' + i}>
            {l.name}
          </a>
        ))}
        {user.role !== 'employee' && (
          <a href={'#' + url + '/runs'} className={runs ? 'on' : ''}>
            Playbook runs
          </a>
        )}
      </div>
      {runs ? (
        <RunList app={a} selected={path.split('/')[3]} />
      ) : (
        <>
          <div className="appLine lensInfo">
            <span>
              <b>{v.filter}</b> · {v.models.map((m) => byKey[m]?.label).join(' / ')}
            </span>
            {options.length > 0 && (
              <Select
                value=""
                placeholder="Create record…"
                label="Create in this view"
                options={options.map((m) => [m, byKey[m].label])}
                onChange={(k) => {
                  if (k) create(k)
                }}
              />
            )}
          </div>
          <Queue path={path} params={params} scope={criteria(v)} />
        </>
      )}
      <div className="appLine appMetadata">
        <span>
          Revision {a.revision}
          {!!a.dependencies.length &&
            ' · Requires ' + a.dependencies.map((k) => apps.find((x) => x.slug === k)?.name).join(', ')}
        </span>
        <button
          className="link row"
          onClick={() => download(slug + '-v' + a.revision + '.json', JSON.stringify(a, null, 2))}
        >
          <Download size={15} />
          Export application
        </button>
      </div>
    </>
  )
}
function RunList({ app, selected }: { app: Application; selected?: string }) {
  const { save, show, user, busy, byKey } = useApp()
  const list = useData<Run[]>('runs?app=' + app.slug)
  const older = useData<Run>(
    selected && list && !list.find((r) => r.id === selected) ? 'runs/' + selected : '',
  )
  const [confirm, ask] = useState(false)
  if (!list) return <p>Loading runs…</p>
  const run = selected ? list.find((r) => r.id === selected) || older : list[0]
  const manage = run && (user.role === 'admin' || user.name === run.actor)
  if (!list.length && !run)
    return <Empty>No runs yet. Start a playbook to coordinate work across teams.</Empty>
  return (
    <div className="runGrid">
      <section className="card pad runList">
        <h2>Recent runs</h2>
        {list.map((r) => (
          <a
            key={r.id}
            href={'#app/' + app.slug + '/runs/' + r.id}
            className={run?.id === r.id ? 'activeRun' : ''}
          >
            <b>{r.name}</b>
            <p>
              {r.state} · {elapsed(r.updated)} · v{r.revision}
            </p>
            <progress
              max={r.steps.length}
              value={r.steps.filter((s) => s.state === 'Completed').length}
            />
          </a>
        ))}
      </section>
      {run && run.slug === app.slug && (
        <section className="card pad">
          <div className="appLine">
            <h2>{run.name}</h2>
            <span
              className={
                'badge ' +
                (run.state === 'Completed' ? 'green' : run.state === 'Running' ? 'blue' : 'orange')
              }
            >
              {run.state}
            </span>
          </div>
          <p>
            Started by {run.actor} · v{run.revision} · {new Date(run.created).toLocaleString()}
          </p>
          <ol className="runSteps">
            {run.steps.map((s, i) => (
              <li key={i}>
                <span className={'stepMark ' + s.state}>
                  {s.state === 'Completed' ? (
                    <Check size={17} />
                  ) : s.state === 'Scheduled' ? (
                    <Clock size={17} />
                  ) : (
                    i + 1
                  )}
                </span>
                <div>
                  <b>{s.title}</b>
                  <p>
                    {s.group || byKey[s.model]?.group} · {s.state}
                    {s.completeAt && s.state === 'Active' ? ' until ' + s.completeAt : ''}
                    {s.scheduled && s.state === 'Scheduled'
                      ? ' for ' + new Date(s.scheduled).toLocaleString()
                      : ''}
                    {s.state === 'Waiting'
                      ? ' for ' + s.after.map((j) => run.steps[j].title).join(' + ')
                      : ''}
                    {s.notes ? ' · ' + s.notes : ''}
                  </p>
                </div>
                {s.record && (
                  <button className="btn" onClick={() => show(s.record!)}>
                    {s.record}
                    <ArrowRight />
                  </button>
                )}
              </li>
            ))}
          </ol>
          {manage && ['Running', 'Blocked'].includes(run.state) && (
            <div className="appLine">
              {run.state === 'Blocked' && (
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() =>
                    save(
                      'runs/' + run.id,
                      { version: run.version, action: 'retry' },
                      'Blocked steps restarted',
                    )
                  }
                >
                  Retry blocked steps
                </button>
              )}
              {!confirm ? (
                <button className="btn" onClick={() => ask(true)}>
                  Stop run
                </button>
              ) : (
                <>
                  <p>Work already assigned will remain open.</p>
                  <button className="btn" onClick={() => ask(false)}>
                    Keep running
                  </button>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={async () => {
                      await save(
                        'runs/' + run.id,
                        { version: run.version, action: 'stop' },
                        'Run stopped',
                      )
                      ask(false)
                    }}
                  >
                    Confirm stop
                  </button>
                </>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
