import { useState } from 'react'
import { mayWork } from '../shared/model.ts'
import { analyses } from '../shared/work-analysis'
import type { Analysis, AnalysisKey, RecordAnalysis } from '../shared/work-analysis'
import { useResource } from './data'
import { useApp, Empty, Heading, Select, Filter } from './common'
export function Connections({ id, table }: { id: string; table: string }) {
  const { show, byKey } = useApp()
  const result = useResource<RecordAnalysis>('connections/' + id)
  const data = result?.data
  const [term, search] = useState('')
  if (!data) return <p>{result?.error || 'Checking linked work…'}</p>
  const filtered = data.links.filter((x) =>
    [x.title, x.id, x.detail, x.via, byKey[x.table].label]
      .join(' ')
      .toLowerCase()
      .includes(term.toLowerCase()),
  )
  return (
    <div className="stack">
      {data.brief && <div className="notice prose">{data.brief}</div>}
      {['case', 'incident'].includes(table) && (
        <>
          <h3>Routing suggestion</h3>
          {data.routing ? (
            <p>
              {data.routing.group} handled {data.routing.votes} of {data.routing.neighbors} comparable
              records. Review their outcomes before assigning.
            </p>
          ) : (
            <p>Too little agreement to recommend a team.</p>
          )}
          <small>
            Up to 5 similar titles and descriptions from the 250 most recently updated closed records of
            this type. No automatic changes.
          </small>
          {data.examples.map((x) => (
            <div key={x.id}>
              <button className="link" onClick={() => show(x.id)}>
                {x.id} · {x.title}
              </button>
              <p>{x.detail}</p>
            </div>
          ))}
        </>
      )}
      <h3>{table === 'account' ? 'Customer activity' : 'Connected records'}</h3>
      <p>Follow links up to two steps away. Only records you can work on are included.</p>
      {data.truncated && <small>Partial view · up to 50 recent records per step.</small>}
      {data.links.length > 0 && <Filter hint="Filter connected work…" value={term} change={search} />}
      {filtered.map((x) => (
        <div className="stack card pad" key={x.id}>
          <small>
            {x.via} {x.relation} · {byKey[x.table].label} · {x.state}
          </small>
          <button className="link" onClick={() => show(x.id)}>
            {x.id} · {x.title}
          </button>
          {x.detail && <p>{x.detail}</p>}
        </div>
      ))}
      {!filtered.length && <Empty>No matching connections</Empty>}
    </div>
  )
}
export function AnalysisPage({ choices }: { choices: AnalysisKey[] }) {
  const { show, user, byKey, create } = useApp()
  const [key, choose] = useState(choices[0])
  const result = useResource<Analysis>('analysis/' + key)
  const data = result?.data
  return (
    <div className="stack">
      <Heading title="Work insights" sub="Review the records behind each finding before taking action.">
        <Select
          label="Analysis"
          value={key}
          options={choices.map((x) => [x, analyses[x]])}
          onChange={(v) => choose(v as AnalysisKey)}
        />
      </Heading>
      {!data ? (
        <p>{result?.error || 'Checking accessible records…'}</p>
      ) : (
        <>
          <section className="card pad stack">
            <h2>{data.title}</h2>
            <p>{data.scope}</p>
            {!!data.total && (
              <small>
                Showing {data.rows.length} of {data.total}
              </small>
            )}
          </section>
          {!data.rows.length && <Empty>No findings in this view</Empty>}
          {data.rows.map((row) => (
            <article className="card pad stack" key={row.id}>
              <small>
                {byKey[row.model].label} · {row.state}
              </small>
              <h2>{row.title}</h2>
              <p>{row.detail}</p>
              <div className="row wrap">
                <button className="btn" onClick={() => show(row.id)}>
                  Open {row.id}
                </button>
                {key === 'repeats' && mayWork(byKey.automation, user) && (
                  <button
                    className="btn"
                    onClick={() =>
                      create('automation', {
                        title: ('Evaluate ' + row.title).slice(0, 180),
                        related: [row.id],
                        fields: { Process: row.title, 'Monthly volume': String(row.count) },
                      })
                    }
                  >
                    Evaluate automation
                  </button>
                )}
                {(key === 'bursts' || key === 'patterns') && mayWork(byKey.incident, user) && (
                  <button
                    className="btn"
                    onClick={() =>
                      create('incident', {
                        title: ('Investigate ' + row.title).slice(0, 180),
                        description: row.detail,
                        related: [row.id],
                      })
                    }
                  >
                    Draft incident
                  </button>
                )}
                {key === 'risk' && mayWork(byKey.security_task, user) && (
                  <button
                    className="btn"
                    onClick={() =>
                      create('security_task', {
                        title: ('Review ' + row.title).slice(0, 180),
                        parent: row.id,
                      })
                    }
                  >
                    Draft response
                  </button>
                )}
              </div>
            </article>
          ))}
        </>
      )}
    </div>
  )
}
