import { draftWorkflow, workflowExample } from '../shared/draft-workflow'
import { useState } from 'react'
import { Plus, X, Upload, Workflow, Layers } from 'lucide-react'
import { filters } from '../shared/apps'
import type { Application, Lens, Step } from '../shared/apps'
import { manifest } from '../shared/manifest'
import { groups } from '../shared/model'
import { useApp, Heading, Select } from './common'
import { useData } from './data'

const emptyView = (): Lens => ({ name: '', models: [], filter: 'Open' })
const initial: Application = {
  slug: '',
  name: '',
  purpose: '',
  steps: [],
  views: [{ ...emptyView(), name: 'Open work' }],
  revision: 1,
  dependencies: [],
}
const slugify = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .slice(0, 49)
export function Designer({ apps, original }: { apps: Application[]; original?: Application }) {
  const { user, save, notify, go, schemas, busy, byKey } = useApp()
  const versions = useData<Application[]>(original ? 'apps/' + original.slug + '/revisions' : '')
  const [spec, set] = useState<Application>(() =>
    original ? { ...original, revision: original.revision + 1 } : initial,
  )
  const [description, describe] = useState('')
  const [test, report] = useState<{
    spec: Application
    rows: { state: string; title: string; model: string }[]
  }>()
  const [manual, key] = useState(false)
  const { name, views, steps, purpose, slug, revision, dependencies } = spec
  const change = (p: Partial<Application>) => set({ ...spec, ...p })
  const view = (i: number, p: Partial<Lens>) =>
    change({ views: views.map((v, n) => (i === n ? { ...v, ...p } : v)) })
  const step = (i: number, p: Partial<Step>) =>
    change({ steps: steps.map((v, n) => (i === n ? { ...v, ...p } : v)) })
  const controls = schemas.filter(
    (s) =>
      s.kind !== 'data' &&
      !['catalog_task', 'request', 'request_item'].includes(s.key) &&
      !s.fields.some((f) => f.required),
  )
  const choices = (items: typeof schemas) =>
    items.map((s) => [s.key, s.label] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]))
  const back = original ? '#app/' + original.slug : '#apps'
  async function read(file?: File) {
    if (!file) return
    try {
      if (file.size > 250000) throw Error('Choose a smaller application file.')
      const def = manifest.parse(JSON.parse(await file.text()))
      if (original && def.slug !== original.slug)
        throw Error('Open the matching application to update it.')
      if (!original && apps.some((a) => a.slug === def.slug))
        throw Error('This application exists. Import it from Edit application.')
      key(true)
      set({ ...def, revision })
    } catch (e: any) {
      notify(e.issues?.[0]?.message || e.message, true)
    }
  }
  return (
    <form
      className="designer"
      onSubmit={async (e) => {
        e.preventDefault()
        const parsed = manifest.safeParse(spec)
        if (!parsed.success) {
          const issue = parsed.error.issues[0]
          notify(issue.path.join(' / ') + ' · ' + issue.message, true)
          return
        }
        const published = await save('apps', parsed.data, 'Published ' + name + ' v' + revision)
        if (published) go('app/' + slug)
      }}
    >
      <Heading
        title={original ? 'Edit ' + original.name : 'New application'}
        sub="Create shared views and coordinate work across teams."
      >
        <a className="btn" href={back}>
          Cancel
        </a>
        <label className="btn">
          <Upload />
          Import JSON
          <input
            type="file"
            accept=".json"
            hidden
            onChange={(e) => {
              void read(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        <button className="btn primary" disabled={busy}>
          Publish v{revision}
        </button>
      </Heading>
      {!original &&
        !name &&
        !steps.length &&
        !purpose &&
        !slug &&
        views.length === 1 &&
        !views[0].models.length &&
        views[0].name === 'Open work' &&
        views[0].filter === 'Open' &&
        !dependencies.length && (
          <details className="card pad">
            <summary>Draft a workflow from text</summary>
            <p>
              Use “then” to start a new stage and “alongside” for parallel work. Each action creates a
              task unless you add a model key in brackets. Use 2–24 actions and up to 320 characters
              after the name.
            </p>
            <label>
              Workflow description
              <textarea
                rows={3}
                maxLength={450}
                placeholder={workflowExample}
                value={description}
                onChange={(e) => describe(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="btn"
              onClick={() => {
                const draft = draftWorkflow(description)
                if (!draft)
                  return notify(
                    'Follow the example and give each step a title of 1–80 characters.',
                    true,
                  )
                const unknown = draft.steps.find((s) => !controls.some((c) => c.key === s.model))
                if (unknown) return notify('Unavailable step type · ' + unknown.model, true)
                set(draft)
                key(true)
              }}
            >
              Generate draft
            </button>
          </details>
        )}
      {!!steps.length && (
        <section className="card pad stack">
          <div className="row wrap">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={async () => {
                report(undefined)
                const rows = await save('test-app', spec, '')
                if (rows) report({ spec, rows })
              }}
            >
              Test launch
            </button>
            <small>
              Checks publication and initial steps, then rolls back records and jobs. Later stages stay
              pending.
            </small>
          </div>
          {test?.spec === spec && (
            <div>
              <b>Test complete · no changes saved</b>
              {test.rows.map((r, i) => (
                <p key={i}>
                  {i + 1}. {r.title} · {r.model} · {r.state}
                </p>
              ))}
            </div>
          )}
        </section>
      )}
      <div className="designGrid">
        <section className="card pad settingsCol">
          <h2>Application details</h2>
          <label>
            Application name
            <input
              required
              maxLength={80}
              value={name}
              placeholder="Site opening"
              onChange={(e) =>
                change({
                  name: e.target.value,
                  ...(original || manual
                    ? {}
                    : {
                        slug: (
                          (user.role === 'developer' ? 'dev-' : '') + slugify(e.target.value)
                        ).slice(0, 49),
                      }),
                })
              }
            />
          </label>
          <label>
            Application ID
            <input
              required
              pattern="[a-z][a-z0-9_\-]{1,48}"
              title="Start with a letter. Use 2–49 lowercase letters, numbers, underscores or dashes."
              disabled={!!original}
              value={slug}
              onChange={(e) => {
                key(true)
                change({ slug: e.target.value })
              }}
            />
          </label>
          <label>
            Purpose
            <textarea
              required
              rows={3}
              maxLength={320}
              value={purpose}
              placeholder="Prepare a new site for opening day."
              onChange={(e) => change({ purpose: e.target.value })}
            />
          </label>
          <label>
            Requires
            <Select
              value=""
              options={apps
                .filter((a) => a.slug !== slug && !dependencies.includes(a.slug))
                .map((a) => [a.slug, a.name])}
              onChange={(k) => k && change({ dependencies: [...dependencies, k] })}
              placeholder="Add a dependency…"
            />
          </label>
          <div className="chipRow">
            {dependencies.map((k) => (
              <button
                className="modelChip"
                type="button"
                key={k}
                onClick={() => change({ dependencies: dependencies.filter((v) => v !== k) })}
              >
                {apps.find((a) => a.slug === k)?.name || k}
                <X size={14} />
              </button>
            ))}
          </div>
          {!!versions?.length && (
            <>
              <h3>Revision history</h3>
              <p>
                Load a prior definition into this draft. Publishing creates v{revision} and leaves
                existing runs intact.
              </p>
              {versions.map((v) => (
                <div className="appLine" key={v.revision}>
                  <span>
                    v{v.revision} · {v.name}
                  </span>
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      set({ ...v, revision })
                      notify('Loaded v' + v.revision + ' into draft')
                    }}
                  >
                    Load v{v.revision}
                  </button>
                </div>
              ))}
            </>
          )}
        </section>
        <div className="designPanels">
          <section className="card pad">
            <div className="appLine">
              <h2 className="row">
                <Layers size={18} />
                Views
              </h2>
              <button
                type="button"
                className="btn"
                disabled={views.length >= 12}
                onClick={() => change({ views: [...views, emptyView()] })}
              >
                <Plus />
                Add view
              </button>
            </div>
            <p>Choose one or more sources for each view. People see only the records they can access.</p>
            {views.map((v, i) => (
              <div className="designRow" key={i}>
                <div className="designFields">
                  <label>
                    View name
                    <input
                      value={v.name}
                      required
                      maxLength={80}
                      onChange={(e) => view(i, { name: e.target.value })}
                    />
                  </label>
                  <label>
                    Include
                    <Select
                      value={v.filter}
                      options={filters}
                      onChange={(k) => view(i, { filter: k as Lens['filter'] })}
                    />
                  </label>
                  <label>
                    Models
                    <Select
                      required={!v.models.length}
                      value=""
                      placeholder="Add model…"
                      options={choices(schemas.filter((s) => !v.models.includes(s.key)))}
                      onChange={(k) => k && view(i, { models: [...v.models, k] })}
                    />
                  </label>
                  <button
                    type="button"
                    className="icon"
                    title="Remove view"
                    disabled={views.length === 1}
                    onClick={() => change({ views: views.filter((_, j) => j !== i) })}
                  >
                    <X />
                  </button>
                </div>
                <div className="chipRow">
                  {v.models.map((k) => (
                    <button
                      type="button"
                      className="modelChip"
                      key={k}
                      onClick={() => view(i, { models: v.models.filter((m) => m !== k) })}
                    >
                      {byKey[k]?.label || k}
                      <X size={14} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>
          <section className="card pad">
            <div className="appLine">
              <h2 className="row">
                <Workflow size={18} />
                Playbook
              </h2>
              <button
                type="button"
                className="btn"
                disabled={steps.length >= 24}
                onClick={() =>
                  change({ steps: [...steps, { title: '', model: 'task', after: [], hours: 24 }] })
                }
              >
                <Plus />
                Add step
              </button>
            </div>
            <p>
              Optional. Steps start together unless they depend on earlier work. Each step creates a live
              record.
            </p>
            {steps.map((s, i) => (
              <div className="designRow" key={i}>
                <div className="appLine">
                  <h3>Step {i + 1}</h3>
                  <button
                    type="button"
                    className="icon"
                    title="Remove step"
                    onClick={() =>
                      change({
                        steps: steps
                          .filter((_, n) => n !== i)
                          .map((x) => ({
                            ...x,
                            link:
                              x.link === i
                                ? undefined
                                : x.link !== undefined && x.link > i
                                  ? x.link - 1
                                  : x.link,
                            after: x.after.filter((j) => j !== i).map((j) => (j > i ? j - 1 : j)),
                          })),
                      })
                    }
                  >
                    <X />
                  </button>
                </div>
                <div className="designFields stepFields">
                  <label>
                    Step title
                    <input
                      required
                      maxLength={80}
                      value={s.title}
                      placeholder="Arrange equipment"
                      onChange={(e) => step(i, { title: e.target.value })}
                    />
                  </label>
                  <label>
                    Work type
                    <Select
                      value={s.model}
                      options={choices(controls)}
                      onChange={(k) => step(i, { model: k, completeAt: undefined })}
                    />
                  </label>
                  <label>
                    Assignment group
                    <Select
                      value={s.group || ''}
                      placeholder={byKey[s.model]?.group || 'Model default'}
                      options={groups}
                      onChange={(k) => step(i, { group: k || undefined })}
                    />
                  </label>
                  <label>
                    Finish step at
                    <Select
                      value={s.completeAt || ''}
                      placeholder="Work completed"
                      options={(byKey[s.model]?.states || [])
                        .slice(1)
                        .filter((x) => x !== byKey[s.model]?.gate)}
                      onChange={(k) => step(i, { completeAt: k || undefined })}
                    />
                  </label>
                  <label>
                    Delay in minutes
                    <input
                      type="number"
                      min={0}
                      max={525600}
                      value={s.waitMinutes ?? ''}
                      placeholder="Immediate"
                      onChange={(e) =>
                        step(i, { waitMinutes: e.target.value ? Number(e.target.value) : undefined })
                      }
                    />
                  </label>
                  <label>
                    Remind after hours
                    <input
                      type="number"
                      min={1}
                      max={8760}
                      value={s.hours ?? ''}
                      placeholder="Off"
                      onChange={(e) =>
                        step(i, { hours: e.target.value ? Number(e.target.value) : undefined })
                      }
                    />
                  </label>
                </div>
                {i > 0 && (
                  <>
                    <p>Wait for all selected steps</p>
                    <div className="chipRow">
                      {steps.slice(0, i).map((t, j) => (
                        <label className="inline row" key={j}>
                          <input
                            type="checkbox"
                            checked={s.after.includes(j)}
                            onChange={(e) =>
                              step(i, {
                                link: !e.target.checked && s.link === j ? undefined : s.link,
                                after: e.target.checked
                                  ? [...s.after, j]
                                  : s.after.filter((k) => k !== j),
                              })
                            }
                          />
                          {j + 1}. {t.title || 'Untitled step'}
                        </label>
                      ))}
                    </div>
                    {s.after.length > 0 && (
                      <label style={{ marginTop: 14 }}>
                        Link work and carry shared references from
                        <Select
                          value={s.link === undefined ? '' : String(s.link)}
                          options={s.after.map((n) => [String(n), steps[n]?.title || 'Step ' + (n + 1)])}
                          placeholder="No linked step"
                          onChange={(k) => step(i, { link: k === '' ? undefined : Number(k) })}
                        />
                      </label>
                    )}
                  </>
                )}
              </div>
            ))}
          </section>
          <div className="appLine">
            <span>
              {views.length} views · {steps.length} steps
            </span>
            <button className="btn primary" disabled={busy}>
              Publish application
            </button>
          </div>
        </div>
      </div>
    </form>
  )
}
