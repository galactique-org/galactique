import { useState } from 'react'
import type { Library } from '../server/publications'
import { useApp } from './common'
import { useData } from './data'
import { groups } from '../shared/model'
export function Publications({ term }: { term: string }) {
  const { user } = useApp()
  const data = useData<Library>('library?q=' + encodeURIComponent(term), 150)
  if (!data || (!data.pages.length && user.role !== 'admin')) return null
  return (
    <div className="stack">
      {user.role === 'admin' && !term && <Editor key={data.version} data={data} />}
      {data.pages.map((p) => (
        <details key={p.id} className="card pad">
          <summary>
            {p.title} · {data.source}
          </summary>
          <p className="prose">{p.body}</p>
          <a className="link" rel="noreferrer" target="_blank" href={p.link}>
            View source · {new URL(p.link).hostname}
          </a>
        </details>
      ))}
    </div>
  )
}
function Editor({ data }: { data: Library }) {
  const { save, busy, notify } = useApp()
  const [source, set] = useState(data.source),
    [text, edit] = useState(JSON.stringify(data.pages, null, 2))
  const [review, preview] = useState<Library['pages']>()
  return (
    <details className="card pad">
      <summary>Sync external articles · revision {data.version}</summary>
      <div className="stack">
        <p>
          Supply only approved articles. This replaces the full collection. Omitted articles lose access.
          Verify the source permissions for each audience before publishing.
        </p>
        <label>
          Source
          <input
            value={source}
            onChange={(e) => {
              set(e.target.value)
              preview(undefined)
            }}
          />
        </label>
        <label>
          Articles as JSON
          <textarea
            rows={6}
            value={text}
            onChange={(e) => {
              edit(e.target.value)
              preview(undefined)
            }}
          />
        </label>
        <small>
          Each article needs id, title, body, link (HTTPS) and audience (Everyone, Staff or a team such
          as {groups[0]}).
        </small>
        {!review ? (
          <button
            className="btn"
            disabled={!source.trim()}
            onClick={() => {
              try {
                const p = JSON.parse(text)
                if (
                  !Array.isArray(p) ||
                  p.some(
                    (r) =>
                      !r ||
                      ['title', 'link', 'body', 'id', 'audience'].some((k) => typeof r[k] !== 'string'),
                  )
                )
                  throw Error()
                preview(p)
              } catch {
                notify('Check the article array and required text fields.', true)
              }
            }}
          >
            Review replacement
          </button>
        ) : (
          <>
            {review.map((p, i) => (
              <div key={i} className="prose">
                {p.id} · {p.title} · {p.audience} · {p.link}
              </div>
            ))}
            <p>
              Removing {data.pages.filter((a) => !review.some((b) => a.id === b.id)).length} existing
              articles.
            </p>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() =>
                save(
                  'library',
                  { source, version: data.version, pages: review },
                  'Articles synchronized',
                )
              }
            >
              Replace collection with {review.length} articles
            </button>
          </>
        )}
      </div>
    </details>
  )
}
