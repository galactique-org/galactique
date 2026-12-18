import { useState } from 'react'
import { startRegistration, startAuthentication } from '@simplewebauthn/browser'
import { Fingerprint } from 'lucide-react'

// A fragment never enters HTTP request paths. Clear it before navigation,
// telemetry or the workspace router can persist it.
const invite = location.hash.match(/^#enroll=([\w-]{43})$/)?.[1]
export const enrolling = !!invite
if (invite) history.replaceState(null, '', location.pathname)

async function post(action: string, body: unknown) {
  const r = await fetch('/api/passkeys/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error || 'Unable to continue.')
  return data
}
export function PasskeyForm({ owner = false }: { owner?: boolean }) {
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        const email = String(new FormData(e.currentTarget).get('email')).trim()
        wait(true)
        fail('')
        try {
          if (!window.PublicKeyCredential) throw Error('Use a browser with passkey support over HTTPS.')
          const optionsJSON = await post('options', { email, invite })
          let response
          try {
            response = invite
              ? await startRegistration({ optionsJSON })
              : await startAuthentication({ optionsJSON })
          } catch {
            throw Error('Passkey verification didn’t finish. Try again or choose another device.')
          }
          await post('finish', { challenge: optionsJSON.challenge, response, invite })
          location.reload()
        } catch (err) {
          fail(err instanceof Error ? err.message : 'Unable to sign in. Try again.')
          wait(false)
        }
      }}
    >
      <p>
        {invite
          ? 'Enter the email on your invitation, then save your passkey on a device you trust.'
          : 'Enter your account email, then use your device to confirm it’s you.'}
      </p>
      <label>
        Email address
        <input
          type="email"
          name="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={254}
          disabled={busy}
        />
      </label>
      {error && (
        <p role="alert" className="hostError">
          {error}
        </p>
      )}
      <button className="btn primary" disabled={busy}>
        <Fingerprint size={18} />
        {busy ? 'Waiting for your device…' : invite ? 'Create passkey' : 'Continue with passkey'}
      </button>
      <details>
        <summary>{owner ? 'Set up owner access' : 'Need help signing in?'}</summary>
        <p>
          {owner ? (
            <>
              On the trusted deployment Mac, open <strong>Set up owner.command</strong> in the private
              deploy folder. Use the page it opens to create your first passkey. Contact the deployment
              operator if you lose access.
            </>
          ) : (
            <>
              For first access or a lost passkey, ask your workspace administrator for a private
              invitation. Open the link on your own device.
            </>
          )}
        </p>
      </details>
    </form>
  )
}
