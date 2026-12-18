import { useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSearch,
  LockKeyhole,
  RotateCcw,
  Upload,
} from 'lucide-react'
import { download, Filter, Select } from './common'
import { incidentExample } from '../shared/incident-example'
import {
  maxReviewBytes,
  parseExtract,
  readMappings,
  reasons,
  reviewIncidents,
  targets,
} from '../shared/incident-review'
import type { Extract, Choices, Review } from '../shared/incident-review'
import { priorities } from '../shared/model'

function ChooseFile({ label, receive }: { label: string; receive: (text: string) => void }) {
  const picker = useRef<HTMLInputElement>(null)
  const [error, fail] = useState(''),
    [pending, wait] = useState(false)
  return (
    <>
      <input
        hidden
        type="file"
        aria-label={label + ' file'}
        ref={picker}
        accept=".json,application/json"
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (!file) return
          fail('')
          wait(true)
          try {
            if (file.size > maxReviewBytes) return fail('Choose a JSON file up to 4 MiB.')
            const text = await file.text()
            try {
              receive(text)
            } catch (ex) {
              fail((ex as Error).message)
            }
          } catch {
            fail('Unable to read the file. Choose a local JSON file.')
          } finally {
            wait(false)
          }
        }}
      />
      <button className="btn" disabled={pending} onClick={() => picker.current?.click()}>
        <Upload />
        {pending ? 'Reading…' : label}
      </button>
      {error && (
        <p className="reviewError" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

export function Migration() {
  const [input, load] = useState<Extract>()
  if (input) return <Assessment input={input} clear={() => load(undefined)} />
  return (
    <div className="stack migration">
      <section className="card pad stack">
        <div className="appLine">
          <div className="row">
            <FileSearch size={20} color="var(--blue)" />
            <h2>Incident migration assessment</h2>
          </div>
          <span className="badge blue">
            <LockKeyhole size={13} /> Local only
          </span>
        </div>
        <p>
          Check a service queue before moving it. Review field mappings, missing links, private journal
          counts and service clocks without creating records.
        </p>
        <div className="appLine reviewSteps">
          <div>
            <h3>1 · Prepare one snapshot</h3>
            <p>Use the example format with synthetic incident pages and a source manifest.</p>
          </div>
          <div>
            <h3>2 · Resolve blockers</h3>
            <p>Match source codes to destination values and investigate differences by ID.</p>
          </div>
          <div>
            <h3>3 · Save the evidence</h3>
            <p>Download the report and reusable mappings. Check the corrected snapshot again.</p>
          </div>
        </div>
        <div className="chipRow">
          <button className="btn primary" onClick={() => load(incidentExample())}>
            Review example <ArrowRight />
          </button>
          <ChooseFile label="Choose snapshot" receive={(text) => load(parseExtract(text))} />
          <button
            className="btn"
            onClick={() => download('incident-example.json', JSON.stringify(incidentExample(), null, 2))}
          >
            <Download />
            Download example
          </button>
        </div>
        <small>
          Up to 2,000 rows across 20 pages · 4 MiB JSON limit. Use synthetic data only. This review runs
          in your browser and sends no file contents to a server or model. Leaving the page clears the
          review.
        </small>
      </section>
    </div>
  )
}

const size = 20
const showMinutes = (n: number) =>
  new Intl.NumberFormat('en', { maximumFractionDigits: 3 }).format(n) + ' min'
const tabs = ['Findings', 'Choices', 'Fields', 'Service clocks'] as const
function Assessment({ input, clear }: { input: Extract; clear: () => void }) {
  const m = input.manifest
  const [choices, set] = useState<Choices>(m.choices)
  const report = useMemo(() => reviewIncidents(input, choices), [input, choices])
  const { summary: s, actions, inventory, clocks, codes, findings } = report
  const [tab, view] = useState<(typeof tabs)[number]>('Findings')
  const [filter, find] = useState(''),
    [reason, limit] = useState(''),
    [page, go] = useState(0)
  const [message, tell] = useState('')
  const missing = codes.filter((c) => !c.target).length
  function open(name: typeof tab, code = '') {
    view(name)
    limit(code)
    find('')
    go(0)
    tell('')
  }
  function replace(next: Choices, text: string) {
    set(next)
    tell(text)
    go(0)
  }
  const match = (text: string) => text.toLowerCase().includes(filter.trim().toLowerCase())
  const visible = {
    Findings: findings.filter(
      (f) =>
        (!reason || f.code === reason) && match([f.id, f.field, f.detail, reasons[f.code][0]].join(' ')),
    ),
    Choices: codes.filter((c) => match(c.field + ' ' + c.value)),
    Fields: inventory.filter((c) => match(c.field)),
    'Service clocks': clocks.filter((c) => match(c.id)),
  }
  const total = visible[tab].length
  const offset = page * size
  const first = actions[0]
  const options = [
    ['', 'All findings'],
    ...actions.map((a) => [a.code, a.title + ' (' + a.count + ')']),
  ] as [string, string][]
  return (
    <div className="stack migration">
      <section className="card pad stack">
        <div className="appLine">
          <div>
            <div className="chipRow">
              <h2>Incident migration assessment</h2>
              <span className={'badge ' + (first ? 'orange' : 'green')}>{report.status}</span>
            </div>
            <small>
              {m.source} · {m.asOf} · Local only
            </small>
          </div>
          <div className="chipRow">
            <button className="btn" onClick={clear}>
              <RotateCcw />
              Start over
            </button>
            <button
              className="btn"
              onClick={() => download('incident-review.json', JSON.stringify(report, null, 2))}
            >
              <Download />
              Download report
            </button>
          </div>
        </div>
        <div className="reviewMetrics" aria-live="polite">
          <div>
            <b>
              {s.unique} / {s.expected}
            </b>
            <p>Unique IDs / expected</p>
          </div>
          <div>
            <b>
              {s.blockedRows} / {s.rows}
            </b>
            <p>Rows with findings</p>
          </div>
          <div>
            <b>
              {inventory.filter((x) => x.declared && x.supported && x.present === s.rows).length} /{' '}
              {inventory.length}
            </b>
            <p>Fields covered</p>
          </div>
          <div>
            <b>
              {clocks.length} / {s.rows}
            </b>
            <p>Clocks compared</p>
          </div>
        </div>
        {first ? (
          <div className="reviewNext">
            <div>
              <h3>Next review · {first.title}</h3>
              <p>{first.fix}</p>
            </div>
            <button
              className="btn primary"
              onClick={() =>
                first.code === 'choice' && missing ? open('Choices') : open('Findings', first.code)
              }
            >
              {first.code === 'choice' && missing ? 'Map choices' : 'View findings'}
              <ArrowRight />
            </button>
          </div>
        ) : (
          <div className="row">
            <CheckCircle2 size={18} color="#128268" />
            <h3>Snapshot checks passed</h3>
          </div>
        )}
        <small>
          {s.pages} of {s.expectedPages} pages · {s.internalNotes} internal notes · {s.attachments}{' '}
          attachments reported. Counts are supplied by the source. No records were imported. Cutover
          still needs a separate rehearsal and approval.
        </small>
      </section>

      <section className="card pad stack">
        <div className="chipRow reviewTabs">
          {tabs.map((name, i) => (
            <button className="btn" aria-pressed={tab === name} key={name} onClick={() => open(name)}>
              {name} · {[findings.length, codes.length, inventory.length, clocks.length][i]}
            </button>
          ))}
        </div>
        {tab === 'Choices' && (
          <>
            <p>
              Use the source dictionary to confirm each code. Selections recalculate the checks
              immediately. Download mappings to reuse them on a later snapshot from this source.
            </p>
            <div className="chipRow">
              <button
                className="btn"
                onClick={() =>
                  download(
                    'incident-mappings.json',
                    JSON.stringify(
                      { format: 'galactique-incident-mapping-1', source: m.source, choices },
                      null,
                      2,
                    ),
                  )
                }
              >
                <Download />
                Download mappings
              </button>
              <ChooseFile
                label="Load mappings"
                receive={(text) =>
                  replace(readMappings(text, m.source), 'Loaded mappings for this source.')
                }
              />
              <button
                className="link"
                disabled={choices === m.choices}
                onClick={() => replace(m.choices, 'Original mappings restored.')}
              >
                Reset choices
              </button>
            </div>
            <b role="status">
              {message} {missing} unmapped codes · {findings.length} findings
            </b>
          </>
        )}
        {tab === 'Service clocks' && (
          <p>
            Monday to Friday · {m.calendar.startHour}:00–{m.calendar.endHour}:00 · {m.calendar.zone}.
            Calculations exclude holidays and holds. Negative balances are overdue. See Findings for
            clocks that could not be compared.
          </p>
        )}
        <div className="appLine">
          <Filter
            value={filter}
            change={(v) => {
              find(v)
              go(0)
            }}
            hint={
              tab === 'Findings'
                ? 'Find source ID, field or issue…'
                : tab === 'Choices'
                  ? 'Find field or code…'
                  : tab === 'Fields'
                    ? 'Find field…'
                    : 'Find source ID…'
            }
          />
          {tab === 'Findings' && (
            <Select
              label="Finding type"
              options={options}
              value={reason}
              onChange={(v) => {
                limit(v)
                go(0)
              }}
            />
          )}
        </div>
        <div>
          {tab === 'Findings' &&
            visible.Findings.slice(offset, offset + size).map((f, i) => <Finding key={i} item={f} />)}
          {tab === 'Choices' &&
            visible.Choices.slice(offset, offset + size).map((c) => (
              <div className="reviewLine" key={c.field + '/' + c.value}>
                <div>
                  <b>
                    {c.field} · {c.value}
                  </b>
                  <p>
                    {c.count} {c.count === 1 ? 'row' : 'rows'}
                  </p>
                </div>
                <Select
                  label={'Map ' + c.field + ' ' + c.value}
                  value={c.target}
                  placeholder="Unmapped"
                  options={targets[c.field].map(
                    (x) => [x, c.field === 'priority' ? x + ' · ' + priorities[+x - 1] : x] as const,
                  )}
                  onChange={(value) => {
                    const map = { ...choices[c.field] }
                    if (value) map[c.value] = value
                    else delete map[c.value]
                    set({ ...choices, [c.field]: map })
                    tell('')
                  }}
                />
              </div>
            ))}
          {tab === 'Fields' &&
            visible.Fields.slice(offset, offset + size).map((c) => (
              <div className="reviewLine" key={c.field}>
                <b>{c.field}</b>
                <span>
                  {c.present} of {s.rows} rows
                </span>
                <span
                  className={
                    'badge ' + (!c.supported || !c.declared || c.present !== s.rows ? 'orange' : 'green')
                  }
                >
                  {!c.supported
                    ? 'Unsupported'
                    : !c.declared
                      ? 'Undeclared'
                      : c.present !== s.rows
                        ? 'Missing values'
                        : 'Covered'}
                </span>
              </div>
            ))}
          {tab === 'Service clocks' &&
            visible['Service clocks'].slice(offset, offset + size).map((c, i) => (
              <div className="reviewLine" key={i}>
                <b>{c.id}</b>
                <span>Source {showMinutes(c.source)}</span>
                <span>Calculated {showMinutes(c.calculated)}</span>
                <span
                  className={'badge ' + (Math.abs(c.calculated - c.source) > 1e-8 ? 'orange' : 'green')}
                >
                  {Math.abs(c.calculated - c.source) > 1e-8 ? 'Difference' : 'Match'}
                </span>
              </div>
            ))}
          {!total && (
            <p>
              {findings.length === 0 && tab === 'Findings'
                ? 'No outstanding snapshot findings.'
                : 'No matching entries.'}
            </p>
          )}
        </div>
        {total > size && (
          <div className="appLine">
            <button className="btn thin" disabled={!page} onClick={() => go(page - 1)}>
              Previous
            </button>
            <small>
              {offset + 1}–{Math.min(offset + size, total)} of {total}
            </small>
            <button className="btn thin" disabled={offset + size >= total} onClick={() => go(page + 1)}>
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

function Finding({ item: f }: { item: Review['findings'][number] }) {
  const [title, action] = reasons[f.code]
  return (
    <div className="reviewLine">
      <div className="reviewKey">
        <b>{f.id || (f.page ? 'Source row' : 'Manifest')}</b>
        <p>{f.page ? 'Page ' + f.page + ' · Row ' + f.row : ''}</p>
      </div>
      <div className="grow">
        <h3>
          {title}
          {f.field ? ' · ' + f.field : ''}
        </h3>
        <p>
          {f.detail && <b>{f.detail} </b>}
          {action}
        </p>
      </div>
    </div>
  )
}
