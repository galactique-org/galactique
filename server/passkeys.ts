import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server'
import { z } from 'zod'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { betaDomain, productDomain, productName } from '../shared/brand.ts'
import type { Sessions } from './customer-auth.ts'
import { bound } from './directory.ts'
import type { Query } from './tables.ts'
import { digest, secret } from './access.ts'
import { check, Fault } from './platform.ts'

export async function passkeySchema(q: Query) {
  await q('ALTER TABLE galactique_sessions ADD COLUMN IF NOT EXISTS passkey_id text')
  await q(`CREATE TABLE IF NOT EXISTS galactique_passkeys(
  subject text PRIMARY KEY REFERENCES galactique_principals(subject), email text UNIQUE NOT NULL, binding text NOT NULL,
  id text UNIQUE NOT NULL, handle text UNIQUE NOT NULL, public_key text NOT NULL, counter bigint NOT NULL)`)
  await q(`CREATE TABLE IF NOT EXISTS galactique_passkey_invites(
  subject text PRIMARY KEY REFERENCES galactique_principals(subject), email text UNIQUE NOT NULL, binding text NOT NULL,
  ticket text UNIQUE NOT NULL, origin text NOT NULL, expires bigint NOT NULL)`)
  // Prior beta accounts and unclaimed invitations have no internal grant.
  await q(
    'ALTER TABLE galactique_passkeys ADD COLUMN IF NOT EXISTS internal_tester boolean NOT NULL DEFAULT false',
  )
  await q(
    'ALTER TABLE galactique_passkey_invites ADD COLUMN IF NOT EXISTS internal_tester boolean NOT NULL DEFAULT false',
  )
  await q(`CREATE TABLE IF NOT EXISTS galactique_passkey_challenges(
  id text PRIMARY KEY, email text NOT NULL, origin text NOT NULL, expires bigint NOT NULL, ticket text, handle text)`)
  await q(
    'CREATE INDEX IF NOT EXISTS galactique_challenge_expiry ON galactique_passkey_challenges(expires)',
  )
}

const emailField = z.email().max(254).toLowerCase()
const ticketField = z.string().regex(/^[\w-]{43}$/)
const invalid = 'Passkey verification failed. Check your email and try again.'
const expired = 'Check the invitation and email or ask your administrator for a new link.'

// Called inside the same transaction as galactique_manage_user. The administrator has
// already confirmed the recipient. The raw invitation is returned only once.
export async function invite(q: Query, origin: string, account: string, address?: string) {
  const internal = origin === 'https://' + betaDomain
  const email = emailField.parse(address)
  const token = secret()
  await q('DELETE FROM galactique_passkey_invites WHERE expires<=$1', [Date.now()])
  check(
    !(
      await q(
        'SELECT 1 FROM galactique_passkeys WHERE email=$1 UNION ALL SELECT 1 FROM galactique_passkey_invites WHERE email=$1',
        [email],
      )
    ).length,
    'Email already assigned to an account',
    409,
  )
  const [created] = await q(
    `INSERT INTO galactique_passkey_invites(subject,email,binding,ticket,origin,expires,internal_tester)
    SELECT subject,$1,digest,$2,$3,$4,$6 FROM galactique_principals JOIN galactique_logins USING(subject)
    WHERE account=$5 AND ui_managed AND active RETURNING subject`,
    [email, digest(token), origin, Date.now() + 86400000, account, internal],
  )
  check(created, 'Cannot invite this account', 403)
  return origin + (internal ? '/internal' : '/') + '#enroll=' + token
}

type Challenge = { email: string; ticket: string | null; handle: string | null }
type User = {
  subject: string
  account: string
  binding: string
  owner: boolean
  internal_tester: boolean
}
type Key = User & { id: string; handle: string; public_key: string; counter: string }
const owner = "(p.account='admin' AND p.role='admin' AND NOT p.ui_managed)"
const invitation = `SELECT p.subject,p.account,i.binding,i.internal_tester,${owner} AS owner
 FROM galactique_passkey_invites i JOIN galactique_principals p USING(subject) JOIN galactique_logins l USING(subject)
 WHERE p.active AND i.binding=l.digest AND i.ticket=$1 AND i.email=$2 AND i.origin=$3 AND i.expires>$4
 AND NOT EXISTS(SELECT 1 FROM galactique_passkeys k WHERE k.subject=p.subject OR k.email=i.email)`

