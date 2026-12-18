import { Publications } from './publications'
import { useState } from 'react'
import { useApp, Select, Filter, Empty, Heading } from './common'
import { useResource } from './data'
import type { Answers, Reading } from '../shared/answers'
import type { Item } from '../shared/model'
import { mayWork } from '../shared/model'

function ReadPost({ entry }: { entry: Reading }) {
  const { show, busy, save } = useApp()
  const [expand, open] = useState(false)
  const detail = useResource<Item>(expand ? 'records/' + entry.id : '')
  const lesson = entry.format === 'Lesson'
  return (
    <article className="card pad stack">
      <small>
        {entry.format} · {entry.category || 'General'}
        {entry.team ? ' · Featured for ' + entry.team : ''}
      </small>
      <h2>{entry.title}</h2>
      {expand ? (
        <div className="prose">{detail?.data?.description || detail?.error || 'Opening…'}</div>
      ) : (
        <p>
          {entry.excerpt}
          {entry.excerpt.length === 300 ? '…' : ''}
        </p>
      )}
      <div className="row wrap">
        <button className="btn" onClick={() => open(!expand)}>
          {expand ? 'Collapse' : 'Read in full'}
        </button>
        <button className="link" onClick={() => show(entry.id)}>
          Open {entry.id}
        </button>
        {entry.format !== 'Reference' &&
          (entry.acknowledged ? (
            <b>{lesson ? 'Completed' : 'Acknowledged'}</b>
          ) : (
            expand &&
            detail?.data &&
            (detail.data.version !== entry.version ? (
              <p>Updated since this page loaded. Refresh before continuing.</p>
            ) : (
              <button
                className="btn primary"
                disabled={busy}
                onClick={() =>
                  save(
                    'answers',
                    { id: entry.id, version: entry.version },
                    lesson ? 'Lesson completed' : 'Update acknowledged',
                  )
                }
              >
                {lesson ? 'Mark complete' : 'Acknowledge'}
              </button>
            ))
          ))}
        {entry.count !== undefined && entry.format !== 'Reference' && (
          <small>
            {entry.count} {lesson ? 'completions' : 'acknowledgements'} for this revision
          </small>
        )}
      </div>
    </article>
  )
}
export function Learning() {
  const { byKey, user, open, create } = useApp()
  const [term, search] = useState(''),
    [format, pick] = useState('All'),
    [page, turn] = useState(0)
  const result = useResource<Answers>(
    'answers?' + new URLSearchParams({ q: term, format, offset: String(page * 10) }),
    140,
  )
  const data = result?.data
  return (
    <div className="stack">
      <Heading
        title="Learning and updates"
        sub="Published guidance, lessons and announcements. Team features affect ordering. Everyone with article access can still read them."
      >
        {mayWork(byKey.knowledge, user) && (
          <button
            className="btn"
            onClick={() => create('knowledge', { fields: { Format: 'Lesson', Audience: 'Everyone' } })}
          >
            Write a post
          </button>
        )}
      </Heading>
      {user.role === 'admin' && <SearchSettings />}
      <div className="toolbar">
        <Filter
          hint="Find an answer or service…"
          value={term}
          change={(v) => {
            search(v.slice(0, 300))
            turn(0)
          }}
        />
        <Select
          label="Content type"
          value={format}
          options={['All', 'Lesson', 'Announcement', 'Reference']}
          onChange={(v) => {
            pick(v)
            turn(0)
          }}
        />
      </div>
      {page === 0 && ['All', 'Reference'].includes(format) && <Publications term={term} />}
      {data ? (
        <>
          {data.partial && <p>Searching the most recent 1,000 accessible publications.</p>}
          {data.services.length > 0 && (
            <div className="row wrap">
              <strong>Related services</strong>
              {data.services.map((name) => (
                <button key={name} className="btn" onClick={() => open({ type: 'order', id: name })}>
                  {name}
                </button>
              ))}
            </div>
          )}
          {!data.rows.length && <Empty>No matching publications</Empty>}
          {data.rows.map((entry) => (
            <ReadPost key={entry.id + '-' + entry.version} entry={entry} />
          ))}
          {(page > 0 || data.more) && (
            <div className="row">
              <button className="btn" disabled={!page} onClick={() => turn(page - 1)}>
                Previous
              </button>
              <span>Page {page + 1}</span>
              <button className="btn" disabled={!data.more} onClick={() => turn(page + 1)}>
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <p>{result?.error || 'Searching…'}</p>
      )}
    </div>
  )
}

type Vocabulary = { version: number; groups: string[][] }
type Sample = { titles: string[]; services: string[]; total: number; partial: boolean }
function SearchSettings() {
  const settings = useResource<Vocabulary>('search-settings')?.data
  const { save, busy } = useApp()
  const [draft, modify] = useState<{ text: string; version: number }>()
  const [query, change] = useState('')
  const [compare, view] = useState<{ before: Sample; after: Sample }>()
  if (!settings) return null
  const text = draft?.text ?? settings.groups.map((g) => g.join(', ')).join('\n')
  const version = draft?.version ?? settings.version
  const groups = text
    .split('\n')
    .filter((x) => x.trim())
    .map((line) => line.split(',').map((t) => t.trim()))
  const stale = settings.version !== version
  return (
    <details className="card pad">
      <summary>Search vocabulary</summary>
      <div className="stack">
        <p>
          Group equivalent single words on one line, separated by commas. Each word can belong to one
          group. Published changes affect learning, help and Agent lookups for all users. Article
          visibility stays the same.
        </p>
        <label>
          Synonym groups
          <textarea
            rows={8}
            value={text}
            disabled={busy}
            onChange={(e) => {
              modify({ text: e.target.value, version })
              view(undefined)
            }}
          />
        </label>
        <label>
          Test search
          <input
            value={query}
            disabled={busy}
            maxLength={180}
            onChange={(e) => {
              change(e.target.value)
              view(undefined)
            }}
          />
        </label>
        {stale && (
          <p role="alert">
            Settings changed since you began editing. Reload the published groups before testing again.
          </p>
        )}
        <div className="row wrap">
          <button
            className="btn"
            disabled={!query.trim() || busy || stale}
            onClick={async () => view(await save('search-settings', { version, groups, query }, ''))}
          >
            Compare results
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={() => {
              modify(undefined)
              view(undefined)
            }}
          >
            Reload published groups
          </button>
        </div>
        {compare && !stale && (
          <>
            <div className="formgrid">
              {(['before', 'after'] as const).map((k) => (
                <section key={k}>
                  <h3>{k === 'before' ? 'Published matches' : 'Proposed matches'}</h3>
                  <p>
                    {compare[k].total} publications{compare[k].partial ? ' in recent results' : ''} ·{' '}
                    {compare[k].services.length} suggested services
                  </p>
                  {[...compare[k].titles, ...compare[k].services].map((title, i) => (
                    <p key={i}>{title}</p>
                  ))}
                </section>
              ))}
            </div>
            {draft && (
              <button
                className="btn primary"
                disabled={busy}
                onClick={async () => {
                  if (
                    await save('search-settings', { version, groups }, 'Search vocabulary published')
                  ) {
                    modify(undefined)
                    view(undefined)
                  }
                }}
              >
                Publish vocabulary
              </button>
            )}
          </>
        )}
      </div>
    </details>
  )
}
