import { useState } from 'react'
import type { KeyboardEvent } from 'react'
import { MailOpen, Minus, Paperclip, Send, Trash2, X } from 'lucide-react'
import { readMail } from '../shared/team-mail'
import { useApp } from './common'
import { localCode, useRoomDraft, useTeam } from './team-context'

export async function fileBytes(file?: File): Promise<Record<string, string>> {
  if (!file?.size) return {}
  if (file.size > 375000) throw Error('Attachments can be up to 375 KB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 16000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16000))
  return { bytes: btoa(binary) }
}
export function Attach({ file, select }: { file?: File; select: (file?: File) => void }) {
  return file ? (
    <button type="button" className="link" onClick={() => select()} title="Remove attachment">
      <X size={16} />
      {file.name}
    </button>
  ) : (
    <label className="btn thin tsUpload" title="Up to 375 KB">
      <Paperclip />
      Attach file
      <input type="file" onChange={(e) => select(e.target.files?.[0])} />
    </label>
  )
}
type Draft = { title: string; text: string; audience: string; id: string; file?: File }
export function Composer({
  done,
  close,
  subject = false,
}: {
  done: (id: string) => void
  close?: () => void
  subject?: boolean
}) {
  const { team, kind, send } = useTeam()
  const { notify } = useApp()
  const mail = kind === 'mail'
  const [draft, save] = useRoomDraft<Draft | undefined>('composer', undefined)
  const [pending, wait] = useState(false)
  const [id, reset] = useState(() => localCode())
  const data = draft || { id, title: '', text: '', audience: 'Team' }
  function patch(next: Partial<Draft>) {
    save({ ...data, ...next })
  }
  function shortcut(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      e.key === 'Enter' &&
      !e.nativeEvent.isComposing &&
      !e.shiftKey &&
      (!mail || e.metaKey || e.ctrlKey)
    ) {
      e.preventDefault()
      e.currentTarget.form?.requestSubmit()
    }
  }
  return (
    <form
      className={mail ? 'tmComposer' : 'tsChatBox'}
      onSubmit={async (e) => {
        e.preventDefault()
        if (pending || !data.text.trim()) return
        wait(true)
        try {
          const { file, ...values } = data
          const title =
            values.title.trim() || Array.from(values.text.trim().split('\n')[0]).slice(0, 80).join('')
          if (
            await send('post', {
              ...values,
              title,
              type: mail ? 'Mail' : 'Message',
              ...(await fileBytes(file)),
            })
          ) {
            save(undefined)
            reset(localCode())
            done(values.id)
          }
        } catch (err) {
          notify((err as Error).message, true)
        } finally {
          wait(false)
        }
      }}
    >
      <fieldset disabled={pending}>
        {mail && (
          <>
            <div className="tsLine">
              <h2>New message</h2>
              <div className="row">
                <button type="button" className="icon" title="Minimize draft" onClick={close}>
                  <Minus />
                </button>
                <button
                  type="button"
                  className="icon"
                  title="Discard draft"
                  onClick={() => {
                    save(undefined)
                    close?.()
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
            <div className="row wrap">
              <small>To</small>
              <strong>{team.name}</strong>
              <span className="badge">Internal only</span>
            </div>
          </>
        )}
        {(mail || subject || data.title) && (
          <input
            name="title"
            aria-label="Subject"
            autoFocus={mail || subject}
            required={mail}
            maxLength={180}
            value={data.title}
            onChange={(e) => patch({ title: e.target.value })}
            placeholder={mail ? 'Subject' : 'Subject (optional)'}
          />
        )}
        <textarea
          name="text"
          aria-label="Body"
          required
          maxLength={8000}
          rows={mail ? 8 : 1}
          placeholder={mail ? 'Write to everyone in this mailbox…' : 'Message #' + team.name}
          value={data.text}
          onChange={(e) => patch({ text: e.target.value })}
          onKeyDown={shortcut}
        />
        <div className="tsActions">
          <Attach file={data.file} select={(file) => patch({ file })} />
          {mail && (
            <label
              className="btn thin tsUpload"
              title="Single-part UTF-8 .eml up to 64 KB. Addresses and files stay out."
            >
              <MailOpen />
              Load plain text email
              <input
                type="file"
                accept=".eml"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  if (data.title || data.text)
                    return notify('Clear the subject and body first to protect your draft.', true)
                  wait(true)
                  try {
                    if (file.size > 64000) throw Error('Choose mail under 64 KB.')
                    patch(
                      await readMail(
                        new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()),
                      ),
                    )
                    notify('Review the imported subject and body. Addresses and files were omitted.')
                  } catch (err) {
                    notify((err as Error).message, true)
                  } finally {
                    wait(false)
                  }
                }}
              />
            </label>
          )}
          <select
            aria-label="Post visibility"
            value={data.audience}
            onChange={(e) => patch({ audience: e.target.value })}
          >
            <option value="Team">Team only</option>
            <option value="Guests">Include guests</option>
          </select>
          {!mail && <small>Enter to send · Shift + Enter for a new line</small>}
          <button className="btn primary" disabled={!data.text.trim() || (mail && !data.title.trim())}>
            <Send />
            {mail ? 'Deliver internally' : 'Post'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}
