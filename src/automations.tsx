import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronRight,
  ClipboardCheck,
  FolderOpen,
  GitBranch,
  History,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Route,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  Zap,
} from 'lucide-react'
import { api, Heading, stamp, useApp } from './common'
import { useData } from './data'
import type { Thread, AgentSummary } from '../shared/agent'
import { groups, priorities } from '../shared/model'
import {
  events,
  eventKeys,
  isFinancial,
  isIncident,
  teamChoices,
  condition,
  effects,
  blankRule,
} from '../shared/automations'
import type {
  Automation,
  AutomationDesk,
  Rule,
  EventKey,
  TestResult,
  LiveRule,
} from '../shared/automations'
import './automations.css'

const starts = ['incident.created', 'journey.onboarding', 'purchase.review'] as const
const icons = [Route, Users, Wallet]
const examples = ['Route critical incidents', 'Add a private HR task', 'Check orders over $5,000']
function Plan({ rule }: { rule: Rule }) {
  return (
    <section className="auPlan">
      <div>
        <span>
          <Zap />
        </span>
        <div>
          <small>When</small>
          <b>{events[rule.event].label}</b>
        </div>
      </div>
      <div>
        <span>
          <GitBranch />
        </span>
        <div>
          <small>Condition</small>
          <b>{condition(rule)}</b>
        </div>
      </div>
      {effects(rule).map((text, i) => (
        <div key={i}>
          <span>
            <ArrowRight />
          </span>
          <div>
            <small>{i ? 'Then' : 'Do this'}</small>
            <b>{text}</b>
          </div>
        </div>
      ))}
    </section>
  )
}
function Fields({ rule: r, update }: { rule: Rule; update: (r: Rule) => void }) {
  const set = (change: Partial<Rule>) => update({ ...r, ...change })
  const team = teamChoices(r.event)
  return (
    <div className="stack auFields">
      <label>
        Rule name
        <input value={r.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} />
      </label>
      <label>
        When
        <select
          value={r.event}
          onChange={(e) => {
            const event = e.target.value as EventKey
            const same = events[event].table === events[r.event].table
            const next = same
              ? { ...r, event }
              : {
                  ...blankRule(event),
                  name: r.name,
                  notice: r.notice,
                  tasks: r.tasks.map((t) => ({
                    ...t,
                    team: teamChoices(event).includes(t.team) ? t.team : teamChoices(event)[0],
                  })),
                }
            if (!same && (r.route || r.priority || r.amount !== null || r.tasks.length)) {
              return
            }
            update(next)
          }}
        >
          {eventKeys.map((k) => (
            <option
              key={k}
              value={k}
              disabled={
                events[k].table !== events[r.event].table &&
                !!(r.route || r.priority || r.amount !== null || r.tasks.length)
              }
            >
              {events[k].label}
            </option>
          ))}
        </select>
      </label>
      {!!(r.route || r.priority || r.amount !== null || r.tasks.length) && (
        <small>Start a new rule to switch record types.</small>
      )}
      {isIncident(r.event) && (
        <div className="row wrap">
          <label className="grow">
            If priority is
            <select value={r.priority} onChange={(e) => set({ priority: Number(e.target.value) })}>
              {['Any', ...priorities].map((v, i) => (
                <option key={v} value={i}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="grow">
            Route to
            <select value={r.route} onChange={(e) => set({ route: e.target.value })}>
              <option value="">Keep current team</option>
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {isFinancial(r.event) && (
        <div className="row wrap">
          <label className="grow">
            If total is
            <select
              value={r.amount === null ? 'any' : r.comparison}
              onChange={(e) =>
                set({
                  amount: e.target.value === 'any' ? null : (r.amount ?? 5000),
                  comparison: e.target.value === 'at least' ? 'at least' : 'over',
                })
              }
            >
              <option value="any">Any amount</option>
              <option value="over">Over</option>
              <option value="at least">At least</option>
            </select>
          </label>
          {r.amount !== null && (
            <label className="grow">
              Amount in USD
              <input
                type="number"
                min="0"
                max="1000000000"
                step=".01"
                value={Number.isNaN(r.amount) ? '' : r.amount}
                onChange={(e) => set({ amount: e.target.valueAsNumber })}
              />
            </label>
          )}
        </div>
      )}
      {r.tasks.map((task, i) => (
        <div key={i} className="auTask stack">
          <div className="between">
            <b>Linked task {i + 1}</b>
            <button
              className="icon"
              title={'Remove task ' + (i + 1)}
              onClick={() => set({ tasks: r.tasks.filter((_, j) => i !== j) })}
            >
              <Trash2 />
            </button>
          </div>
          <label>
            Task title
            <input
              value={task.title}
              maxLength={120}
              onChange={(e) =>
                set({ tasks: r.tasks.map((t, j) => (i === j ? { ...task, title: e.target.value } : t)) })
              }
            />
          </label>
          <label>
            Assigned team
            <select
              value={task.team}
              onChange={(e) =>
                set({ tasks: r.tasks.map((t, j) => (i === j ? { ...task, team: e.target.value } : t)) })
              }
            >
              {team.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
        </div>
      ))}
      {r.tasks.length < 5 && (
        <button
          className="link"
          onClick={() =>
            set({ tasks: [...r.tasks, { title: '', team: isFinancial(r.event) ? 'Finance' : team[0] }] })
          }
        >
          <Plus size={16} /> Add a task
        </button>
      )}
      <label>
        Internal notification (optional)
        <input
          value={r.notice}
          maxLength={240}
          placeholder="Shown in record activity"
          onChange={(e) => set({ notice: e.target.value })}
        />
      </label>
    </div>
  )
}
function Results({ check }: { check: TestResult }) {
  const [selected, pick] = useState(check.cases.findIndex((c) => c.matched))
  const test = check.cases[selected]
  return (
    <div className="auBox stack">
      <div className="between wrap">
        <h2>Test results</h2>
        <span className="auGood">
          <Check size={14} />
          {check.executed ? 'Trial rolled back' : 'Sample preview'}
        </span>
      </div>
      <p>
        {check.executed
          ? 'Tried the rule in isolation with fictional records. No work was saved.'
          : 'Sample conditions and expected outputs. An administrator runs the database test before activation.'}
      </p>
      <div className="auTests">
        {check.cases.map((c, i) => (
          <button key={i} aria-pressed={selected === i} onClick={() => pick(i)}>
            <span>{c.label}</span>
            <b className={c.matched ? 'auYes' : ''}>{c.matched ? 'Runs' : 'Skips'}</b>
            <ChevronRight size={15} />
          </button>
        ))}
      </div>
      <div className="auOutcome" aria-live="polite">
        <b>{test.label}</b>
        {test.matched ? (
          test.outputs.map((o, i) => <p key={i}>{o}</p>)
        ) : (
          <p>No action. {test.reason}.</p>
        )}
      </div>
      {check.warnings.slice(1).map((w) => (
        <p className="auWarn" key={w}>
          {w}
        </p>
      ))}
    </div>
  )
}
const status = (item: Automation) =>
  item.live ? (item.live.active ? 'Active' : 'Paused') + ' · v' + item.live.revision : item.state
export function Automations({ params }: { params: string }) {
  const { user, show, notify, create, reload } = useApp()
  const admin = user.role === 'admin'
  const meta = useData<AgentSummary>('agent')
  const [desk, load] = useState<AutomationDesk>()
  const [tab, view] = useState<'Build' | 'Rules' | 'Activity'>('Build')
  const [item, open] = useState<Automation>()
  const [id, identify] = useState(() => crypto.randomUUID() as string)
  const [draft, set] = useState<Rule>()
  const [undo, remember] = useState<Rule>()
  const [thread, chat] = useState<Thread>()
  const [prompt, type] = useState('')
  const [ai, setAI] = useState(false)
  const [edit, editing] = useState(false)
  const [check, report] = useState<TestResult>()
  const [error, fail] = useState('')
  const [reply, answer] = useState('')
  const [reason, explain] = useState('')
  const [busy, wait] = useState(false)
  const [past, versions] = useState<LiveRule[]>([])
  const locked = item?.state === 'Submitted' || (!admin && !!item?.live)
  const pending = desk?.rules.filter((r) => r.state === 'Submitted').length
  const live = !!(ai && meta?.connected)
  const version = item?.version || 0
  const link = new URLSearchParams(params).get('thread')
  const invalid =
    draft &&
    (!draft.name.trim() ||
      (draft.amount !== null &&
        (!Number.isFinite(draft.amount) ||
          draft.amount < 0 ||
          draft.amount > 1e9 ||
          Math.abs(draft.amount * 100 - Math.round(draft.amount * 100)) > 0.0001)) ||
      !effects(draft).length ||
      draft.tasks.some((t) => !t.title.trim()))
  async function run(fn: () => Promise<void>) {
    if (busy) return
    fail('')
    wait(true)
    try {
      await fn()
    } catch (e: any) {
      fail(e?.issues?.[0]?.message || e.message || 'Could not finish. Reopen the rule and try again.')
    } finally {
      wait(false)
    }
  }
  const refresh = async () => load(await api('automations'))
  useEffect(() => {
    void run(async () => {
      await refresh()
      if (link && /^[\da-f-]{36}$/.test(link)) {
        const t: Thread = await api('agent/' + link)
        if (t.messages.at(-1)?.designing) {
          chat(t)
          set(t.messages.findLast((m) => m.automation)?.automation)
        }
      }
    })
  }, [])
  function change(rule: Rule) {
    set(rule)
    report(undefined)
    fail('')
  }
  function start(r?: Automation) {
    identify(r?.id || crypto.randomUUID())
    open(r)
    set(r?.spec)
    editing(false)
    titleReset()
    view('Build')
    window.scrollTo(0, 0)
  }
  function titleReset() {
    setAI(false)
    chat(undefined)
    answer('')
    remember(undefined)
    type('')
    report(undefined)
    fail('')
    explain('')
    versions([])
  }
  async function ask(text: string, example = false) {
    await run(async () => {
      const prev = thread && thread.messages.length < 20 ? thread : undefined
      const t: Thread = await api('agent' + (prev ? '/' + prev.id : ''), {
        prompt: text,
        version: prev?.version,
        local: example || !live,
        automation: { draft },
      })
      chat(t)
      const m = t.messages.at(-1)!
      if (m.automation) {
        remember(draft)
        change(m.automation)
        editing(false)
        type('')
        answer(draft ? 'Draft revised. Retest the changes.' : 'Draft ready for review.')
      } else answer((draft ? 'The draft is unchanged. ' : '') + m.answer)
    })
  }
  async function command(action: 'test' | 'activate' | 'save' | 'submit' | 'return' | 'pause') {
    await run(async () => {
      const saved = await api('automations', {
        id,
        version,
        action,
        ...(action === 'pause'
          ? {}
          : action === 'return'
            ? { reason }
            : {
                spec: draft,
                ...(['submit', 'activate'].includes(action) ? { stamp: check?.stamp } : {}),
              }),
      })
      if (action === 'test') {
        report(saved)
        editing(false)
        answer('')
        window.scrollTo(0, 0)
        return
      }
      notify(
        {
          activate: 'Rule activated',
          submit: 'Sent for review',
          return: 'Returned to author',
          save: 'Draft saved',
          pause: 'Rule paused',
        }[action],
      )
      start(saved)
      await refresh()
      await reload()
      if (action !== 'save') view('Rules')
    })
  }
  function navigate(next: typeof tab) {
    view(next)
    fail('')
    if (next !== 'Build') void run(refresh)
  }
  function sample(r: Rule) {
    const e = events[r.event]
    const price = String(Math.ceil((r.amount ?? 1000) + 1))
    create(e.table, {
      title: user.managed ? '' : 'Practice · ' + e.domain,
      priority: r.priority || 3,
      fields:
        e.table === 'purchase'
          ? { Product: 'Office chairs', Quantity: '1', 'Unit price': price }
          : e.table === 'invoice'
            ? { Amount: price }
            : e.table === 'journey'
              ? { Employee: user.name, Event: 'Onboarding' }
              : {},
    })
  }
  const rule = draft
  const composer = (
    <>
      {!locked && (
        <div className="auBox stack">
          <div className="row">
            <span className="auLogo">
              <Sparkles />
            </span>
            <div>
              <h2>{draft ? 'Refine with Agent' : 'Describe your rule'}</h2>
              <small>{live ? 'AI drafting' : 'Local drafting · No provider call'}</small>
            </div>
          </div>
          {thread?.messages.at(-1) && <p className="auQuote">{thread.messages.at(-1)?.prompt}</p>}
          {reply && (
            <p className="auAnswer" role="status">
              {reply}
            </p>
          )}
          <textarea
            aria-label="Describe your rule"
            value={prompt}
            maxLength={4000}
            disabled={busy}
            onChange={(e) => type(e.target.value)}
            placeholder={
              draft
                ? isIncident(draft.event)
                  ? 'Only high priority incidents'
                  : isFinancial(draft.event)
                    ? 'Only over $10,000'
                    : 'Add a task for People Ops called "Confirm the mentor"'
                : 'Describe what should happen each time an event occurs, or paste a procedure…'
            }
            rows={draft ? 3 : 5}
          />
          {meta?.connected && (
            <label className="inline">
              <input type="checkbox" checked={ai} onChange={(e) => setAI(e.target.checked)} />
              Use OpenAI · {meta.model}
            </label>
          )}
          {live ? (
            <small>
              OpenAI receives your description, recent drafting turns and rule. Omit sensitive details.
            </small>
          ) : (
            <small>
              Use the example wording or edit the fields. Local commands handle one event and simple
              actions.
            </small>
          )}
          <div className="between wrap">
            {undo ? (
              <button
                className="link"
                disabled={busy}
                onClick={() => {
                  change(undo)
                  remember(undefined)
                  answer('Previous draft restored.')
                }}
              >
                Undo revision
              </button>
            ) : (
              <small>{prompt.length.toLocaleString()} / 4,000</small>
            )}
            <button
              className="btn primary"
              disabled={!prompt.trim() || busy || !!invalid}
              onClick={() => void ask(prompt)}
            >
              {draft ? 'Revise draft' : 'Draft rule'} <ArrowUp />
            </button>
          </div>
        </div>
      )}
      {!draft && (
        <div className="auExamples stack">
          <h3>Try a local example</h3>
          {starts.map((e, i) => {
            const Icon = icons[i]
            return (
              <button key={e} disabled={busy} onClick={() => void ask(events[e].example, true)}>
                <span>
                  <Icon />
                </span>
                <div className="grow">
                  <b>{examples[i]}</b>
                  <small>{events[e].domain}</small>
                </div>
                <ChevronRight size={16} />
              </button>
            )
          })}
        </div>
      )}
      {item && (
        <article className="auBox stack">
          <div className="between wrap">
            <h2>{status(item)}</h2>
            <small>By {item.author}</small>
          </div>
          {item.feedback && <p className="auWarn">{item.feedback}</p>}
          {item.state === 'Submitted' &&
            (admin ? (
              <>
                <p>
                  Check the actions and test before activating. Return it if the author should make
                  changes.
                </p>
                <label>
                  Reason for returning
                  <input value={reason} onChange={(e) => explain(e.target.value)} maxLength={300} />
                </label>
                <button
                  className="btn"
                  disabled={!reason.trim() || busy}
                  onClick={() => command('return')}
                >
                  Return to author
                </button>
              </>
            ) : (
              <p>Waiting for administrator review.</p>
            ))}
          {item.live && admin && (
            <>
              <p>
                {item.live.active
                  ? 'The published version keeps running until paused or replaced.'
                  : 'Paused rules skip new events. Reactivation applies to future events.'}
              </p>
              {item.live.active && (
                <button className="btn" disabled={busy} onClick={() => command('pause')}>
                  <Pause />
                  Pause rule
                </button>
              )}
              <button
                className="link"
                disabled={busy}
                onClick={() => run(async () => versions(await api('automations/' + id + '/versions')))}
              >
                <History size={16} />
                Version history
              </button>
              {past.map((v) => (
                <div key={v.revision} className="auTask stack">
                  <b>
                    Version {v.revision} · {v.by}
                  </b>
                  <p>
                    {events[v.spec.event].label} · {condition(v.spec)}
                  </p>
                  {effects(v.spec).map((e, i) => (
                    <p key={i}>{e}</p>
                  ))}
                  <button
                    className="link"
                    onClick={() => {
                      remember(draft)
                      change(v.spec)
                      editing(false)
                    }}
                  >
                    Load as draft
                  </button>
                </div>
              ))}
            </>
          )}
        </article>
      )}
    </>
  )
  const planPanel = (
    <>
      {!rule ? (
        <div className="auBox stack">
          <div className="between wrap">
            <h2>How it works</h2>
            <span className="badge blue">Example</span>
          </div>
          <Plan
            rule={{
              ...blankRule('incident.created'),
              priority: 1,
              route: 'Infrastructure',
              tasks: [{ title: 'Check customer impact', team: 'Service Desk' }],
            }}
          />
          <p className="auOutcome">
            An administrator tests and activates the rule. Each new critical incident then starts this
            work once, even when nobody has the Agent open.
          </p>
          <details>
            <summary>Start with a form</summary>
            <div className="auOptions">
              {eventKeys.map((e) => (
                <button
                  className="link"
                  key={e}
                  onClick={() => {
                    change(blankRule(e))
                    editing(true)
                  }}
                >
                  {events[e].label}
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
          </details>
        </div>
      ) : (
        <>
          <article className="auBox stack">
            <div className="between wrap">
              <h2>{edit ? 'Edit draft' : rule.name}</h2>
              {!locked && (
                <button
                  className="btn thin"
                  disabled={busy}
                  onClick={() => {
                    if (!edit) report(undefined)
                    editing(!edit)
                  }}
                >
                  {edit ? 'Show plan' : 'Edit details'}
                </button>
              )}
            </div>
            {edit ? (
              <fieldset disabled={busy}>
                <Fields rule={rule} update={change} />
              </fieldset>
            ) : (
              <Plan rule={rule} />
            )}
            <p className="auContext">
              {events[rule.event].context}
              {rule.tasks.length > 0 && rule.event !== 'journey.onboarding'
                ? ' Use task titles the requester can see.'
                : ''}
            </p>
            {undo && (
              <details>
                <summary>Compare with previous draft</summary>
                <Plan rule={undo} />
              </details>
            )}
            {invalid && (
              <small role="alert">
                Add a name, at least one action and a title for each task. Check amounts.
              </small>
            )}
            {(!locked || admin) && (
              <div className="row wrap">
                {!item?.live && !locked && (
                  <button className="btn" disabled={busy || !!invalid} onClick={() => command('save')}>
                    Save draft
                  </button>
                )}
                <button
                  className={'btn ' + (check ? '' : 'primary')}
                  disabled={busy || !!invalid}
                  onClick={() => command('test')}
                >
                  <Play />
                  {check ? 'Retest' : 'Test rule'}
                </button>
              </div>
            )}
          </article>
        </>
      )}
    </>
  )
  const outcome = (
    <>
      {check && (
        <>
          <Results check={check} />
          <div className="auBox stack">
            <p>
              {admin
                ? 'Only future events run this version. Each source record runs the rule once per event type.'
                : 'Share the rule and its actions with administrators. Your private conversation stays with you.'}
            </p>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => command(admin ? 'activate' : 'submit')}
            >
              <ClipboardCheck />
              {admin ? (item?.live ? 'Activate new version' : 'Activate rule') : 'Submit for review'}
            </button>
          </div>
        </>
      )}
    </>
  )
  return (
    <section className="au">
      <Heading title="Automations" sub="Set up a rule once. Matching events run it automatically.">
        {tab !== 'Build' || draft ? (
          <button className="btn primary" disabled={busy} onClick={() => start()}>
            <Plus />
            New rule
          </button>
        ) : null}
      </Heading>
      <div className="auNav between wrap">
        <div className="row">
          {(['Build', 'Rules', 'Activity'] as const)
            .filter((t) => admin || t !== 'Activity')
            .map((t) => (
              <button key={t} disabled={busy} aria-pressed={tab === t} onClick={() => navigate(t)}>
                {t}
                {t === 'Rules' && !!pending && <span>{pending}</span>}
              </button>
            ))}
        </div>
        {tab !== 'Build' ? (
          <button className="link" disabled={busy} onClick={() => void run(refresh)}>
            <RefreshCw size={15} />
            Refresh
          </button>
        ) : (
          <small>{admin ? 'Administrator · Can activate' : 'Administrator review required'}</small>
        )}
      </div>
      {error && (
        <div className="auWarn" role="alert">
          {error}{' '}
          <button className="link" onClick={() => navigate('Rules')}>
            Refresh list
          </button>
        </div>
      )}
      {tab === 'Rules' ? (
        <div className="stack">
          <p>
            {admin
              ? 'Select a rule to review, retest, update or pause it.'
              : 'Your saved drafts and submissions. Only an administrator can activate a rule.'}
          </p>
          {admin && desk?.rules.some((r) => r.live?.active) && (
            <small>New record buttons open a form. Saving it creates real work in this workspace.</small>
          )}
          {!desk?.rules.length && (
            <div className="auBox stack">
              <FolderOpen />
              <h2>No rules here yet</h2>
              <p>Save a draft or send it for review to see it here.</p>
            </div>
          )}
          {desk?.rules.map((r) => (
            <article className="auBox auList between wrap" key={r.id}>
              <div className="stack grow">
                <div className="row wrap">
                  <h2>{r.spec.name}</h2>
                  <span className={r.live?.active ? 'auGood' : 'badge'}>{status(r)}</span>
                </div>
                <p>
                  {events[r.spec.event].label} · {condition(r.spec)}
                </p>
                <small>
                  By {r.author} · {stamp(r.updated)}
                </small>
                {r.feedback && <p>{r.feedback}</p>}
              </div>
              <div className="row wrap">
                {r.live?.active && admin && (
                  <button className="btn" onClick={() => sample(r.spec)}>
                    New{' '}
                    {events[r.spec.event].table === 'journey'
                      ? 'journey'
                      : events[r.spec.event].table === 'purchase'
                        ? 'purchase order'
                        : events[r.spec.event].table}
                  </button>
                )}
                <button className="btn" disabled={busy} onClick={() => start(r)}>
                  {r.state === 'Submitted' && admin ? 'Review' : 'Open rule'}
                  <ChevronRight />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : tab === 'Activity' ? (
        <div className="stack">
          <p>Latest 80 runs. Open a source record or its linked tasks to check the work.</p>
          {!desk?.runs.length && (
            <div className="auBox stack">
              <History />
              <h2>No matching events yet</h2>
              <p>
                Activate a rule, then create or move a record to the matching stage. Refresh here to see
                the result.
              </p>
            </div>
          )}
          {desk?.runs.map((r) => (
            <article key={r.id} className="auBox stack">
              <small>{stamp(r.at)}</small>
              <h2>{r.text}</h2>
              <div className="row wrap">
                <button className="link" onClick={() => show(r.record)}>
                  Source · {r.record}
                </button>
                {r.outputs.map((o) => (
                  <button key={o} className="link" onClick={() => show(o)}>
                    Task · {o}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className={'auGrid' + (check ? ' auChecked' : '')}>
          <div className="stack">
            {check ? (
              <>
                {planPanel}
                <button className="link" disabled={busy} onClick={() => report(undefined)}>
                  ← Back to {locked ? 'review' : 'drafting'}
                </button>
              </>
            ) : (
              composer
            )}
          </div>
          <div className="stack">{check ? outcome : planPanel}</div>
        </div>
      )}
      {busy && (
        <p className="auBusy" role="status">
          Working…
        </p>
      )}
    </section>
  )
}
