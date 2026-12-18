import { useState } from 'react'
import { seal, unseal, encode, decode, type Sealed, type ProtectedContent } from '../shared/sealed'
import { useResource } from './data'
import { useApp } from './common'
export function ProtectedNote({ id }: { id: string }) {
  const path = 'protected/' + id
  const result = useResource<Sealed>(path)
  if (!result?.data || result.refreshing) return <p>{result?.error || 'Checking access…'}</p>
  return <SafeEditor key={id + ':' + result.data.version} id={id} doc={result.data} />
}
function SafeEditor({ id, doc }: { id: string; doc: Sealed }) {
  const { save, notify, busy } = useApp()
  const [key, setKey] = useState(''),
    [token, authorize] = useState<string>(),
    [content, edit] = useState<ProtectedContent>({ note: '' }),
    [pending, preview] = useState<Awaited<ReturnType<typeof seal>>>(),
    [saved, confirm] = useState(false),
    [loading, wait] = useState(false),
    [committed, finish] = useState(false)
  // Keep the unlock control out of the DOM until the latest ciphertext is loaded.
  if (committed) return <p>Saved. Reopen this tab to check the latest revision.</p>
  const file = content.file
  return (
    <div className="stack">
      <h3>Protected note · {doc.version ? 'revision ' + doc.version : 'new'}</h3>
      <p>
        Only the creator can open this note and its file. Both are encrypted in this browser. Regular
        fields and attachments are separate. Use sample data only.
      </p>
      {pending ? (
        <>
          <p>
            Store these two keys separately. You need either key and the same account to open this
            revision. Saving replaces both previous keys for the current copy.
          </p>
          <label>
            Unlock key
            <input readOnly value={pending.key} />
          </label>
          <label>
            Recovery key
            <input readOnly value={pending.backup} />
          </label>
          <label>
            <input type="checkbox" checked={saved} onChange={(e) => confirm(e.target.checked)} /> I saved
            the new keys
          </label>
          <div className="row">
            <button className="btn" disabled={busy} onClick={() => preview(undefined)}>
              Back
            </button>
            <button
              className="btn primary"
              disabled={busy || !saved}
              onClick={async () => {
                if (
                  await save(
                    'protected/' + id,
                    { doc: pending.doc, previous: token },
                    'Encrypted revision saved',
                  )
                ) {
                  finish(true)
                  preview(undefined)
                  edit({ note: '' })
                  authorize(undefined)
                  setKey('')
                }
              }}
            >
              Save encrypted revision
            </button>
          </div>
        </>
      ) : doc.version && !token ? (
        <>
          <label>
            Unlock or recovery key
            <input
              autoComplete="off"
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </label>
          <button
            className="btn"
            onClick={async () => {
              try {
                const result = await unseal(id, doc, key)
                authorize(result.token)
                edit(result.content)
                setKey('')
              } catch {
                notify('Cannot unlock this revision. Check the key and try again.', true)
              }
            }}
          >
            Unlock
          </button>
        </>
      ) : (
        <>
          <label>
            Note
            <textarea
              maxLength={12000}
              value={content.note}
              onChange={(e) => edit({ ...content, note: e.target.value })}
            />
          </label>
          {file && (
            <div className="row wrap">
              <button
                className="link"
                onClick={() => {
                  const a = document.createElement('a')
                  a.download = file.name
                  a.href = URL.createObjectURL(
                    new Blob([decode(file.bytes)], { type: 'application/octet-stream' }),
                  )
                  a.click()
                  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
                }}
              >
                Download {file.name}
              </button>
              <button className="btn" onClick={() => edit({ note: content.note })}>
                Remove file
              </button>
            </div>
          )}
          <label>
            Optional file · up to 512 KB
            <input
              type="file"
              disabled={loading}
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                if (f.size > 524288) return notify('File is larger than 512 KB', true)
                wait(true)
                try {
                  const bytes = encode(new Uint8Array(await f.arrayBuffer()))
                  edit((old) => ({ ...old, file: { name: f.name, bytes } }))
                } catch {
                  notify('File unavailable', true)
                } finally {
                  wait(false)
                }
              }}
            />
          </label>
          <button
            className="btn"
            disabled={loading || (!file && !content.note.trim())}
            onClick={async () => {
              confirm(false)
              try {
                preview(await seal(id, doc.version + 1, content))
              } catch {
                notify('Encryption unavailable. Use a secure browser.', true)
              }
            }}
          >
            {token ? 'Rotate keys and encrypt' : 'Encrypt with new keys'}
          </button>
        </>
      )}
    </div>
  )
}
