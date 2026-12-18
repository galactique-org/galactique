import { betaDomain } from '../shared/brand.ts'
import { z } from 'zod'
import { invite } from './passkeys.ts'
import { digest, secret } from './access.ts'
import { principal, resolveIdentity } from './directory.ts'
import type { Identity } from './directory.ts'
import type { Query } from './tables.ts'
import { check, Platform } from './platform.ts'
import type { Duty } from '../shared/participation.ts'

export type Account = {
  account: string
  email?: string
  group: string
  role: string
  active: boolean
  editable: boolean
  revision: number
  models: string[]
  duties: Duty[]
  assignments: Record<string, number>
}

// Runtime has no direct writes to the identity tables. This operation requires a current
// administrator session and only acts on separate, browser-managed identities.
export const manageUserSQL = `
CREATE OR REPLACE FUNCTION public.galactique_manage_user(
  session_hash text, actor_id text, action_name text, target_name text,
  expected int, profile_data jsonb, key_hash text, request_id text
) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  actor_name text;
  target_id text;
  next_revision int;
  desired_models text[];
  desired_profile jsonb;
BEGIN
  SELECT p.account INTO actor_name
    FROM public.galactique_principals p JOIN public.galactique_sessions s USING(subject)
    JOIN public.galactique_logins l USING(subject)
    WHERE p.subject=actor_id AND p.active AND p.role='admin' AND s.digest=session_hash
      AND s.credential=l.digest AND s.expires>extract(epoch FROM clock_timestamp())*1000
    FOR SHARE OF p,s,l;
  IF actor_name IS NULL OR target_name=actor_name THEN RETURN -1; END IF;
  IF action_name IN ('create','update') THEN
    IF coalesce(profile_data->>'role','') NOT IN ('employee','agent','developer','approver','admin')
       OR coalesce(profile_data->>'group','')='' THEN RETURN -1; END IF;
    SELECT array_agg(value) INTO desired_models FROM jsonb_array_elements_text(profile_data->'models');
    desired_profile := jsonb_strip_nulls(jsonb_build_object('duties',profile_data->'duties'));
  END IF;
  IF action_name IN ('create','reset','reactivate') AND
    (key_hash IS NULL OR key_hash !~ '^[a-f0-9]{64}$') THEN RETURN -1; END IF;
  IF action_name='create' AND expected=0 THEN
    INSERT INTO public.galactique_principals(subject,account,team,role,models,profile,active,ui_managed)
      VALUES(gen_random_uuid()::text,target_name,profile_data->>'group',profile_data->>'role',
        desired_models,desired_profile,true,true)
      ON CONFLICT DO NOTHING RETURNING subject,revision INTO target_id,next_revision;
  ELSIF action_name IN ('update','reset','suspend','reactivate') THEN
    UPDATE public.galactique_principals
      SET active=action_name<>'suspend',revision=revision+1,
        role=CASE WHEN action_name='update' THEN profile_data->>'role' ELSE role END,
        team=CASE WHEN action_name='update' THEN profile_data->>'group' ELSE team END,
        models=CASE WHEN action_name='update' THEN desired_models ELSE models END,
        profile=CASE WHEN action_name='update' THEN desired_profile ELSE profile END
      WHERE account=target_name AND ui_managed AND revision=expected
        AND active=(action_name<>'reactivate')
      RETURNING subject,revision INTO target_id,next_revision;
  END IF;
  IF target_id IS NULL THEN RETURN 0; END IF;
  DELETE FROM public.galactique_sessions WHERE subject=target_id;
  DELETE FROM public.galactique_impersonations WHERE subject=target_id;
  DELETE FROM public.galactique_recovery WHERE subject=target_id;
  IF action_name IN ('update','suspend') THEN
    DELETE FROM public.galactique_threads WHERE owner=target_name;
    DELETE FROM public.galactique_config WHERE id LIKE 'chat-presence:%' AND doc->>'name'=target_name;
  END IF;
  IF action_name IN ('suspend','reset','reactivate') THEN
    DELETE FROM public.galactique_passkeys WHERE subject=target_id;
    DELETE FROM public.galactique_passkey_invites WHERE subject=target_id;
  END IF;
  IF action_name='suspend' THEN
    DELETE FROM public.galactique_logins WHERE subject=target_id;
  ELSIF action_name IN ('create','reset','reactivate') THEN
    INSERT INTO public.galactique_logins(subject,digest) VALUES(target_id,key_hash)
      ON CONFLICT(subject) DO UPDATE SET digest=EXCLUDED.digest;
  END IF;
  INSERT INTO public.galactique_audit(at_ms,request,actor,verb,route)
    VALUES((extract(epoch FROM clock_timestamp())*1000)::bigint, request_id, actor_name,
      upper(action_name), 'users/' || target_name);
  RETURN next_revision;
END $$`

