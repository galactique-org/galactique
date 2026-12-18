import { Procedures } from './procedures'
import { analysisChoices } from '../shared/work-analysis'
import { toolsFor } from '../shared/work-tools'
import { useState } from 'react'
import { BookOpen, ArrowRight, Plus } from 'lucide-react'
import { guideBlocker, guideFor, requiredAt } from '../shared/guides'
import { canApprove, mayWork } from '../shared/model'
import type { Schema, Item } from '../shared/model'
import { AreaIcon, Filter, Select, Heading, useApp, Empty, singular } from './common'

export function StageHint({
  schema: s,
  state,
  fields,
}: {
  schema: Schema
  state: string
  fields: Item['fields']
}) {
  const guide = guideFor(s.key)
  const to = s.states[s.states.indexOf(state) + 1]
  if (!guide || !s.states.includes(state) || !to) return null
  if (state === s.gate)
    return <div className="notice">Awaiting review. Approval moves this record to {to}.</div>
  const all = requiredAt(s.key, to, fields)
  const count = all.filter((k) => fields[k]?.trim()).length
  const message = guideBlocker(s.key, to, fields)
  return (
    <div className="notice stageHint">
      <div className="between">
        <b>Next · {to}</b>
        {!!all.length && (
          <small>
            {count} of {all.length} fields ready
          </small>
        )}
      </div>
      {message ? (
        <p>{message}</p>
      ) : (
        <p>Stage requirements met. {to === s.gate ? 'Submitting for review locks the details.' : ''}</p>
      )}
    </div>
  )
}

export function GuideIndex({ id }: { id?: string }) {
  const { schemas, counts, user, create } = useApp()
  const [term, search] = useState(''),
    [area, setArea] = useState(''),
    [mode, filter] = useState(id === 'all' ? 'all' : 'guided')
  const available = schemas.filter((s) => mayWork(s, user))
  const chosen = available.find((s) => s.key === id)
  const inbound = chosen ? available.filter((s) => s.fields.some((f) => f.ref === chosen.key)) : []
  const visible = available.filter(
    (s) =>
      (mode === 'all' || guideFor(s.key)) &&
      (!area || s.area === area) &&
      [
        s.label,
        s.prefix,
        s.group,
        s.area,
        s.key,
        guideFor(s.key)?.purpose,
        ...s.fields.map((f) => f.label),
        ...s.states,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  )
  const items = (models: Schema[]) =>
    models.map((s) => (
      <a className="btn" key={s.key} href={'#guides/' + s.key}>
        {s.label}
      </a>
    ))
  if (chosen) {
    const s = chosen,
      guide = guideFor(s.key)
    return (
      <div className="stack">
        <a href={'#guides' + (guide ? '' : '/all')} className="link">
          ← {guide ? 'Guided workflows' : 'Data catalog'}
        </a>
        <Heading title={s.label} sub={guide?.purpose || s.area + ' · ' + s.group}>
          <a className="btn" href={'#table/' + s.key}>
            Open queue
          </a>
          <button className="btn primary" onClick={() => create(s.key)}>
            <Plus />
            New {singular(s.label).toLowerCase()}
          </button>
        </Heading>
        <div className="guideColumns">
          <div className="card pad stack">
            <h2>Stages</h2>
            {s.states.map((state, i) => (
              <div className="row" key={state}>
                <span className="stepNum">{i + 1}</span>
                <div>
                  <b>{state}</b>
                  {state === s.gate && (
                    <p>
                      {canApprove(s, user)
                        ? 'You can review eligible submissions.'
                        : 'An authorized reviewer must approve.'}
                    </p>
                  )}
                  {guide && i > 0 && guide.stages[i - 1][1] && (
                    <p>
                      {guide.stages[i - 1][1]
                        .split(';')
                        .map((k) => k.split(':')[0])
                        .join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            ))}
            {guide && (
              <small>
                Some fields depend on earlier answers. The record shows what is still needed.
              </small>
            )}
          </div>
          <div className="card pad stack">
            <h2>Data catalog</h2>
            <div className="between">
              {s.key} · {s.prefix}
              <b>{s.group}</b>
            </div>
            <small>
              {counts[s.key]?.total || 0} accessible records ·{' '}
              {s.private ? 'Group restricted' : 'Permission based'}
            </small>
            {s.fields.map((f) => (
              <div className="guideField" key={f.label}>
                <b>
                  {f.label}
                  {f.required ? ' *' : ''}
                </b>
                {f.ref && available.some((t) => t.key === f.ref) ? (
                  <a className="link" href={'#guides/' + f.ref}>
                    {f.ref} →
                  </a>
                ) : (
                  <span>{f.options?.join(' / ') || f.type}</span>
                )}
              </div>
            ))}
            {inbound.length > 0 && (
              <>
                <h3>Referenced by</h3>
                <div className="row wrap">{items(inbound)}</div>
              </>
            )}
            {s.links.some((k) => available.some((t) => t.key === k)) && (
              <>
                <h3>Follow-up records</h3>
                <div className="row wrap">{items(available.filter((t) => s.links.includes(t.key)))}</div>
              </>
            )}
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="stack">
      <Heading
        title="Workflow library"
        sub="Find a process by task, team or field. Open its guide to see the stages, permissions and related records."
      >
        {analysisChoices(user, schemas).length > 0 && (
          <a className="btn" href="#analysis">
            Work insights
          </a>
        )}
        {toolsFor(user, schemas).length > 0 && (
          <a className="btn" href="#tools">
            MCP tools
          </a>
        )}
      </Heading>
      {available.some((s) => s.key === 'task') && <Procedures />}
      <div className="toolbar">
        <Filter hint="Find a workflow or field…" value={term} change={search} />
        <Select
          label="Scope"
          options={[
            ['guided', 'Guided workflows'],
            ['all', 'Data catalog'],
          ]}
          value={mode}
          onChange={filter}
        />
        <Select
          label="Product family"
          placeholder="All families"
          options={Array.from(new Set(available.map((s) => s.area)))}
          value={area}
          onChange={setArea}
        />
        <span>{visible.length} results</span>
      </div>
      <div className="guideGrid">
        {visible.map((s) => (
          <article key={s.key} className="card pad stack">
            <div className="row">
              <AreaIcon area={s.area} />
              <div>
                <small>{s.area}</small>
                <h2>
                  <a href={'#guides/' + s.key}>{s.label}</a>
                </h2>
              </div>
            </div>
            <p>{guideFor(s.key)?.purpose || s.states.join(' → ')}</p>
            <div className="row wrap">
              <a className="btn" href={'#guides/' + s.key}>
                <BookOpen /> {guideFor(s.key) ? 'Guide' : 'Details'}
              </a>
              <a className="link row" href={'#table/' + s.key}>
                {counts[s.key]?.open || 0} open <ArrowRight size={14} />
              </a>
            </div>
          </article>
        ))}
      </div>
      {!visible.length && (
        <Empty>No matching workflows. Try the data catalog or clear the filters.</Empty>
      )}
    </div>
  )
}
