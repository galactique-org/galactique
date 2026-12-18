import { hostedOrigin } from './owner.ts'
import { passkeySchema } from './passkeys.ts'
import { hostingSchema } from './hosting.ts'
import { z } from 'zod'
import { duties, delegateServices } from '../shared/participation.ts'
import { groups } from '../shared/model.ts'
import type { Person } from '../shared/model.ts'
import type { Query, Store } from './tables.ts'
import { check } from './platform.ts'
import { initialize } from './tables.ts'
import { migrateLinks } from './relations.ts'
import { actingUser, migrateImpersonation } from './impersonation.ts'
import type { Impersonation } from './impersonation.ts'

export type Binding = { tenant: string; issuer: string; audience: string }
export type Identity = Binding & { subject: string; request: string; impersonation?: Impersonation }
export const runtimeVersion = 'managed-5'
export const worker: Person = { name: '@worker', role: 'admin', group: 'Operations', managed: true }
const identifier = z.string().regex(/^[a-z][a-z0-9_.@-]{1,79}$/)
const product = z.string().regex(/^[a-z][a-z0-9_]{1,39}$/)
export const principal = z
  .object({
    subject: z
      .string()
      .min(1)
      .max(255)
      .regex(/^[^\x00-\x1f]+$/),
    digest: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    account: identifier,
    group: z.string().trim().min(1).max(100),
    role: z.enum(['admin', 'agent', 'employee', 'approver', 'developer', 'external']),
    models: z.array(product).max(300).optional(),
    approvals: z.array(product).max(300).optional(),
    duties: z
      .array(z.enum(Object.keys(duties) as [keyof typeof duties, ...(keyof typeof duties)[]]))
      .min(1)
      .max(30)
      .optional(),
    delegations: z
      .array(
        z
          .object({ person: identifier, services: z.array(z.enum(delegateServices)).min(1).max(4) })
          .strict(),
      )
      .max(100)
      .optional(),
    external: z
      .object({
        purchasing: z.boolean().optional(),
        kind: z.enum(['contact', 'customer_admin', 'consumer', 'supplier']),
        organization: z
          .string()
          .regex(/^[A-Z]{2,8}[0-9]+$/)
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((u) => {
    if (u.role === 'external')
      return (
        !!u.external &&
        !u.duties &&
        !u.approvals &&
        !u.models &&
        !u.delegations &&
        (!u.external.purchasing || ['contact', 'customer_admin'].includes(u.external.kind)) &&
        (u.external.kind === 'consumer' ? !u.external.organization : !!u.external.organization)
      )
    if (u.external || !groups.includes(u.group)) return false
    if (['employee', 'admin'].includes(u.role)) return !u.models && !u.duties && !u.approvals
    return !!u.models?.length || !!u.duties?.length
  }, 'Keep external identities separate. Internal staff require a known group and models or duties.')
const roster = z.array(principal).min(1).max(20000)
type Member = z.infer<typeof principal>
export async function bound(q: Query, binding: Binding) {
  const [row] = await q<{ version: string }>(
    'SELECT version FROM galactique_deployment WHERE tenant=$1 AND issuer=$2 AND audience=$3',
    [binding.tenant, binding.issuer, binding.audience],
  )
  check(row?.version === runtimeVersion, 'Deployment binding or schema mismatch', 503)
}
export async function migrateManaged(store: Store, binding: Binding) {
  await store.transaction(async (q) => {
    const [state] = await q<{ managed: boolean; other: boolean }>(
      "SELECT to_regclass('galactique_deployment') IS NOT NULL managed,to_regclass('galactique_records') IS NOT NULL AS other",
    )
    check(
      state.managed || !state.other,
      'Use an empty, dedicated database. A shared or demo database cannot be adopted.',
    )
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_deployment(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),tenant text NOT NULL,issuer text NOT NULL,audience text NOT NULL,version text NOT NULL)',
    )
    await q(
      'INSERT INTO galactique_deployment(tenant,issuer,audience,version) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
      [binding.tenant, binding.issuer, binding.audience, runtimeVersion],
    )
    await q(
      "UPDATE galactique_deployment SET version=$1 WHERE tenant=$2 AND issuer=$3 AND audience=$4 AND version IN ('managed-1','managed-2','managed-3','managed-4')",
      [runtimeVersion, binding.tenant, binding.issuer, binding.audience],
    )
    await bound(q, binding)
    await initialize({ transaction: async (fn) => fn(q), close: async () => {} }, true)
    await migrateLinks(q)
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_principals(subject text PRIMARY KEY, account text NOT NULL UNIQUE, team text NOT NULL,role text NOT NULL,models text[],active boolean NOT NULL)',
    )
    await q(
      "ALTER TABLE galactique_principals ADD COLUMN IF NOT EXISTS profile jsonb NOT NULL DEFAULT '{}'::jsonb",
    )
    await q(
      'ALTER TABLE galactique_principals ADD COLUMN IF NOT EXISTS ui_managed boolean NOT NULL DEFAULT false',
    )
    await q(
      'ALTER TABLE galactique_principals ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1',
    )
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_logins(subject text PRIMARY KEY REFERENCES galactique_principals(subject),digest text UNIQUE NOT NULL)',
    )
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_sessions(digest text PRIMARY KEY, subject text REFERENCES galactique_principals(subject), credential text NOT NULL, expires bigint NOT NULL)',
    )
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_recovery(subject text PRIMARY KEY REFERENCES galactique_principals(subject),digest text UNIQUE NOT NULL,revision integer NOT NULL,expires bigint NOT NULL)',
    )
    await q('CREATE INDEX IF NOT EXISTS galactique_session_expiry ON galactique_sessions(expires)')
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_authors(record text,account text,PRIMARY KEY(record,account))',
    )
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_audit(id bigserial PRIMARY KEY,at_ms bigint NOT NULL,request text NOT NULL,actor text NOT NULL,verb text NOT NULL,route text NOT NULL)',
    )
    await migrateImpersonation(q)
    await hostingSchema(q)
    await passkeySchema(q)
    if (binding.issuer.startsWith('https://') && hostedOrigin(binding.issuer))
      await q('DELETE FROM galactique_sessions WHERE passkey_id IS NULL')
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_trial_requests(id uuid PRIMARY KEY,email text UNIQUE NOT NULL,purpose text NOT NULL,created bigint NOT NULL)',
    )
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_trial_usage(scope text PRIMARY KEY,uses int NOT NULL)',
    )
    await q(
      "CREATE INDEX IF NOT EXISTS galactique_agent_audit ON galactique_audit(id DESC) WHERE route='agent'",
    )
    await q(
      "CREATE INDEX IF NOT EXISTS galactique_account_audit ON galactique_audit(id DESC) WHERE route LIKE 'users/%' OR route='session'",
    )
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_runstate(name text PRIMARY KEY,at_ms bigint NOT NULL)',
    )
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_requests(actor text,token text,signature text NOT NULL,result jsonb,at_ms bigint NOT NULL,PRIMARY KEY(actor,token))',
    )
    await q('CREATE INDEX IF NOT EXISTS galactique_requests_time ON galactique_requests(at_ms)')
    await q("INSERT INTO galactique_config(id,doc) VALUES('installed','true') ON CONFLICT DO NOTHING")
  })
}
export async function provision(db: Store, binding: Binding, input: unknown) {
  const users = roster.parse(input)
  check(
    users.some((x) => x.role === 'admin'),
    'The directory needs an administrator',
  )
  check(
    new Set(users.map((u) => u.account)).size === users.length &&
      new Set(users.map((u) => u.subject)).size === users.length,
    'Repeated subject or account',
  )
  await db.transaction(async (q) => {
    await bound(q, binding)
    // Identifiers on historical work must never point at a different principal.
    const old = await q<{ subject: string; account: string; active: boolean; ui_managed: boolean }>(
      'SELECT subject,account,active,ui_managed FROM galactique_principals FOR UPDATE',
    )
    const reserved = new Set(old.filter((p) => p.ui_managed).map((p) => p.account))
    check(
      users.every((u) => !reserved.has(u.account)),
      'Account already managed in Users',
    )
    check(
      !reserved.size || users.some((u) => u.role === 'admin' && u.digest),
      'Review workspace accounts before switching to an external identity provider',
    )
    const ids = new Map(old.map((x) => [x.subject, x.account])),
      names = new Map(old.map((x) => [x.account, x.subject]))
    for (const u of users)
      check(
        (ids.get(u.subject) ?? u.account) === u.account &&
          (names.get(u.account) ?? u.subject) === u.subject,
        'Subject and account bindings are permanent',
      )
    const principals = new Map(users.map((u) => [u.account, u]))
    const organizations = [
      ...new Set(users.flatMap((u) => (u.external?.organization ? [u.external.organization] : []))),
    ]
    const active = new Map(
      (
        await q<{ id: string; entity: string }>(
          "SELECT id,entity FROM galactique_records WHERE id=ANY($1::text[]) AND lifecycle='Active' AND entity IN ('account','supplier')",
          [organizations],
        )
      ).map((x) => [x.id, x.entity]),
    )
    for (const u of users) {
      if (u.external?.organization)
        check(
          active.get(u.external.organization) ===
            (u.external.kind === 'supplier' ? 'supplier' : 'account'),
          'Bind external identities to an active account or supplier',
        )
      for (const d of u.delegations || [])
        check(
          d.person !== u.account && principals.has(d.person) && !principals.get(d.person)?.external,
          'Invalid delegation recipient',
        )
    }
    const rows = users.map(({ subject, account, group, role, models, digest: _secret, ...profile }) => ({
      subject,
      account,
      group,
      role,
      models,
      profile,
    }))
    // End local sessions and remove cached conversations if a participant's access changes.
    const changed = await q<{ subject: string; account: string }>(
      `SELECT p.subject,p.account FROM galactique_principals p LEFT JOIN jsonb_to_recordset($1::jsonb) AS u(subject text,"group" text,role text,models text[],profile jsonb) USING(subject)
     WHERE p.active AND NOT p.ui_managed AND (u.subject IS NULL OR (p.team,p.role,p.models,p.profile) IS DISTINCT FROM (u."group",u.role,u.models,u.profile))`,
      [JSON.stringify(rows)],
    )
    const prior = new Map(old.map((p) => [p.subject, p]))
    const events = changed.map((p) => ({
      account: p.account,
      verb: principals.has(p.account) ? 'MOVE' : 'LEAVE',
    }))
    for (const u of users) {
      const entry = prior.get(u.subject)
      if (!entry?.active) events.push({ account: u.account, verb: entry ? 'RETURN' : 'JOIN' })
    }
    if (events.length)
      await q(
        `INSERT INTO galactique_audit(at_ms,request,actor,verb,route)
      SELECT $1,$2,current_user,verb,'users/'||account FROM jsonb_to_recordset($3::jsonb) AS e(account text,verb text)`,
        [Date.now(), crypto.randomUUID(), JSON.stringify(events)],
      )
    if (changed.length) {
      await q('DELETE FROM galactique_impersonations WHERE subject=ANY($1::text[])', [
        changed.map((x) => x.subject),
      ])
      await q('DELETE FROM galactique_sessions WHERE subject=ANY($1::text[])', [
        changed.map((x) => x.subject),
      ])
      await q('DELETE FROM galactique_threads WHERE owner=ANY($1::text[])', [
        changed.map((x) => x.account),
      ])
      await q(
        "DELETE FROM galactique_config WHERE id LIKE 'chat-presence:%' AND doc->>'name'=ANY($1::text[])",
        [changed.map((x) => x.account)],
      )
    }
    await q('UPDATE galactique_principals SET active=false WHERE active AND NOT ui_managed')
    await q(
      `INSERT INTO galactique_principals(subject,account,team,role,models,profile,active)
 SELECT subject,account,"group",role,models,profile,true FROM jsonb_to_recordset($1::jsonb) AS u(subject text,account text,"group" text,role text,models text[],profile jsonb)
 ON CONFLICT(subject) DO UPDATE SET team=EXCLUDED.team,role=EXCLUDED.role,models=EXCLUDED.models,profile=EXCLUDED.profile,active=true`,
      [JSON.stringify(rows)],
    )
    await q(
      'DELETE FROM galactique_logins WHERE subject IN (SELECT subject FROM galactique_principals WHERE NOT ui_managed)',
    )
    await q(
      'INSERT INTO galactique_logins(subject,digest) SELECT u.subject,u.digest FROM jsonb_to_recordset($1::jsonb) AS u(subject text,digest text) WHERE u.digest IS NOT NULL',
      [JSON.stringify(users)],
    )
    for (const table of ['galactique_passkeys', 'galactique_passkey_invites'])
      await q(
        `DELETE FROM ${table} k WHERE NOT EXISTS(SELECT 1 FROM galactique_logins l WHERE k.subject=l.subject AND l.digest=k.binding)`,
      )
    await q(
      'DELETE FROM galactique_sessions s WHERE NOT EXISTS(SELECT 1 FROM galactique_logins l WHERE s.subject=l.subject AND l.digest=s.credential)',
    )
    await q(
      'INSERT INTO galactique_audit(at_ms,request,actor,verb,route) VALUES($1,$2,current_user,$3,$4)',
      [Date.now(), crypto.randomUUID(), 'SYNC', 'directory'],
    )
  })
}
export async function resolveIdentity(q: Query, identity: Identity): Promise<Person> {
  await bound(q, identity)
  if (identity.impersonation) {
    const { session, id, administrator } = identity.impersonation
    const current = await actingUser(q, session, id)
    check(
      current.subject === identity.subject && current.administrator === administrator,
      'Impersonation changed',
      403,
    )
  }
  const [p] = await q<Member & { profile: import('../shared/participation.ts').Profile }>(
    'SELECT account,team AS "group",role,models,profile FROM galactique_principals WHERE active AND subject=$1',
    [identity.subject],
  )
  check(p, 'No active membership', 403)
  if (p.profile.external?.organization)
    check(
      (
        await q("SELECT 1 FROM galactique_records WHERE id=$1 AND entity=$2 AND lifecycle='Active'", [
          p.profile.external.organization,
          p.profile.external.kind === 'supplier' ? 'supplier' : 'account',
        ])
      ).length,
      'Organization unavailable',
      403,
    )
  return {
    ...p.profile,
    name: p.account,
    group: p.group,
    role: p.role,
    models: p.models || undefined,
    managed: true,
  }
}
