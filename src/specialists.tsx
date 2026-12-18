import { Costs } from './costs'
import { useState } from 'react'
import { Plus, Settings2 } from 'lucide-react'
import { useApp, Heading, Empty } from './common'
import { useData } from './data'
import { groups } from '../shared/model'
import { tools, writes } from '../shared/specialists'
import type { StudioStats, Usage, Specialist } from '../shared/specialists'

function Price({ usage: u }: { usage: Usage }) {
  const [rates, set] = useState(['', '', ''])
  const valid = rates.every((r) => r !== '' && Number(r) >= 0 && Number.isFinite(Number(r)))
  const [input, cached, output] = rates.map(Number)
  const total = ((u.input - u.cached) * input + u.cached * cached + u.output * output) / 1e6
  return (
    <div className="opsFocus stack">
      <h3>
        {u.model} · {u.requests} responses
      </h3>
      <p>
        {u.input.toLocaleString()} input tokens including {u.cached.toLocaleString()} cached ·{' '}
        {u.output.toLocaleString()} output tokens
      </p>
      <div className="formgrid">
        {['Input', 'Cached input', 'Output'].map((name, i) => (
          <label key={name}>
            {name} USD / million
            <input
              type="number"
              min="0"
              step="any"
              value={rates[i]}
              onChange={(e) => set(rates.map((v, k) => (k === i ? e.target.value : v)))}
            />
          </label>
        ))}
      </div>
      {valid && <b>Estimated token cost · ${total.toFixed(4)}</b>}
      {!!u.missing && (
        <small>
          {u.missing} responses or turns without usage information are excluded from the estimate.
        </small>
      )}
    </div>
  )
}
const blank = (): Partial<Specialist> => ({
  name: '',
  version: 0,
  group: 'Service Desk',
  starter: 'Show open incidents',
  instructions: 'Summarize support work using records the signed-in user can access.',
  tools: ['find', 'record'],
  actions: [],
  enabled: true,
})
export function SpecialistPage() {
  const { busy, save } = useApp()
  const data = useData<StudioStats>('specialists')
  const [form, set] = useState(blank)
  const [mode, select] = useState('Specialists')
  const switches = (kind: 'tools' | 'actions', list: readonly string[]) => (
    <div className="skillChoices">
      {list.map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={form[kind]?.includes(k)}
            onChange={(e) => {
              const values = form[kind] || []
              set({ ...form, [kind]: e.target.checked ? [...values, k] : values.filter((s) => s !== k) })
            }}
          />
          {k}
        </label>
      ))}
    </div>
  )
  return (
    <>
      <Heading
        title="Agent studio"
        sub="Publish team specialists, manage allowed tools and review aggregate activity."
      >
        <button
          className="btn"
          onClick={() => {
            select('Specialists')
            set(blank())
          }}
        >
          <Plus />
          New specialist
        </button>
      </Heading>
      <section className="card responsePage">
        <div className="productTabs">
          {['Specialists', 'Activity', 'Monthly costs', 'Token costs'].map((k) => (
            <button key={k} aria-pressed={mode === k} onClick={() => select(k)}>
              {k}
            </button>
          ))}
        </div>
        <div className="pad stack">
          {mode === 'Specialists' ? (
            <div className="responseSplit">
              <div>
                {data?.catalog.map((s) => (
                  <button
                    key={s.id}
                    className="svcRow"
                    aria-pressed={s.id === form.id}
                    onClick={() => set(s)}
                  >
                    <span>
                      <b>{s.name}</b>v{s.version}
                    </span>
                    <small>
                      {s.group} · {s.enabled ? 'Published' : 'Disabled'} · {s.tools.length} tools ·{' '}
                      {s.actions.length ? s.actions.length + ' actions' : 'Read only'}
                      {data.publishers[s.id] && (
                        <>
                          {' '}
                          · Last changed by {data.publishers[s.id].name} on{' '}
                          {new Date(data.publishers[s.id].at).toLocaleDateString()}
                        </>
                      )}
                    </small>
                  </button>
                ))}
                {!data?.catalog.length && <Empty>Publish your first team specialist.</Empty>}
                <div className="handoff stack">
                  <b>How to test a specialist</b>
                  <p>
                    Open Agent as a team member, choose the specialist and run its starter. Check the
                    sources and review any proposed changes before applying.
                  </p>
                  <p>
                    Tools can only narrow a user’s permissions. Publishing a revision invalidates earlier
                    proposals for this specialist. Users can still choose the general agent.
                  </p>
                </div>
              </div>
              <form
                className="opsFocus stack"
                onSubmit={async (e) => {
                  e.preventDefault()
                  const r = await save('specialists', form, 'Specialist saved')
                  if (r) set(r)
                }}
              >
                <h2 className="row">
                  <Settings2 size={18} /> {form.id ? 'Edit specialist' : 'New specialist'}
                </h2>
                <label>
                  Specialist name
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    value={form.name}
                    onChange={(e) => set({ ...form, name: e.target.value })}
                  />
                </label>
                <label>
                  Team
                  <select value={form.group} onChange={(e) => set({ ...form, group: e.target.value })}>
                    {groups.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Guidance for the model
                  <textarea
                    rows={3}
                    required
                    maxLength={2000}
                    value={form.instructions}
                    onChange={(e) => set({ ...form, instructions: e.target.value })}
                  />
                </label>
                <label>
                  Starter prompt
                  <input
                    required
                    maxLength={200}
                    value={form.starter}
                    onChange={(e) => set({ ...form, starter: e.target.value })}
                  />
                </label>
                <small>
                  Local mode recognizes built-in commands. Free-form guidance requires a configured
                  model.
                </small>
                <b>Allowed lookups</b>
                {switches('tools', tools)}
                <b>Allowed proposals</b>
                {switches('actions', writes)}
                <label className="row">
                  <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(e) => set({ ...form, enabled: e.target.checked })}
                  />
                  Enabled for this team
                </label>
                <button className="btn primary" disabled={busy || !form.tools?.length}>
                  {form.enabled ? 'Publish specialist' : 'Save disabled specialist'}
                </button>
              </form>
            </div>
          ) : mode === 'Activity' ? (
            <>
              <h2>Retained activity · last 30 days</h2>
              <p>
                Saved conversations contribute totals. Pending counts include unapplied proposals that
                may have expired.
              </p>
              {data?.bySkill.map((s) => (
                <div key={s.id} className="workloadLine">
                  <b>
                    {s.name}
                    {s.id !== 'general' && <small> · {s.id.slice(0, 8)}</small>}
                  </b>
                  <span>{s.turns} turns</span>
                  <span>{s.applied} applied</span>
                  <span>{s.dismissed} dismissed</span>
                  <span>{s.pending} pending</span>
                </div>
              ))}
              {!data?.bySkill.length && <Empty>No saved activity yet.</Empty>}
            </>
          ) : mode === 'Monthly costs' ? (
            data && <Costs monthly={data.monthly} />
          ) : (
            <>
              <h2>Token cost estimator</h2>
              <p>
                Enter your own rates for the last 30 days of retained conversations. Rates stay in this
                page. Estimates exclude failed turns, missing usage, other fees and deleted
                conversations.
              </p>
              {data?.usage.map((u) => (
                <Price key={u.model} usage={u} />
              ))}
              {!data?.usage.length && <Empty>No provider usage in retained conversations.</Empty>}
            </>
          )}
        </div>
      </section>
    </>
  )
}