export async function passkey(
  s: Sessions,
  req: IncomingMessage,
  res: ServerResponse,
  origin: string,
  action: string,
  data: unknown,
) {
  // Only the centrally operated beta and console share a passkey. Each company
  // has a separate RP. Every challenge is still bound to exactly one origin.
  const mayEnroll = (person: User) =>
    !s.owner || (s.operator ? person.owner : !person.owner && person.internal_tester)
  const rpID = s.owner ? productDomain : new URL(origin).hostname
  if (action === 'options') {
    const { email, invite } = z
      .object({ email: emailField, invite: ticketField.optional() })
      .strict()
      .parse(data)
    const ticket = invite ? digest(invite) : null,
      handle = ticket ? secret() : null
    return s.db.transaction(async (q) => {
      await bound(q, s.config)
      const now = Date.now()
      await q('DELETE FROM galactique_passkey_challenges WHERE expires<=$1', [now])
      if (ticket) {
        const [user] = await q<User>(invitation, [ticket, email, origin, now])
        check(user && mayEnroll(user), expired, 403)
      }
      // Discoverable keys keep the unauthenticated response identical for
      // registered and unregistered addresses.
      const options = handle
        ? await generateRegistrationOptions({
            rpID,
            rpName: productName,
            userName: email,
            userID: Buffer.from(handle, 'base64url'),
            attestationType: 'none',
            authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
          })
        : await generateAuthenticationOptions({ rpID, userVerification: 'required' })
      await q(
        'INSERT INTO galactique_passkey_challenges(id,email,origin,expires,ticket,handle) VALUES($1,$2,$3,$4,$5,$6)',
        [options.challenge, email, origin, now + 300000, ticket, handle],
      )
      return options
    })
  }
  check(action === 'finish', 'Unknown passkey action', 404)
  const { challenge, response, invite } = z
    .object({
      challenge: z.string().min(16).max(256),
      response: z.object({ id: z.string().min(1).max(2048) }).passthrough(),
      invite: ticketField.optional(),
    })
    .strict()
    .parse(data)
  // Consume first, even if verification fails or the account has been reset.
  const [state] = await s.db.transaction(async (q) => {
    await bound(q, s.config)
    return q<Challenge>(
      'DELETE FROM galactique_passkey_challenges WHERE id=$1 AND origin=$2 AND expires>$3 RETURNING email,ticket,handle',
      [challenge, origin, Date.now()],
    )
  })
  check(state && state.ticket === (invite ? digest(invite) : null), invalid, 401)
  const verify = {
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  }
  const token = secret()
  const lifetime = await s.db.transaction(async (q) => {
    await bound(q, s.config)
    const now = Date.now()
    let user: User
    if (state.ticket && state.handle) {
      const [recipient] = await q<User>(invitation, [state.ticket, state.email, origin, now])
      check(recipient && mayEnroll(recipient), expired, 403)
      const result = await verifyRegistrationResponse({
        ...verify,
        response: response as unknown as RegistrationResponseJSON,
      }).catch(() => {
        throw new Fault(invalid, 401)
      })
      check(result.verified && result.registrationInfo?.userVerified, invalid, 401)
      const { credential } = result.registrationInfo
      check(credential.id === response.id, invalid, 401)
      const [added] = await q(
        `INSERT INTO galactique_passkeys(subject,email,binding,id,handle,public_key,counter,internal_tester)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING subject`,
        [
          recipient.subject,
          state.email,
          recipient.binding,
          credential.id,
          state.handle,
          Buffer.from(credential.publicKey).toString('base64url'),
          credential.counter,
          recipient.internal_tester,
        ],
      )
      check(added, expired, 409)
      const [used] = await q(
        'DELETE FROM galactique_passkey_invites WHERE ticket=$1 AND expires>$2 RETURNING subject',
        [state.ticket, Date.now()],
      )
      check(used, expired, 403)
      user = recipient
    } else {
      const [key] = await q<Key>(
        `SELECT p.subject,p.account,k.binding,k.id,k.handle,k.public_key,k.counter,k.internal_tester,${owner} AS owner
        FROM galactique_passkeys k JOIN galactique_principals p USING(subject) JOIN galactique_logins l USING(subject)
        WHERE k.id=$1 AND k.email=$2 AND l.digest=k.binding AND p.active FOR UPDATE OF k`,
        [response.id, state.email],
      )
      const assertion = response as unknown as AuthenticationResponseJSON
      check(
        key &&
          (!s.owner || key.owner || (!s.operator && key.internal_tester)) &&
          assertion.response?.userHandle === key.handle,
        invalid,
        401,
      )
      const result = await verifyAuthenticationResponse({
        ...verify,
        response: assertion,
        credential: {
          id: key.id,
          publicKey: Buffer.from(key.public_key, 'base64url'),
          counter: Number(key.counter),
        },
      }).catch(() => {
        throw new Fault(invalid, 401)
      })
      check(result.verified && result.authenticationInfo.userVerified, invalid, 401)
      await q('UPDATE galactique_passkeys SET counter=$1 WHERE id=$2', [
        result.authenticationInfo.newCounter,
        key.id,
      ])
      user = key
    }
    const ttl = user.owner ? 1800 : 28800
    await q('DELETE FROM galactique_sessions WHERE digest=$1 OR expires<=$2', [s.cookie(req), now])
    await q(
      'INSERT INTO galactique_sessions(digest,subject,credential,expires,passkey_id) VALUES($1,$2,$3,$4,$5)',
      [
        digest(s.operator ? 'operator:' + token : token),
        user.subject,
        user.binding,
        now + ttl * 1000,
        response.id,
      ],
    )
    await q(
      `INSERT INTO galactique_audit(at_ms,request,actor,verb,route) VALUES ($1,$2,$3,$4,'session')`,
      [now, crypto.randomUUID(), user.account, state.ticket ? 'REGISTER_PASSKEY' : 'LOGIN'],
    )
    return ttl
  })
  res.setHeader(
    'Set-Cookie',
    '__Host-st=' + token + '; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=' + lifetime,
  )
  return { ok: true }
}
