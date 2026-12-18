import { useEffect, useState } from 'react'
import { Plus, Clock3, ArrowRight } from 'lucide-react'
import { Empty, Heading, Select, useApp, singular } from './common'
import { useData } from './data'
import type { Item } from '../shared/model'

type Finding = {
  rule: string
  title: string
  record: Item
  level: number
  target?: string
  details: string[]
}
export function ReviewQueue() {
  const { byKey, show, save, busy } = useApp()
  const [model, filter] = useState(''),
    [page, turn] = useState(0)
  const data = useData<{ rows: Finding[]; total: number }>(
    'attention?model=' + model + '&offset=' + page * 40,
  )
  const [choices, set] = useState<string[]>([])
  useEffect(() => {
    if (!data) return
    if (!data.rows.length && page > 0) turn(page - 1)
    set((list) => [...new Set([...list, ...data.rows.map((d) => d.record.table)])])
  }, [data, page])
  async function act(r: Finding, action: string) {
    const result = await save(
      'attention',
      { id: r.record.id, rule: r.rule, version: r.record.version, action },
      action === 'create' ? 'Follow-up created' : 'Deferred for one day',
    )
    if (result?.id) show(result.id)
  }
  return (
    <>
      <Heading
        title="Needs attention"
        sub="Review operational exceptions. Create linked work or defer a finding for a day across the team."
      >
        <Select
          label="Review model"
          value={model}
          placeholder="All models"
          options={choices.map((m) => [m, byKey[m].label])}
          onChange={(m) => {
            filter(m)
            turn(0)
          }}
        />
      </Heading>
      <section className="card pad">
        <div className="appLine">
          <h2>{data ? data.total + ' findings' : 'Checking for exceptions…'}</h2>
          {data && data.total > 40 && (
            <div className="row">
              <button disabled={!page} className="btn" onClick={() => turn(page - 1)}>
                Previous
              </button>
              {page + 1} / {Math.ceil(data.total / 40)}
              <button
                disabled={(page + 1) * 40 >= data.total}
                className="btn"
                onClick={() => turn(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>
        {data?.rows.map((r) => (
          <div className="appLine reviewItem" key={r.rule + r.record.id}>
            <div className="row">
              <span className={'badge ' + (r.level === 1 ? 'orange' : 'blue')}>
                {r.level === 1 ? 'Priority' : 'Review'}
              </span>
              <div className="reviewText">
                <button className="link" onClick={() => show(r.record)}>
                  {r.record.id} · {r.record.title}
                </button>
                <h3>{r.title}</h3>
                <p>{r.details.join('   /   ')}</p>
              </div>
            </div>
            <div className="row reviewActions">
              <button className="btn" disabled={busy} onClick={() => act(r, 'snooze')}>
                <Clock3 />
                Defer
              </button>
              {r.target ? (
                <button className="btn tint" disabled={busy} onClick={() => act(r, 'create')}>
                  <Plus />
                  Create {singular(byKey[r.target].label).toLowerCase()}
                </button>
              ) : (
                <button className="btn tint" onClick={() => show(r.record)}>
                  Review
                  <ArrowRight />
                </button>
              )}
            </div>
          </div>
        ))}
        {data && !data.total && <Empty>No outstanding findings in this view</Empty>}
      </section>
    </>
  )
}
