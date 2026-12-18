import { z } from 'zod'
import { resolveIdentity, type Identity } from './directory.ts'
import type { Query } from './tables.ts'
import { check } from './platform.ts'
import { users } from './users.ts'

const windowMs = 30 * 86400000
const request = z
  .object({
    email: z.email().max(254).toLowerCase(),
    purpose: z.string().trim().min(8).max(400),
  })
  .strict()
const review = z.object({ id: z.uuid(), approve: z.boolean() }).strict()

// The same generic receipt covers duplicate and new requests. No lookup by
// email, no automatic mail, no workspace access and no provider calls here.
export async function requestTrial(q: Query, input: unknown) {
  const { email, purpose } = request.parse(input)
  await q('DELETE FROM galactique_trial_requests WHERE created < $1', [Date.now() - windowMs])
  const [row] = await q<{ n: number }>('SELECT count(*)::int n FROM galactique_trial_requests')
  check(row.n < 250, 'The request queue is full. Please try again later.', 429)
  await q('INSERT INTO galactique_trial_requests VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING', [
    crypto.randomUUID(),
    email,
    purpose,
    Date.now(),
  ])
  return { ok: true }
}

export async function reviewTrials(q: Query, actor: Identity, session: string, input?: unknown) {
  const me = await resolveIdentity(q, actor)
  check(me.role === 'admin' && !actor.impersonation, 'Administrator required', 403)
  await q('DELETE FROM galactique_trial_requests WHERE created < $1', [Date.now() - windowMs])
  if (input === undefined)
    return q(
      'SELECT id,email,purpose,created::float8 AS created FROM galactique_trial_requests ORDER BY created',
    )
  const { id, approve } = review.parse(input)
  const removed = await q('DELETE FROM galactique_trial_requests WHERE id=$1 RETURNING id', [id])
  check(removed.length, 'This request is no longer pending', 409)
  if (!approve) return { ok: true }
  // Grant only an employee identity. The reviewer verifies the requester and
  // delivers the one-time key separately. No contact info enters the directory.
  return users(q, actor, session, {
    action: 'create',
    account: 'trial-' + crypto.randomUUID().slice(0, 12),
    revision: 0,
    profile: { role: 'employee', group: 'Operations' },
  })
}
