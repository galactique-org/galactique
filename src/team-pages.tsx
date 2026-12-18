import { useState } from 'react'
import { FileText, Plus, Search, History } from 'lucide-react'
import { wordPage } from './team-office'
import { useApp, download } from './common'
import { Compose, FileLink, TaskLink, Thread } from './team'
import { useTeam } from './team-context'
import type { WorkItem } from '../shared/team'

export function Pages({ id, select }: { id: string; select: (id: string) => void }) {
  const { team } = useTeam()
  const [find, search] = useState('')
  const [creating, toggle] = useState(false)
  const docs = team.items.filter(
    (i) =>
      i.type === 'Document' &&
      [i.title, i.history.at(-1)!.text, ...i.replies.map((r) => r.text)]
        .join(' ')
        .toLowerCase()
        .includes(find.trim().toLowerCase()),
  )
  const doc = docs.find((d) => d.id === id) || docs[0]
  return (
    <div className="tsPages">
      <div className="tsAside">
        <div className="filter row">
          <Search size={15} />
          <input
            type="search"
            aria-label="Search pages"
            value={find}
            onChange={(e) => search(e.target.value)}
            placeholder="Search pages"
          />
        </div>
        {team.canEdit && (
          <button className="btn" onClick={() => toggle(!creating)}>
            <Plus />
            New page
          </button>
        )}
        {docs.map((d) => (
          <button
            key={d.id}
            className={'tsPageLink ' + (doc === d && !creating ? 'tsChosen' : '')}
            onClick={() => {
              toggle(false)
              select(d.id)
            }}
          >
            <FileText size={15} />
            {d.title}
            {!!d.unread && <small>{d.unread} unread</small>}
          </button>
        ))}
      </div>
      {creating ? (
        <Compose
          type="Document"
          done={(code) => {
            toggle(false)
            search('')
            select(code)
          }}
        />
      ) : doc ? (
        <Page key={doc.id} doc={doc} />
      ) : (
        <p className="tsEmpty">{find ? 'No matching pages.' : 'No pages here yet.'}</p>
      )}
    </div>
  )
}
function Page({ doc }: { doc: WorkItem }) {
  const { send, team, fresh } = useTeam()
  const { show, notify } = useApp()
  const [draft, write] = useState<{ text: string; base: number; suggestion: boolean }>()
  const [revision, pick] = useState(0)
  const history = doc.history,
    current = history.length
  const selected = revision || current,
    rev = history[selected - 1] || history[current - 1]
  const guest = team.role === 'Guest'
  const stale = draft && draft.base !== current
  return (
    <article className="stack">
      <div className="tsLine">
        <span className="badge blue">
          {doc.audience === 'Guests' ? 'Shared with guests' : 'Team only'}
        </span>
        {doc.decisionFor && (
          <button className="link" onClick={() => show(doc.decisionFor!)}>
            Decision for {doc.decisionFor}
          </button>
        )}
      </div>
      <h2 className="tsTitle">{doc.title}</h2>
      <div className="row wrap">
        <small>
          {rev.date} · {rev.author}
        </small>
        {!guest && (
          <>
            <History size={15} />
            <select
              aria-label="Revision"
              value={selected}
              onChange={(e) => pick(+e.target.value === current ? 0 : +e.target.value)}
            >
              {history.map((_, i) => (
                <option key={i} value={i + 1}>
                  Revision {i + 1}
                  {i + 1 === current ? ' · current' : ''}
                </option>
              ))}
            </select>
          </>
        )}
        <FileLink hash={rev.file} />
        <button
          className="link"
          onClick={async () => {
            try {
              const current = (await fresh()).items.find((i) => i.id === doc.id)?.history[selected - 1]
              if (!current || JSON.stringify(rev) !== JSON.stringify(current))
                throw Error('Revision unavailable. Refresh this page.')
              download(
                doc.id + '.docx',
                new Uint8Array(await wordPage(doc.title, current)),
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              )
            } catch (e) {
              notify((e as Error).message, true)
            }
          }}
        >
          Export Word
        </button>
      </div>
      <p className="tsPageText">{rev.text}</p>
      {!guest && !draft && (
        <div className="row wrap">
          {team.canEdit &&
            (selected === current ? (
              <button
                className="btn primary"
                onClick={() => write({ text: rev.text, base: current, suggestion: false })}
              >
                Edit page
              </button>
            ) : (
              <button
                className="btn primary"
                onClick={async () => {
                  if (
                    await send('restore', {
                      item: doc.id,
                      revision: String(selected),
                      base: String(current),
                    })
                  )
                    pick(0)
                }}
              >
                Restore as new revision
              </button>
            ))}
          {selected === current && (
            <button
              className="btn"
              onClick={() => write({ text: rev.text, base: current, suggestion: true })}
            >
              Suggest a change
            </button>
          )}
          <TaskLink item={doc} />
        </div>
      )}
      {draft && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (
              !stale &&
              (await send(draft.suggestion ? 'propose' : 'publish', {
                item: doc.id,
                text: draft.text,
                base: String(draft.base),
              }))
            ) {
              write(undefined)
              pick(0)
            }
          }}
        >
          {stale && (
            <div className="tsWarn">
              <strong>Another revision was published.</strong>
              <p>{history.at(-1)!.text}</p>
              <button
                type="button"
                className="link"
                onClick={() => {
                  pick(0)
                  write({ ...draft, base: current })
                }}
              >
                Keep my draft against revision {current}
              </button>
            </div>
          )}
          <label>
            Your draft · based on revision {draft.base}
            <textarea
              value={draft.text}
              maxLength={8000}
              required
              rows={10}
              onChange={(e) => write({ ...draft, text: e.target.value })}
            />
          </label>
          <div className="row wrap">
            <button className="btn primary" disabled={!!stale}>
              {draft.suggestion ? 'Send suggestion' : 'Publish revision'}
            </button>
            <button type="button" className="link" onClick={() => write(undefined)}>
              Discard draft
            </button>
          </div>
        </form>
      )}
      {doc.proposals.map((r) => (
        <section key={r.id} className="tsPost">
          <strong>
            Suggestion from {r.author} · revision {r.base}
          </strong>
          <p>{r.text}</p>
          {team.canEdit && (
            <div className="row wrap">
              {r.base === current ? (
                <button
                  className="btn thin"
                  onClick={() => send('review', { item: doc.id, id: r.id, choice: 'Accept' })}
                >
                  Accept suggestion
                </button>
              ) : (
                <small>Earlier revision · merge manually</small>
              )}
              <button
                className="link"
                onClick={() => send('review', { item: doc.id, id: r.id, choice: 'Dismiss' })}
              >
                Dismiss
              </button>
            </div>
          )}
        </section>
      ))}
      <Thread item={doc} />
    </article>
  )
}
