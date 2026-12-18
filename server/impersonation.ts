import { z } from 'zod'
import type { Query } from './tables.ts'
import type { Identity } from './directory.ts'
import { resolveIdentity } from './directory.ts'
import { check } from './platform.ts'
import { betaHints } from './beta-hints.ts'

// The tab ID is only a selector. It is useless without the exact administrator
// session that opened it. Ending that session also deletes all of its selectors.
export type Impersonation = { id: string; session: string; administrator: string }

export async function migrateImpersonation(q: Query) {
  await q('ALTER TABLE galactique_audit ADD COLUMN IF NOT EXISTS administrator text')
  await q(
    'CREATE INDEX IF NOT EXISTS galactique_impersonated_activity ON galactique_audit(id DESC) WHERE administrator IS NOT NULL',
  )
  await q(`CREATE TABLE IF NOT EXISTS galactique_impersonations(
    id uuid PRIMARY KEY, session_hash text NOT NULL REFERENCES galactique_sessions(digest) ON DELETE CASCADE,
    subject text NOT NULL REFERENCES galactique_principals(subject), administrator text NOT NULL, account text NOT NULL)`)
  await q(
    'CREATE INDEX IF NOT EXISTS galactique_impersonations_session ON galactique_impersonations(session_hash)',
  )
  // Logout, expiry cleanup, access changes and explicit return all leave a receipt.
  await q(`CREATE OR REPLACE FUNCTION public.galactique_end_impersonation() RETURNS trigger
    LANGUAGE plpgsql SET search_path=pg_catalog,public,pg_temp AS $$
    BEGIN
      INSERT INTO public.galactique_audit(at_ms,request,actor,verb,route,administrator)
        VALUES ((extract(epoch FROM clock_timestamp())*1000)::bigint,gen_random_uuid()::text,
          OLD.account,'END_IMPERSONATION','session',OLD.administrator);
      RETURN OLD;
    END $$`)
  await q(`CREATE OR REPLACE TRIGGER galactique_end_impersonation AFTER DELETE ON galactique_impersonations
    FOR EACH ROW EXECUTE FUNCTION public.galactique_end_impersonation()`)
}

export async function impersonate(
  q: Query,
  actor: Identity,
  session: string,
  action: 'list' | 'start' | 'end',
  body: unknown,
) {
  const admin = await resolveIdentity(q, actor)
  check(admin.role === 'admin' && !actor.impersonation, 'Administrator required', 403)
  const [current] = await q(
    `SELECT 1 FROM galactique_sessions s JOIN galactique_logins l USING (subject)
    WHERE s.digest=$1 AND s.subject=$2 AND s.credential=l.digest AND s.expires>$3`,
    [session, actor.subject, Date.now()],
  )
  check(current, 'Sign in to your workspace', 401)
  if (action === 'end') {
    const { id } = z.object({ id: z.uuid() }).strict().parse(body)
    await q('DELETE FROM galactique_impersonations WHERE id=$1 AND session_hash=$2', [id, session])
    return { ok: true }
  }
  if (action === 'list') {
    const people = await q<{
      name: string
    }>(`SELECT account AS name,team AS "group",role,profile->'duties' AS duties,
      profile->'external' AS external,jsonb_array_length(profile->'delegations')>0 AS delegate
      FROM galactique_principals WHERE active AND role<>'admin' ORDER BY account`)
    return people.map((p) => ({
      ...p,
      hint: Object.hasOwn(betaHints, p.name) ? betaHints[p.name] : undefined,
    }))
  }
  const { account } = z
    .object({ account: z.string().min(1).max(80) })
    .strict()
    .parse(body)
  const [target] = await q<{ subject: string }>(
    "SELECT subject FROM galactique_principals WHERE account=$1 AND active AND role<>'admin'",
    [account],
  )
  check(target, 'Choose an active non-administrator account', 403)
  // Includes the current external organization check.
  await resolveIdentity(q, { ...actor, subject: target.subject })
  const id = crypto.randomUUID()
  await q(
    'INSERT INTO galactique_impersonations(id,session_hash,subject,administrator,account) VALUES($1,$2,$3,$4,$5)',
    [id, session, target.subject, admin.name, account],
  )
  await q(
    "INSERT INTO galactique_audit(at_ms,request,actor,verb,route,administrator) VALUES($1,$2,$3,'IMPERSONATE','session',$4)",
    [Date.now(), actor.request, account, admin.name],
  )
  return { id }
}

// Check the original session again in the transaction performing the action,
// including delayed agent actions. Never fall back to the admin on a stale ID.
export async function actingUser(q: Query, session: string, id: string) {
  const [row] = await q<{ subject: string; administrator: string }>(
    `
    SELECT i.subject,i.administrator FROM galactique_impersonations i
    JOIN galactique_sessions s ON i.session_hash=s.digest
    JOIN galactique_logins l ON l.subject=s.subject AND l.digest=s.credential
    JOIN galactique_principals a ON a.subject=s.subject AND a.active AND a.role='admin' AND a.account=i.administrator
    JOIN galactique_principals p ON p.subject=i.subject AND p.account=i.account AND p.active AND p.role<>'admin'
    WHERE i.id=$1 AND i.session_hash=$2 AND s.expires>$3`,
    [id, session, Date.now()],
  )
  check(row, 'Impersonation ended. Return to admin to continue.', 403)
  return row
}
