import { controllerAccess } from '../shared/ledger'
import { productName } from '../shared/brand'
import { salesAccess } from '../shared/revenue'
import { CalendarExport } from './visits'
import { appointment } from '../shared/calendar'
import { Handoff } from './support'
import type { Item } from '../shared/model'
import type { Duty } from '../shared/participation'
import { mayWork } from '../shared/model'
import { money } from '../shared/logic'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  ArrowUpRight,
  Sparkles,
  Plus,
  Check,
  LoaderCircle,
  ChevronRight,
  MessagesSquare,
} from 'lucide-react'
import { useApp, Heading, elapsed } from './common'
import { useData, useResource } from './data'
import type { Message, Thread, AgentSummary } from '../shared/agent'
import { suggestions } from '../shared/agent'
import type { Application } from '../shared/apps'
import { Queue } from './queue'

function Turn({ message: m, act }: { message: Message; act: (action: 'apply' | 'dismiss') => void }) {
  const { show, busy, byKey } = useApp()
  return (
    <article className="turn">
      <div className="asked">{m.prompt}</div>
      <div className="row">
        <Sparkles size={16} color="var(--blue)" />
        <b>{m.provider === 'Local' ? 'Local commands' : productName + ' Agent'}</b>
        <small>{elapsed(m.at)}</small>
      </div>
      <div className="reply">{m.answer}</div>
      {m.handoff?.kind === 'business' ? (
        <a
          className="btn"
          href={
            '#' +
            (
              {
                company: 'company',
                expenses: 'staffing/expenses',
                time: 'staffing/time',
                hiring: 'staffing/hiring',
                leave: 'staffing',
                moves: 'staffing/moves',
                ledger: 'ledger',
                forecast: 'revenue/forecast',
                leads: 'revenue',
                staging: 'studio/staging',
              } as const
            )[m.handoff.page] +
            (m.handoff.query ? '?' + m.handoff.query : '')
          }
        >
          {
            (
              {
                company: 'Company workspace',
                expenses: 'Expenses',
                time: 'Shifts & time',
                hiring: 'Hiring',
                leave: 'My leave',
                moves: 'Transfers',
                ledger: 'General ledger',
                forecast: 'Sales forecast',
                leads: 'Sales pipeline',
                staging: 'Incident staging',
              } as const
            )[m.handoff.page]
          }{' '}
          <ArrowUpRight />
        </a>
      ) : m.handoff?.kind === 'migration' ? (
        <a className="btn" href="#studio/migration">
          Open migration assessment <ArrowUpRight />
        </a>
      ) : (
        m.handoff && <SuggestedAction action={m.handoff} />
      )}
      {!!m.sources.length && (
        <div className="sources">
          {m.sources.map((s) => (
            <button key={s.id} onClick={() => show(s.id)}>
              <span>{s.id}</span>
              <b>{s.title}</b>
              <small>{s.state}</small>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
      {!!m.tools.length && <small>Lookups · {m.tools.join(' / ')}</small>}
      {!!m.plan.length && (
        <div className="proposal">
          <h3>
            {m.status === 'proposed'
              ? 'Review changes'
              : m.status === 'applied'
                ? 'Applied'
                : 'Dismissed'}
          </h3>
          {m.plan.map((s, i) => (
            <div key={i}>
              <b>
                {i + 1}.{' '}
                {s.action === 'companyStep'
                  ? 'Company workflow'
                  : s.action === 'submitTime'
                    ? 'Submit time'
                    : s.action === 'convertLead'
                      ? 'Convert lead'
                      : s.action === 'requestLeave'
                        ? 'Request leave'
                        : s.action}{' '}
                {s.target}
              </b>
              <dl>
                {Object.entries(s.data).map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{typeof value === 'string' ? value : JSON.stringify(value, null, 2)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
          {m.status === 'proposed' && !!m.impact?.length && (
            <div className="impact">
              <b>Expected changes to visible records</b>
              {m.impact.map((r, i) => (
                <div key={i}>
                  <p>
                    {r.id || 'New'} · {byKey[r.table]?.label || r.table}
                  </p>
                  <b>
                    {r.title}
                    {r.cost !== undefined ? ' · Estimated total ' + money(r.cost) : ''}
                  </b>
                  <p>
                    {[r.state, r.approval && 'Approval ' + r.approval, r.group, r.owner]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          )}
          {m.status === 'proposed' && (
            <>
              <p>
                Check every value. Applying runs all steps together and can trigger workflows. This
                proposal expires after 15 minutes.
              </p>
              <div className="row wrap">
                <button className="btn primary" disabled={busy} onClick={() => act('apply')}>
                  <Check />
                  Apply changes
                </button>
                <button className="btn" disabled={busy} onClick={() => act('dismiss')}>
                  Dismiss
                </button>
              </div>
            </>
          )}
          {m.results?.map((r, i) =>
            r.route ? (
              <a className="link" key={i} href={'#' + r.route}>
                {r.label} ↗
              </a>
            ) : r.record ? (
              <button className="link" key={i} onClick={() => show(r.record!)}>
                Open {r.label} ↗
              </button>
            ) : (
              <span key={i}>{r.label}</span>
            ),
          )}
        </div>
      )}
    </article>
  )
}
export function Agent({
  id,
  record,
  mini = false,
  duty,
}: {
  id?: string
  record?: string
  mini?: boolean
  duty?: Duty
}) {
  const { user, go, busy, save, show, byKey, open, impersonatedBy } = useApp()
  const contextual = useData<Item>(
    record && /^[A-Z]{2,8}[0-9]+$/.test(record) ? 'records/' + record : '',
  )
  const meta = useData<AgentSummary>('agent')
  const valid = id && /^[\da-f-]{36}$/.test(id)
  const resource = useResource<Thread>(valid ? 'agent/' + id : '')
  const [updated, set] = useState<Thread>()
  const t = updated && updated.version >= (resource?.data?.version || 0) ? updated : resource?.data
  const [profile, choose] = useState('')
  const choices = meta?.specialists?.filter((s) => !record || s.tools.includes('record')) || []
  const chosen = choices.find((p) => p.id + '@' + p.version === profile)
  const unavailable = !id && !!profile && !chosen
  const [draft, write] = useState('')
  const [local, offline] = useState<boolean>()
  const [sending, send] = useState(false)
  const [error, fail] = useState(false)
  const here = useRef<HTMLDivElement>(null)
  const focus = record || t?.context
  const proposed = t?.messages.at(-1)?.status === 'proposed'
  useEffect(() => {
    if (t?.version) here.current?.scrollIntoView({ block: 'nearest' })
  }, [t?.version])
  async function submit(prompt: string, action?: 'apply' | 'dismiss') {
    if (disabled || (!action && !prompt.trim())) return
    const hash = location.hash
    send(true)
    fail(false)
    const next: Thread = await save(
      'agent' + (t ? '/' + t.id : ''),
      action
        ? { action, version: t!.version }
        : {
            version: t?.version,
            prompt,
            context: record || undefined,
            local: !live,
            zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            ...(!t && chosen ? { specialist: { id: chosen.id, version: chosen.version } } : {}),
          },
      '',
    )
    send(false)
    if (!next) {
      fail(true)
      return
    }
    if (location.hash !== hash) return
    write('')
    if (!t) go('agent/' + next.id)
    else set(next)
  }
  const disabled = busy || unavailable || !meta || (!!id && !t)
  const live = !!meta?.connected && !(local ?? t?.messages.at(-1)?.provider === 'Local')
  const compose = (
    <div className={'compose ' + (mini ? 'miniAgent' : '')}>
      <div className="appLine">
        <a className="row" href="#agent">
          <Sparkles size={17} />
          <b>{productName} Agent</b>
          {mini && <ArrowUpRight size={15} />}
        </a>
        {meta?.connected ? (
          <label className="row">
            <input
              type="checkbox"
              checked={live}
              onChange={(e) => offline(!e.target.checked)}
              disabled={busy}
            />
            OpenAI · {meta.model}
          </label>
        ) : (
          <small>
            {meta?.paused ? 'OpenAI paused · Local commands' : meta ? 'Local commands' : 'Connecting…'}
          </small>
        )}
      </div>
      {window.harbor && (
        <small className="replayLinks">
          <span>Local commands run in this tab.</span>
          {!impersonatedBy && !!window.agentRecordings?.length && (
            <button className="link" onClick={() => open({ type: 'replay' })}>
              Play recorded AI examples
            </button>
          )}
          <a className="link" href="/request">
            Request a company instance
          </a>
        </small>
      )}
      {meta?.remaining && (
        <small>
          {meta.remaining.personal === 0 ? (
            <>
              Your five AI turns are used.{' '}
              <a className="link" href="/request">
                Request your own instance
              </a>
              .
            </>
          ) : meta.remaining.monthly === 0 ? (
            'The shared monthly AI limit has been reached. Local commands remain available.'
          ) : (
            meta.remaining.personal +
            ' of 5 AI turns left · ' +
            meta.remaining.monthly +
            ' shared turns left this UTC month'
          )}
        </small>
      )}
      {t?.specialist && (
        <small>
          {t.specialist.name} · v{t.specialist.version}
        </small>
      )}
      {!id && (unavailable || choices.length > 0) && (
        <div className="row wrap">
          <select aria-label="Agent specialist" value={profile} onChange={(e) => choose(e.target.value)}>
            <option value="">General agent</option>
            {unavailable && (
              <option disabled value={profile}>
                Choose a specialist again
              </option>
            )}
            {choices.map((s) => (
              <option key={s.id} value={s.id + '@' + s.version}>
                {s.name} · v{s.version}
              </option>
            ))}
          </select>
          {chosen && (
            <small>
              {chosen.actions.length ? 'May propose ' + chosen.actions.join(', ') : 'Read only'}
            </small>
          )}
        </div>
      )}
      {focus && (
        <button className="link" onClick={() => show(focus)}>
          Using {focus} ↗
        </button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(draft)
        }}
      >
        <textarea
          rows={mini ? 1 : 2}
          aria-label="Message agent"
          placeholder={
            live ? 'What would you like to get done?' : 'Ask about your work or enter a record ID…'
          }
          value={draft}
          disabled={disabled}
          maxLength={4000}
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
          }}
        />
        <button className="btn primary" disabled={disabled || !draft.trim()} aria-label="Send message">
          {sending ? <LoaderCircle className="spin" /> : <ArrowUp />}
        </button>
      </form>
      {!id && (
        <div className="prompts">
          {(chosen
            ? [chosen.starter]
            : suggestions(
                user,
                record,
                contextual,
                duty,
                !!contextual && !!byKey[contextual.table] && mayWork(byKey[contextual.table], user),
              )
          ).map((p) => (
            <button
              disabled={disabled}
              key={p}
              onClick={() => {
                write(p)
                submit(p)
              }}
            >
              {p}
            </button>
          ))}
        </div>
      )}
      {!mini && !id && !profile && !focus && !user.external && (
        <details>
          <summary>More local commands</summary>
          <p>
            Choose a draft, then edit it before sending. These commands use your workspace permissions.
          </p>
          <div className="prompts">
            {[
              'Show my applications',
              'Show my shifts',
              'Show my expenses',
              'Show my company work',
              'Show company workflows',
              'Review company production',
              'Company receive ORDER PART LOT 10',
              'Company apply PROGRAM',
              'Review time approvals',
              'Show hiring pipeline',
              'Submit time YYYY-MM-DD 09:00 to 17:00 UTC break 30 Training',
              'Request leave from YYYY-MM-DD to YYYY-MM-DD',
              ...(user.role === 'admin' ? ['Review incident staging', 'Review incident cutover'] : []),
              ...(salesAccess(user) ? ['Show sales forecast', 'Convert LEAD123 to ACC123'] : []),
              ...(controllerAccess(user) ? ['Show receivables', 'Show subscriptions'] : []),
            ].map((p) => (
              <button
                key={p}
                disabled={disabled}
                onClick={() => {
                  offline(true)
                  write(p)
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </details>
      )}
      {live ? (
        <small>
          OpenAI receives your prompt, recent conversation, selected record and relevant lookups. Review
          changes before applying.
        </small>
      ) : (
        !mini && (
          <small>
            {user.external
              ? 'Ask about your open work or enter a record number.'
              : 'Try “What should I work on today?” or “What’s overdue?”'}{' '}
            Changes require your confirmation.
            {meta?.paused ? ' An administrator has paused OpenAI.' : ''}
          </small>
        )
      )}
    </div>
  )
  const status = (
    <div ref={here} role="status">
      {sending && (
        <p className="row">
          <LoaderCircle className="spin" size={16} /> Working on your request…
        </p>
      )}
      {error && (
        <p>Request failed. Check the error message and refresh this conversation before retrying.</p>
      )}
    </div>
  )
  if (mini)
    return (
      <>
        {compose}
        {status}
      </>
    )
  return (
    <>
      <Heading
        title={t?.title || 'New conversation'}
        sub={'Working as ' + user.name + ' · ' + user.role}
      >
        {!user.external && (
          <a className="btn" href="#automations">
            Build an automation
          </a>
        )}
        <a href="#agent" className="btn">
          <Plus />
          New chat
        </a>
      </Heading>
      <div className="agentLayout">
        <section className="card pad">
          {id && !t ? (
            <p>{resource?.error || (!valid ? 'Conversation unavailable' : 'Loading…')}</p>
          ) : (
            <>
              {t?.messages.map((m, i) => (
                <Turn key={i} message={m} act={(a) => submit('', a)} />
              ))}
              {t?.messages.at(-1)?.designing && (
                <a className="btn primary" href={'#automations?thread=' + t.id}>
                  Review and test rule <ChevronRight />
                </a>
              )}
              {!live &&
                t &&
                t.messages.length < 20 &&
                t.messages.at(-1)?.answer.startsWith('Local mode understands') && (
                  <button
                    className="btn"
                    disabled={disabled}
                    onClick={() => submit(t.messages.at(-1)!.prompt)}
                  >
                    Try this question again
                  </button>
                )}
              {!proposed &&
                ((t?.messages.length || 0) < 20 ? (
                  compose
                ) : (
                  <a href="#agent" className="link">
                    Start a new chat to continue ↗
                  </a>
                ))}
              {status}
              {t?.messages.length && user.external?.kind !== 'supplier' ? (
                <Handoff
                  key={t.version}
                  prompt={t.messages.at(-1)!.prompt}
                  answer={t.messages.at(-1)!.answer}
                />
              ) : null}
            </>
          )}
        </section>
        <div className="card pad history">
          <h3 className="row">
            <MessagesSquare size={17} /> Recent chats
          </h3>
          {meta?.threads.length ? (
            meta.threads.map((th) => (
              <a key={th.id} href={'#agent/' + th.id} aria-current={id === th.id}>
                {th.title}
                <small>{elapsed(th.updated)}</small>
              </a>
            ))
          ) : (
            <p>Your conversations will appear here.</p>
          )}
        </div>
      </div>
    </>
  )
}

export const homeNames: Record<string, string> = {
  agent: 'My desk',
  approver: 'Decision inbox',
  admin: 'Operations overview',
  employee: 'Help center',
  developer: 'Developer workspace',
}
export function StaffHome({ apps }: { apps?: Application[] }) {
  const { user, pending, mine, create, schemas } = useApp()
  const dev = user.role === 'developer',
    review = user.role === 'approver'
  const tabs = review
    ? [
        ['Pending review', 'approvals', ''],
        ['Overdue', 'approvals', 'status=overdue'],
        ['My work', 'mine', ''],
      ]
    : [
        ['Assigned to me', 'mine', ''],
        ['Team queue', 'work', 'status=open&group=' + encodeURIComponent(user.group)],
        ['Urgent & unassigned', 'work', 'status=open&priority=1&owner=-'],
        ['Overdue', 'mine', 'status=overdue'],
      ]
  const [tab, choose] = useState(0)
  const [, path, filters] = tabs[tab]
  return (
    <>
      <Heading
        title={homeNames[user.role]}
        sub={
          dev
            ? schemas.length + ' models available · ' + (apps?.length ?? '…') + ' applications'
            : review
              ? pending + ' pending decisions · ' + user.group
              : user.group + ' · ' + mine + ' assignments'
        }
      >
        {dev ? (
          <a className="btn primary" href="#design">
            <Plus />
            New application
          </a>
        ) : review ? (
          <a className="btn" href="#reports">
            Reports
          </a>
        ) : (
          <button className="btn primary" onClick={() => create()}>
            <Plus />
            Create
          </button>
        )}
      </Heading>
      <Agent mini />
      {dev ? (
        <section className="card pad">
          <div className="appLine">
            <h2>Application releases</h2>
            <a href="#library" className="link">
              Browse models ↗
            </a>
          </div>
          {apps?.map((a) => (
            <div key={a.slug} className="release">
              <a href={'#app/' + a.slug}>
                <b>
                  {a.name} · v{a.revision}
                </b>
                <p>{a.purpose}</p>
              </a>
              <small>
                {a.views.length} views · {a.steps.length} steps
              </small>
              <a
                className="btn thin"
                href={a.slug.startsWith('dev-') ? '#design/' + a.slug : '#app/' + a.slug}
              >
                {a.slug.startsWith('dev-') ? 'Edit' : 'Inspect'}
              </a>
            </div>
          ))}
        </section>
      ) : (
        <>
          <div className="deskTabs">
            {tabs.map(([label], i) => (
              <button key={label} aria-pressed={tab === i} onClick={() => choose(i)}>
                {label}
              </button>
            ))}
          </div>
          <Queue key={tab} path={path} params={new URLSearchParams(filters)} />
        </>
      )}
    </>
  )
}

function SuggestedAction({
  action,
}: {
  action: Exclude<NonNullable<Message['handoff']>, { kind: 'migration' | 'business' }>
}) {
  const { save, busy, byKey, user } = useApp()
  const [started, open] = useState(false),
    [submitted, done] = useState(false)
  const record = useResource<Item>(started && action.kind === 'calendar' ? 'records/' + action.id : '')
  const pick = useResource<{ to: string; owner: string; load: number; group: string; version: number }>(
    started && action.kind === 'transfer' ? 'procedures/' + action.id : '',
  )
  if (!started)
    return (
      <button className="btn" onClick={() => open(true)}>
        Review {action.kind === 'calendar' ? 'event' : 'assignment'} · {action.id}
      </button>
    )
  if (submitted)
    return (
      <a className="link" href="#guides">
        Review transfer in Workflow library
      </a>
    )
  if (record?.error || pick?.error) return <p>Check the original record before continuing.</p>
  if (record?.data) {
    const r = record.data
    if (!byKey[r.table] || !mayWork(byKey[r.table], user) || !appointment(r))
      return <p>No eligible schedule is available.</p>
    return <CalendarExport record={r} />
  }
  const data = pick?.data
  if (!data) return <small>Checking current record…</small>
  return data.to ? (
    <div className="stack">
      <p>
        {action.id} · {data.group} · {data.owner || 'Unassigned'} → {data.to} ({data.load} open tasks)
      </p>
      <button
        className="btn"
        disabled={busy || pick?.refreshing}
        onClick={async () => {
          if (
            await save(
              'procedures',
              { action: 'propose', tasks: [action.id], to: data.to, suggestedVersion: data.version },
              'Transfer submitted for review',
            )
          )
            done(true)
        }}
      >
        Request approval for this transfer
      </button>
    </div>
  ) : (
    <p>No other eligible agent is available in {data.group}.</p>
  )
}
