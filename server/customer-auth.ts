import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import { hostedOrigin, workerMatches, hostedOwnerSite, type OwnerConfig } from './owner.ts'
import type { Store } from './tables.ts'
import { digest, secret, workspaceName } from './access.ts'
import { bound } from './directory.ts'
import type { Binding, Identity } from './directory.ts'
import { check, Fault } from './platform.ts'

const https = z.url({ protocol: /^https$/ }).refine((s) => {
  const u = new URL(s)
  return !u.username && !u.password && !u.hash
})
export const deployment = z
  .object({
    tenant: workspaceName,
    passkeys: z.boolean().optional(),
    origin: https.refine((s) => new URL(s).origin === s, 'Use the canonical HTTPS origin'),
    issuer: https,
    audience: z.string().min(1).max(200),
    introspection: z
      .object({ endpoint: https, client: z.string().min(1), clients: z.array(z.string().min(1)).min(1) })
      .strict()
      .optional(),
  })
  .strict()
export type Deployment = z.infer<typeof deployment>
const claims = z.object({
  active: z.literal(true),
  token_type: z.string().regex(/^Bearer$/i),
  iss: z.string(),
  aud: z.union([z.string(), z.array(z.string())]),
  exp: z.number().int(),
  nbf: z.number().int().optional(),
  sub: z.string().min(1).max(255),
  client_id: z.string(),
  scope: z.string(),
})
export function introspector(config: Deployment, credential: string, request: typeof fetch = fetch) {
  const settings = config.introspection
  check(settings && credential, 'Incomplete provider settings')
  const basic = Buffer.from(
    encodeURIComponent(settings.client) + ':' + encodeURIComponent(credential),
  ).toString('base64')
  return async (token: string) => {
    const result = await request(settings.endpoint, {
      method: 'POST',
      headers: { authorization: 'Basic ' + basic, accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      body: new URLSearchParams({ token, token_type_hint: 'access_token' }),
    }).catch(() => {
      throw new Fault('Identity provider unavailable', 503)
    })
    check(result.ok, 'Identity provider unavailable', 503)
    const parsed = claims.safeParse(await result.json().catch(() => null))
    check(parsed.success, 'Invalid access token', 401)
    const c = parsed.data,
      now = Math.floor(Date.now() / 1000)
    check(
      c.iss === config.issuer &&
        [c.aud].flat().includes(config.audience) &&
        c.exp > now &&
        (!c.nbf || c.nbf <= now) &&
        settings.clients.includes(c.client_id) &&
        c.scope.split(' ').includes('galactique'),
      'Invalid access token',
      401,
    )
    return c.sub
  }
}
export class Sessions {
  db: Store
  config: Binding
  external?: ReturnType<typeof introspector>
  passkeys: boolean
  operator: boolean
  owner?: OwnerConfig
  constructor(
    db: Store,
    config: Deployment,
    external?: ReturnType<typeof introspector>,
    operator = false,
    owner?: OwnerConfig,
  ) {
    if (hostedOwnerSite(config) && !external) {
      check(owner, 'Hosting owner authentication is missing', 503)
      this.owner = owner
    }
    this.passkeys = !external && (hostedOrigin(config.origin) || config.passkeys === true)
    this.operator = operator
    this.db = db
    this.config = { tenant: config.tenant, issuer: config.issuer, audience: config.audience }
    this.external = external
  }
  cookie(req: IncomingMessage) {
    const session = req.headers.cookie?.match(/(?:^|;\s*)__Host-st=([\w-]+)/)?.[1] || ''
    return digest(this.operator ? 'operator:' + session : session)
  }
  async session(req: IncomingMessage, res: ServerResponse, body: unknown, end: boolean) {
    check(!this.external, 'Use your sign-in provider', 403)
    check(end || !this.passkeys, 'Use email and a passkey', 403)
    const token = secret()
    const lifetime = 28800
    await this.db.transaction(async (q) => {
      await bound(q, this.config)
      const now = Date.now()
      const [previous] = await q<{ account: string }>(
        `
        DELETE FROM galactique_sessions s USING galactique_principals p
        WHERE s.digest=$1 AND s.subject=p.subject AND s.expires>$2 RETURNING p.account`,
        [this.cookie(req), now],
      )
      await q('DELETE FROM galactique_sessions WHERE expires<=$1', [now])
      if (previous && end)
        await q(
          "INSERT INTO galactique_audit(at_ms,request,actor,verb,route) VALUES ($1,$2,$3,'LOGOUT','session')",
          [now, crypto.randomUUID(), previous.account],
        )
      if (end) return
      const { key } = z
        .object({ key: z.string().trim().min(1).max(256) })
        .strict()
        .parse(body)
      const credential = digest(key)
      const [login] = await q<{ subject: string; account: string }>(
        'SELECT subject,account FROM galactique_logins JOIN galactique_principals USING(subject) WHERE active AND digest=$1' +
          (this.operator ? " AND account='admin' AND role='admin' AND NOT ui_managed" : ''),
        [credential],
      )
      check(login, 'Invalid workspace key', 401)
      await q('INSERT INTO galactique_sessions(digest,subject,credential,expires) VALUES($1,$2,$3,$4)', [
        digest(token),
        login.subject,
        credential,
        now + lifetime * 1000,
      ])
      await q(
        "INSERT INTO galactique_audit(at_ms,request,actor,verb,route) VALUES ($1,$2,$3,'LOGIN','session')",
        [Date.now(), crypto.randomUUID(), login.account],
      )
    })
    res.setHeader(
      'Set-Cookie',
      '__Host-st=' +
        (end ? '' : token) +
        '; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=' +
        (end ? 0 : lifetime),
    )
    return { ok: true }
  }
  async identify(req: IncomingMessage, request: string): Promise<Identity> {
    const auth = req.headers.authorization
    const token = auth?.match(/^Bearer ([^\s]{1,8192})$/i)?.[1]
    if (auth || this.external) check(token, 'Access token required', 401)
    if (this.external && token) return { ...this.config, subject: await this.external(token), request }
    const [row] = await this.db.transaction((q) => {
      if (this.operator && token) {
        check(this.owner && workerMatches(this.owner, token), 'Worker authentication required', 403)
        return q<{ subject: string }>(
          "SELECT subject FROM galactique_principals WHERE account='admin' AND active AND role='admin' AND NOT ui_managed",
        )
      }
      check(!token || !this.passkeys, 'Use email and a passkey', 403)
      if (token)
        return q<{ subject: string }>('SELECT subject FROM galactique_logins WHERE digest=$1', [
          digest(token),
        ])
      return q<{ subject: string }>(
        `SELECT s.subject FROM galactique_sessions s JOIN galactique_logins l ON s.subject=l.subject AND l.digest=s.credential JOIN galactique_principals p ON s.subject=p.subject
      WHERE s.digest=$1 AND expires>$2 AND p.active
        AND (NOT $3::boolean OR EXISTS(SELECT 1 FROM galactique_passkeys k WHERE k.subject=s.subject AND k.id=s.passkey_id AND k.binding=l.digest
          AND (NOT $5::boolean OR k.internal_tester OR (p.account='admin' AND p.role='admin' AND NOT p.ui_managed))))
        AND (NOT $4::boolean OR (p.account='admin' AND p.role='admin' AND NOT p.ui_managed))`,
        [this.cookie(req), Date.now(), this.passkeys, this.operator, !!this.owner],
      )
    })
    check(row, 'Sign in to your workspace', 401)
    return { ...this.config, subject: row.subject, request }
  }
}
