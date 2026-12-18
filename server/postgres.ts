import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto'
import type { Store } from './tables.ts'
import { check } from './platform.ts'
import { recoverySQL } from './recovery.ts'
import { manageUserSQL } from './users.ts'

// Only generated ASCII passwords are accepted. Keep plaintext out of SQL statements.
export function verifier(password: string) {
  check(/^[a-f0-9]{64}$/.test(password), 'Expected a generated runtime password')
  const salt = randomBytes(18)
  const salted = pbkdf2Sync(password, salt, 16384, 32, 'sha256')
  const hmac = (label: string) => createHmac('sha256', salted).update(label).digest()
  const stored = createHash('sha256').update(hmac('Client Key')).digest('base64')
  return (
    'SCRAM-SHA-256$16384:' +
    salt.toString('base64') +
    '$' +
    stored +
    ':' +
    hmac('Server Key').toString('base64')
  )
}

export async function grants(db: Store, password: string) {
  const auth = verifier(password)
  await db.transaction(async (q) => {
    if (!(await q("SELECT 1 FROM pg_roles WHERE rolname='st_runtime'")).length)
      await q('CREATE ROLE st_runtime')
    await q(
      "ALTER ROLE st_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT PASSWORD '" +
        auth +
        "'",
    )
    await q('REVOKE CREATE ON SCHEMA public FROM PUBLIC, st_runtime')
    await q('GRANT USAGE ON SCHEMA public TO st_runtime')
    await q('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM st_runtime')
    await q('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM st_runtime')
    await q('GRANT SELECT ON st_principals,st_deployment,st_logins TO st_runtime')
    await q(manageUserSQL)
    await q(recoverySQL)
    await q('REVOKE ALL ON FUNCTION public.st_self_service(text,text,text,text,text) FROM PUBLIC')
    await q('GRANT EXECUTE ON FUNCTION public.st_self_service(text,text,text,text,text) TO st_runtime')
    await q(
      'REVOKE ALL ON FUNCTION public.st_manage_user(text,text,text,text,int,jsonb,text,text) FROM PUBLIC',
    )
    await q(
      'GRANT EXECUTE ON FUNCTION public.st_manage_user(text,text,text,text,int,jsonb,text,text) TO st_runtime',
    )
    await q('GRANT INSERT,SELECT(id,at_ms,actor,verb,route,administrator) ON st_audit TO st_runtime')
    await q('GRANT DELETE,SELECT ON st_trial_requests TO st_runtime')
    await q('GRANT SELECT,INSERT,UPDATE,DELETE ON st_hosting TO st_runtime')
    await q('GRANT SELECT,INSERT,UPDATE ON st_host_costs TO st_runtime')
    await q('GRANT SELECT,INSERT,DELETE ON st_passkey_invites,st_passkey_challenges TO st_runtime')
    await q('GRANT SELECT,INSERT,UPDATE(counter) ON st_passkeys TO st_runtime')
    await q('GRANT SELECT,INSERT,UPDATE ON st_trial_usage,st_model_usage TO st_runtime')
    await q('GRANT SELECT,INSERT,DELETE ON st_impersonations TO st_runtime')
    await q(
      'GRANT SELECT,INSERT ON st_authors,st_versions,st_events,st_movements,st_publishers,st_packages,st_stream,st_assignments,st_samples,st_feeds,st_files,st_ratings,st_reading TO st_runtime',
    )
    await q(
      'GRANT SELECT,INSERT,UPDATE ON st_runs,st_runs_token,st_records,st_config,st_feedback,st_sources,st_runstate,st_reviews,st_commands,st_jobs,st_deliveries TO st_runtime',
    )
    await q(
      'GRANT SELECT,INSERT ON st_service_policies,st_stage_pages,st_source_keys,st_source_versions,st_switches TO st_runtime',
    )
    await q('GRANT SELECT,INSERT,UPDATE ON st_stage,st_shadows TO st_runtime')
    await q(
      'GRANT SELECT,INSERT ON st_contacts,st_affiliations,st_conversions,st_forecasts TO st_runtime',
    )
    await q(
      'GRANT SELECT,INSERT ON st_positions,st_postings,st_people_history,st_allowances TO st_runtime',
    )
    await q('GRANT SELECT,INSERT,UPDATE ON st_workers,st_transfers,st_absences TO st_runtime')
    await q(
      'GRANT SELECT,INSERT ON st_books,st_journals,st_decisions,st_reversals,st_closes TO st_runtime',
    )
    await q('GRANT SELECT,INSERT ON st_source_people TO st_runtime')
    await q('GRANT SELECT,INSERT ON st_quotas TO st_runtime')
    await q('GRANT SELECT,INSERT ON st_hiring_history TO st_runtime')
    await q('GRANT SELECT,INSERT,UPDATE ON st_requisitions TO st_runtime')
    await q(
      'GRANT SELECT,INSERT ON st_worker_skills,st_time_history,st_time_changes,st_time_batches,st_time_exports TO st_runtime',
    )
    await q('GRANT SELECT,INSERT,UPDATE ON st_timecards,st_shifts TO st_runtime')
    await q('GRANT SELECT,INSERT ON st_deltas,st_delta_acks,st_authority TO st_runtime')
    await q('GRANT SELECT,INSERT,UPDATE ON st_drills,st_replicas TO st_runtime')
    await q(
      'GRANT SELECT,INSERT ON st_charges,st_expense_proofs,st_expense_history,st_expense_postings TO st_runtime',
    )
    await q('GRANT SELECT,INSERT,UPDATE ON st_expenses TO st_runtime')
    await q('GRANT SELECT,INSERT ON st_expense_access TO st_runtime')
    await q('GRANT SELECT,INSERT ON st_expense_refs TO st_runtime')
    await q('GRANT SELECT,INSERT ON st_company_actions,st_company_links,st_company_files TO st_runtime')
    await q('GRANT SELECT,INSERT,UPDATE ON st_company_cases TO st_runtime')
    await q('GRANT SELECT,INSERT,DELETE ON st_sessions,st_edges TO st_runtime')
    await q('GRANT SELECT,INSERT,UPDATE,DELETE ON st_requests,st_agent_quota,st_threads TO st_runtime')
    await q('GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO st_runtime')
  })
}
export async function assertRuntime(db: Store) {
  await db.transaction(async (q) => {
    const rows = await q(`SELECT 1 FROM pg_roles
 WHERE rolname=current_user AND rolname='st_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
 AND NOT rolreplication AND NOT rolbypassrls AND NOT has_schema_privilege('public','CREATE')
 AND NOT has_database_privilege(current_database(),'CREATE')
 AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid)
 AND NOT has_table_privilege('st_deployment','UPDATE')
 AND NOT has_table_privilege('st_principals','INSERT,UPDATE,DELETE')
 AND NOT has_table_privilege('st_audit','UPDATE,DELETE')
 AND has_column_privilege('st_audit','verb','SELECT')
 AND has_table_privilege('st_records','INSERT')`)
    check(rows.length, 'Unexpected database privileges', 503)
  })
}
