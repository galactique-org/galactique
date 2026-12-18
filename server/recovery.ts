import { z } from 'zod'
import { digest, secret } from './access.ts'
import { check } from './platform.ts'
import type { Query } from './tables.ts'

// The runtime may only enroll a recovery code with both the existing login
// credential and its current session. No runtime grant on the recovery table.
export const recoverySQL = `
CREATE OR REPLACE FUNCTION public.galactique_self_service(
  proof text, login_hash text, replacement text, account_name text, trace text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  member_id text;
  member_name text;
  current_revision int;
  now_ms bigint := (extract(epoch FROM clock_timestamp())*1000)::bigint;
BEGIN
  IF replacement IS NULL OR replacement !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
  IF login_hash IS NOT NULL THEN
    SELECT p.subject,p.account,p.revision INTO member_id,member_name,current_revision
    FROM public.galactique_principals p JOIN public.galactique_logins l USING(subject) JOIN public.galactique_sessions s USING(subject)
    WHERE p.active AND p.ui_managed AND p.role NOT IN ('admin','external')
      AND l.digest=login_hash AND s.digest=proof AND s.credential=l.digest AND s.expires>now_ms
    FOR UPDATE OF p,l,s;
    IF member_id IS NULL THEN RETURN false; END IF;
    INSERT INTO public.galactique_recovery(subject,digest,revision,expires) VALUES(member_id,replacement,current_revision,now_ms+7776000000)
       ON CONFLICT(subject) DO UPDATE SET digest=EXCLUDED.digest,revision=EXCLUDED.revision,expires=EXCLUDED.expires;
  ELSE
    SELECT p.subject,p.account INTO member_id,member_name
    FROM public.galactique_principals p JOIN public.galactique_recovery r USING(subject) JOIN public.galactique_logins l USING(subject)
    WHERE p.account=account_name AND p.active AND p.ui_managed AND p.role NOT IN ('admin','external')
      AND r.digest=proof AND r.revision=p.revision AND r.expires>now_ms
    FOR UPDATE OF p,r,l;
    IF member_id IS NULL THEN RETURN false; END IF;
    DELETE FROM public.galactique_recovery WHERE subject=member_id;
    UPDATE public.galactique_logins SET digest=replacement WHERE subject=member_id;
    UPDATE public.galactique_principals SET revision=revision+1 WHERE subject=member_id;
    DELETE FROM public.galactique_sessions WHERE subject=member_id;
    DELETE FROM public.galactique_impersonations WHERE subject=member_id;
  END IF;
  INSERT INTO public.galactique_audit(at_ms,request,actor,verb,route) VALUES
    (now_ms,trace,member_name,CASE WHEN login_hash IS NULL THEN 'RECOVER' ELSE 'ENROLL' END,'users/'||member_name);
  RETURN true;
END $$`
const credential = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{43}$/)
export async function recovery(q: Query, request: string, body: unknown, session?: string) {
  const next = secret()
  const input =
    session !== undefined
      ? [
          session,
          digest(z.object({ key: credential }).strict().parse(body).key),
          digest('recovery:' + next),
          null,
        ]
      : (() => {
          const { account, code } = z
            .object({ account: z.string().trim().min(1).max(180), code: credential })
            .strict()
            .parse(body)
          return [digest('recovery:' + code), null, digest(next), account]
        })()
  const [row] = await q<{ ok: boolean }>('SELECT public.galactique_self_service($1,$2,$3,$4,$5) AS ok', [
    ...input,
    request,
  ])
  check(
    row.ok,
    session !== undefined
      ? 'Check the current workspace key and account eligibility.'
      : 'The account and recovery code could not be verified.',
    403,
  )
  return session !== undefined ? { code: next } : { key: next }
}