const change = z
  .object({
    email: z.email().max(254).optional(),
    account: z.string().regex(/^[a-z][a-z0-9_.@-]{1,79}$/),
    action: z.enum(['create', 'update', 'suspend', 'reactivate', 'reset']),
    revision: z.number().int().min(0).max(2147483646),
    profile: z
      .object({
        role: z.enum(['employee', 'agent', 'developer', 'approver', 'admin']),
        group: z.string(),
        models: z.array(z.string()).min(1).max(300).optional(),
        duties: z.array(z.string()).min(1).max(30).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()

export async function users(
  q: Query,
  actor: Identity,
  session: string,
  body?: unknown,
  passkeyOrigin?: string,
) {
  const me = await resolveIdentity(q, actor)
  check(me.role === 'admin', 'Administrator required', 403)
  check(!actor.impersonation, 'End impersonation to manage accounts', 403)
  const internal = passkeyOrigin === 'https://' + betaDomain
  const canManage =
    !internal ||
    (me.name === 'admin' &&
      !!(
        await q(
          "SELECT 1 FROM galactique_principals WHERE subject=$1 AND account='admin' AND NOT ui_managed AND active AND role='admin'",
          [actor.subject],
        )
      ).length)
  if (body === undefined) {
    return q<Account>(
      `SELECT account,team AS "group",role,active,revision,
      ${passkeyOrigin && canManage ? 'CASE WHEN ui_managed THEN coalesce((SELECT email FROM galactique_passkeys k WHERE k.subject=galactique_principals.subject),(SELECT email FROM galactique_passkey_invites i WHERE i.subject=galactique_principals.subject)) END AS email,' : ''}
      ui_managed AND subject<>$1 AND $2::boolean AS editable,coalesce(models,'{}') AS models,
      coalesce(profile->'duties','[]'::jsonb) AS duties,
      coalesce(work.assignments,'{}'::jsonb) AS assignments
      FROM galactique_principals LEFT JOIN (
        SELECT assignee,jsonb_object_agg(entity,total) AS assignments FROM (
          SELECT assignee,entity,count(*)::int AS total FROM galactique_records
          WHERE ended=0 AND assignee<>'' GROUP BY assignee,entity
        ) counts GROUP BY assignee
      ) work ON work.assignee=account ORDER BY active DESC,account`,
      [actor.subject, canManage],
    )
  }
  check(canManage, 'Only the hosting owner can manage internal testers', 403)
  const { action, account, profile, revision, email } = change.parse(body)
  check(account !== me.name, 'You cannot change your own access', 403)
  check((action === 'create') === (revision === 0), 'Invalid revision')
  check(!!profile === (action === 'create' || action === 'update'), 'Invalid account settings')
  if (profile) {
    const valid = principal.safeParse({ subject: 'new', account, ...profile })
    check(valid.success, 'Choose a valid group and give staff a responsibility or a record type')
    if (profile.models) {
      const platform = await new Platform(q, me).load()
      for (const model of profile.models) platform.schema(model)
    }
  }
  if (action !== 'create') {
    const [row] = await q<{ ui_managed: boolean }>(
      'SELECT ui_managed FROM galactique_principals WHERE account=$1',
      [account],
    )
    check(row?.ui_managed, 'This account is managed on the server', 403)
  }
  const key = ['create', 'reset', 'reactivate'].includes(action) ? secret() : undefined
  const [result] = await q<{ revision: number }>(
    'SELECT public.galactique_manage_user($1,$2,$3,$4,$5,$6,$7,$8) AS revision',
    [
      session,
      actor.subject,
      action,
      account,
      revision,
      JSON.stringify(profile || {}),
      key ? digest(key) : null,
      actor.request,
    ],
  )
  check(result.revision !== -1, 'Sign in again as an administrator', 403)
  check(
    result.revision > 0,
    action === 'create'
      ? 'That account name is already in use'
      : 'This account changed. Refresh and try again.',
    409,
  )
  if (passkeyOrigin && key)
    return {
      account,
      revision: result.revision,
      invitation: await invite(q, passkeyOrigin, account, email),
      email,
      key: undefined,
    }
  return { account, revision: result.revision, key }
}

export async function accountActivity(q: Query, actor: Identity, params: URLSearchParams) {
  const me = await resolveIdentity(q, actor)
  check(me.role === 'admin', 'Administrator required', 403)
  const term = z
    .string()
    .trim()
    .max(80)
    .parse(params.get('q') || '')
  const verb = z
    .enum([
      '',
      'LOGIN',
      'LOGOUT',
      'END_OTHERS',
      'REGISTER_PASSKEY',
      'IMPERSONATE',
      'END_IMPERSONATION',
      'ACTING',
      'CREATE',
      'UPDATE',
      'SUSPEND',
      'REACTIVATE',
      'RESET',
      'ENROLL',
      'RECOVER',
      'JOIN',
      'MOVE',
      'LEAVE',
      'RETURN',
    ])
    .parse(params.get('verb') || '')
  const before = z
    .string()
    .regex(/^[1-9][0-9]{0,17}$/)
    .nullable()
    .parse(params.get('before'))
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .parse(params.get('limit') || 100)
  return q(
    `SELECT id::text AS id,at_ms::float8 AS at,actor,verb,route,administrator FROM galactique_audit a
                 WHERE (route LIKE 'users/%' OR route='session' OR administrator IS NOT NULL)
                 AND ($1='' OR strpos(lower(actor),lower($1))>0 OR
                      strpos(lower(administrator),lower($1))>0 OR
                      (route LIKE 'users/%' AND strpos(lower(substr(route,7)),lower($1))>0))
                 AND (($2='' AND verb<>'GET') OR verb=$2 OR ($2='ACTING' AND administrator IS NOT NULL))
                 AND ($3::bigint IS NULL OR a.id<$3)
                 ORDER BY a.id DESC LIMIT $4`,
    [term, verb, before, limit],
  )
}
