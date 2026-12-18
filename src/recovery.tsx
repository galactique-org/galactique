import { useState } from 'react'
import { api } from './common'
export function Recovery({ enroll = false }: { enroll?: boolean }) {
  const [result, set] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const body = result ? (
    <div className="stack" role="status">
      <b>{enroll ? 'One-time recovery code' : 'Replacement workspace key'}</b>
      <p>
        Store this privately now. It is shown only once.{' '}
        {enroll
          ? 'The previous code is invalid. This one expires in 90 days or on an account change.'
          : 'All prior sessions are signed out. Sign in with this new key and generate a new recovery code.'}
      </p>
      <code style={{ overflowWrap: 'anywhere', userSelect: 'all' }}>{result}</code>
      <button type="button" className="btn" onClick={() => set('')}>
        Hide and discard from this screen
      </button>
    </div>
  ) : (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        const form = e.currentTarget
        const data = Object.fromEntries(new FormData(form))
        wait(true)
        fail('')
        try {
          const reply = await api('recovery/' + (enroll ? 'enroll' : 'redeem'), data)
          form.reset()
          set(enroll ? reply.code : reply.key)
        } catch {
          fail('Unable to verify. Check your details or contact the workspace administrator.')
        } finally {
          wait(false)
        }
      }}
    >
      {!enroll && (
        <>
          <h2>Recover workspace access</h2>
          <p>
            Use the code saved from My account. This replaces the old key and ends all sessions. If you
            did not save a code, contact your administrator.
          </p>
          <label>
            Account name
            <input required name="account" autoComplete="username" />
          </label>
        </>
      )}
      <label>
        {enroll ? 'Confirm current workspace key' : 'One-time recovery code'}
        <input
          type="password"
          required
          name={enroll ? 'key' : 'code'}
          autoComplete={enroll ? 'current-password' : 'one-time-code'}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>
        {enroll ? 'Generate replacement code' : 'Replace workspace key'}
      </button>
    </form>
  )
  return enroll ? (
    <details>
      <summary>Set up a recovery code</summary>
      <p>Generate a single-use backup for a lost key. This will invalidate any previous code.</p>
      {body}
    </details>
  ) : (
    body
  )
}
