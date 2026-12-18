import { useState } from 'react'
import { FileText, Plus, Search, History } from 'lucide-react'
import { wordPage } from './team-office'
import { useApp, download } from './common'
import { FileLink, TaskLink, Thread } from './team'
import { Attach, fileBytes } from './team-compose'
import { readWord } from './team-import'
import { Paper, validPage } from './team-editor'
import type { Content } from './team-editor'
import { useTeam, useRoomDraft, localCode } from './team-context'
import type { WorkItem } from '../shared/team'

export function Pages({ id, select }: { id: string; select: (id: string) => void }) {
  const { team } = useTeam()
  const [find, search] = useState('')
  const [creating, toggle] = useRoomDraft('creating', false)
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
        <NewPage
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
  const [draft, write] = useRoomDraft<(Content & { base: number; suggestion: boolean }) | undefined>(
    'edit:' + doc.id,
    undefined,
  )
  const [posting, wait] = useState(false)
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
              disabled={!!draft}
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
          disabled={!!draft}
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

      {!guest && !draft && (
        <div className="row wrap">
          {team.canEdit &&
            (selected === current ? (
              <button
                className="btn primary"
                onClick={() =>
                  write({ text: rev.text, rich: rev.rich, base: current, suggestion: false })
                }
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
              onClick={() => write({ text: rev.text, rich: rev.rich, base: current, suggestion: true })}
            >
              Suggest a change
            </button>
          )}
          <TaskLink item={doc} />
        </div>
      )}
      {!draft && <Paper value={rev} />}
      {draft && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (stale || posting || !validPage(draft)) return
            wait(true)
            if (
              await send(draft.suggestion ? 'propose' : 'publish', {
                item: doc.id,
                text: draft.text,
                rich: draft.rich || '',
                base: String(draft.base),
              })
            ) {
              write(undefined)
              pick(0)
            }
            wait(false)
          }}
        >
          {stale && (
            <div className="tsWarn">
              <strong>Another revision was published.</strong>
              <Paper value={history.at(-1)!} />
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
          <small>Your draft · based on revision {draft.base} · Unpublished</small>
          <Paper
            value={draft}
            label="Your draft"
            locked={posting}
            change={(value) => write({ ...draft, ...value })}
          />
          {!validPage(draft) && (
            <p role="alert">Use 1–8,000 characters and reduce extensive formatting.</p>
          )}
          <div className="row wrap">
            <button className="btn primary" disabled={posting || !!stale || !validPage(draft)}>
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
          <Paper value={r} />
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

type NewDraft = Content & { title: string; file?: File; audience: string; id: string }
function NewPage({ done }: { done: (id: string) => void }) {
  const { send } = useTeam()
  const { notify } = useApp()
  const [busy, wait] = useState(false)
  const [version, reset] = useState(0)
  const [id] = useState(() => localCode())
  const [saved, set] = useRoomDraft<NewDraft | undefined>('newPage', undefined)
  const draft = saved || { text: '', title: '', id, audience: 'Team' }
  const patch = (values: Partial<NewDraft>) => set({ ...draft, ...values })
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy || !validPage(draft)) return
        wait(true)
        try {
          const { file, ...values } = draft
          if (await send('post', { type: 'Document', ...values, ...(await fileBytes(file)) })) {
            set(undefined)
            done(draft.id)
          }
        } catch (err) {
          notify((err as Error).message, true)
        } finally {
          wait(false)
        }
      }}
    >
      <input
        required
        className="tpTitle"
        name="title"
        aria-label="Subject"
        placeholder="Untitled page"
        maxLength={180}
        disabled={busy}
        value={draft.title}
        onChange={(e) => patch({ title: e.target.value })}
      />
      <div className="tsLine">
        <label className="btn thin tsUpload">
          Load Word paragraphs
          <input
            type="file"
            accept=".docx"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              if (draft.text) return notify('Clear the body first to protect your draft.', true)
              wait(true)
              try {
                const text = await readWord(file)
                patch({
                  text,
                  rich: '',
                  title: draft.title || file.name.replace(/\.docx$/i, '').slice(0, 180),
                })
                reset(version + 1)
                notify('Loaded as text. Check the title and body before sharing.')
              } catch (err) {
                notify((err as Error).message, true)
              } finally {
                wait(false)
              }
            }}
          />
        </label>
        <small>Only paragraph text is imported.</small>
      </div>
      <Paper key={version} value={draft} change={patch} locked={busy} />
      {!validPage(draft) && draft.text.length > 0 && (
        <p role="alert">Use 1–8,000 characters and reduce extensive formatting.</p>
      )}
      <div className="tsActions">
        <select
          aria-label="Post visibility"
          disabled={busy}
          value={draft.audience}
          onChange={(e) => patch({ audience: e.target.value })}
        >
          <option value="Team">Team only</option>
          <option value="Guests">Include guests</option>
        </select>
        <Attach file={draft.file} select={(file) => patch({ file })} />
        <button className="btn primary" disabled={busy || !validPage(draft)}>
          Create page
        </button>
      </div>
    </form>
  )
}
