import { useState } from 'react'
import { appointment, calendar } from '../shared/calendar'
import type { Item } from '../shared/model'
import { participantActions, actions } from '../shared/participation'
import { useApp, api, download, stamp } from './common'
export type DraftVisit = {
  version: number
  participate: 'travel' | 'arrive' | 'finish'
  note: string
  hours?: number
  parts?: string
}
export function CalendarExport({ record }: { record: Item }) {
  const slot = appointment(record)
  if (!slot) return null
  return (
    <details>
      <summary>Review calendar export</summary>
      <p>
        {slot.summary} · {stamp(slot.start)} – {stamp(slot.end)} (
        {Intl.DateTimeFormat().resolvedOptions().timeZone})
      </p>
      <p>
        Only the record number and time will appear. Import the file in your calendar. No invites are
        sent.
      </p>
      <button
        type="button"
        className="btn"
        onClick={() => download(record.id + '.ics', calendar(record), 'text/calendar')}
      >
        Download calendar file
      </button>
    </details>
  )
}
export function PendingVisit({ id, draft }: { id: string; draft: DraftVisit }) {
  const { save, busy, user, workspace, queueVisit, notify, reload } = useApp()
  const [checking, wait] = useState(false),
    [conflict, review] = useState<Item>()
  async function retry() {
    wait(true)
    try {
      if (!navigator.onLine) throw Error('Reconnect before sending.')
      const session = await api('workspace')
      if (session.user.name !== user.name || session.workspace !== workspace)
        throw Error('Sign back into the original workspace.')
      const current: Item = await api('records/' + id)
      if (current.version !== draft.version) {
        review(current)
        await reload()
        return
      }
      if (!participantActions(current, session.user).includes(draft.participate))
        throw Error('Assignment changed. Check with dispatch.')
      if (await save('records/' + id, draft, 'Visit updated', 'PATCH')) queueVisit(id)
    } catch (e: any) {
      notify(e.message, true)
    } finally {
      wait(false)
    }
  }
  const allowed = conflict && participantActions(conflict, user).includes(draft.participate)
  return (
    <div className="actionform stack">
      <b>Unsent · {actions[draft.participate]}</b>
      <small>Kept in this tab until reload or sign-out. Reconnect and review before sending.</small>
      <p>
        {draft.note} {draft.hours ? draft.hours + ' hours' : ''} {draft.parts}
      </p>
      {conflict && (
        <>
          <p>
            Visit changed from revision {draft.version} to {conflict.version}. Current state ·{' '}
            {conflict.state}.{' '}
            {allowed ? 'Check the new details before reapplying.' : 'This action no longer applies.'}
          </p>
          {allowed && (
            <button
              className="btn"
              disabled={checking || busy}
              onClick={() => {
                queueVisit(id, { ...draft, version: conflict.version })
                review(undefined)
              }}
            >
              Use reviewed revision
            </button>
          )}
        </>
      )}
      <div className="row wrap">
        <button className="btn" disabled={checking || busy} onClick={() => queueVisit(id)}>
          Discard draft
        </button>
        {!conflict && (
          <button className="btn primary" disabled={checking || busy} onClick={retry}>
            Check and send
          </button>
        )}
      </div>
    </div>
  )
}
