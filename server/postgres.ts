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
    if (!(await q("SELECT 1 FROM pg_roles WHERE rolname='galactique_runtime'")).length)
      await q('CREATE ROLE galactique_runtime')
    await q(
      "ALTER ROLE galactique_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT PASSWORD '" +
        auth +
        "'",
    )
    await q('REVOKE CREATE ON SCHEMA public FROM PUBLIC, galactique_runtime')
    await q('GRANT USAGE ON SCHEMA public TO galactique_runtime')
    await q('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM galactique_runtime')
    await q('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM galactique_runtime')
    await q(
      'GRANT SELECT ON galactique_principals,galactique_deployment,galactique_logins TO galactique_runtime',
    )
    await q(manageUserSQL)
    await q(recoverySQL)
    await q(
      'REVOKE ALL ON FUNCTION public.galactique_self_service(text,text,text,text,text) FROM PUBLIC',
    )
    await q(
      'GRANT EXECUTE ON FUNCTION public.galactique_self_service(text,text,text,text,text) TO galactique_runtime',
    )
    await q(
      'REVOKE ALL ON FUNCTION public.galactique_manage_user(text,text,text,text,int,jsonb,text,text) FROM PUBLIC',
    )
    await q(
      'GRANT EXECUTE ON FUNCTION public.galactique_manage_user(text,text,text,text,int,jsonb,text,text) TO galactique_runtime',
    )
    await q(
      'GRANT INSERT,SELECT(id,at_ms,actor,verb,route,administrator) ON galactique_audit TO galactique_runtime',
    )
    await q('GRANT DELETE,SELECT ON galactique_trial_requests TO galactique_runtime')
    await q('GRANT SELECT,INSERT,UPDATE,DELETE ON galactique_hosting TO galactique_runtime')
    await q('GRANT SELECT,INSERT,UPDATE ON galactique_host_costs TO galactique_runtime')
    await q(
      'GRANT SELECT,INSERT,DELETE ON galactique_passkey_invites,galactique_passkey_challenges TO galactique_runtime',
    )
    await q('GRANT SELECT,INSERT,UPDATE(counter) ON galactique_passkeys TO galactique_runtime')
    await q(
      'GRANT SELECT,INSERT,UPDATE ON galactique_trial_usage,galactique_model_usage TO galactique_runtime',
    )
    await q('GRANT SELECT,INSERT,DELETE ON galactique_impersonations TO galactique_runtime')
    await q(
      'GRANT SELECT,INSERT ON galactique_authors,galactique_versions,galactique_events,galactique_movements,galactique_publishers,galactique_packages,galactique_stream,galactique_assignments,galactique_samples,galactique_feeds,galactique_files,galactique_ratings,galactique_reading TO galactique_runtime',
    )
    await q(
      'GRANT SELECT,INSERT,UPDATE ON galactique_runs,galactique_runs_token,galactique_records,galactique_config,galactique_feedback,galactique_sources,galactique_runstate,galactique_reviews,galactique_commands,galactique_jobs,galactique_deliveries TO galactique_runtime',
    )
    await q(
      'GRANT SELECT,INSERT ON galactique_service_policies,galactique_stage_pages,galactique_source_keys,galactique_source_versions,galactique_switches TO galactique_runtime',
    )
    await q('GRANT SELECT,INSERT,UPDATE ON galactique_stage,galactique_shadows TO galactique_runtime')
    await q(
      'GRANT SELECT,INSERT ON galactique_contacts,galactique_affiliations,galactique_conversions,galactique_forecasts TO galactique_runtime',
    )
    await q(
      'GRANT SELECT,INSERT ON galactique_positions,galactique_postings,galactique_people_history,galactique_allowances TO galactique_runtime',
    )
    await q(
      'GRANT SELECT,INSERT,UPDATE ON galactique_workers,galactique_transfers,galactique_absences TO galactique_runtime',
    )
    await q(
      'GRANT SELECT,INSERT ON galactique_books,galactique_journals,galactique_decisions,galactique_reversals,galactique_closes TO galactique_runtime',
    )
    await q('GRANT SELECT,INSERT ON galactique_source_people TO galactique_runtime')
    await q('GRANT SELECT,INSERT ON galactique_quotas TO galactique_runtime')
    await q('GRANT SELECT,INSERT ON galactique_hiring_history TO galactique_runtime')
    await q('GRANT SELECT,INSERT,UPDATE ON galactique_requisitions TO galactique_runtime')
    await q(
      'GRANT SELECT,INSERT ON galactique_worker_skills,galactique_time_history,galactique_time_changes,galactique_time_batches,galactique_time_exports TO galactique_runtime',
    )
    await q('GRANT SELECT,INSERT,UPDATE ON galactique_timecards,galactique_shifts TO galactique_runtime')
    await q(
      'GRANT SELECT,INSERT ON galactique_deltas,galactique_delta_acks,galactique_authority TO galactique_runtime',
    )
    await q('GRANT SELECT,INSERT,UPDATE ON galactique_drills,galactique_replicas TO galactique_runtime')
    await q(
      'GRANT SELECT,INSERT ON galactique_charges,galactique_expense_proofs,galactique_expense_history,galactique_expense_postings TO galactique_runtime',
    )
    await q('GRANT SELECT,INSERT,UPDATE ON galactique_expenses TO galactique_runtime')
    await q('GRANT SELECT,INSERT ON galactique_expense_access TO galactique_runtime')
    await q('GRANT SELECT,INSERT ON galactique_expense_refs TO galactique_runtime')
    await q(
      'GRANT SELECT,INSERT ON galactique_company_actions,galactique_company_links,galactique_company_files TO galactique_runtime',
    )
    await q('GRANT SELECT,INSERT,UPDATE ON galactique_company_cases TO galactique_runtime')
    await q('GRANT SELECT,INSERT,DELETE ON galactique_sessions,galactique_edges TO galactique_runtime')
    await q(
      'GRANT SELECT,INSERT,UPDATE,DELETE ON galactique_requests,galactique_agent_quota,galactique_threads TO galactique_runtime',
    )
    await q('GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO galactique_runtime')
  })
}
export async function assertRuntime(db: Store) {
  await db.transaction(async (q) => {
    const rows = await q(`SELECT 1 FROM pg_roles
 WHERE rolname=current_user AND rolname='galactique_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
 AND NOT rolreplication AND NOT rolbypassrls AND NOT has_schema_privilege('public','CREATE')
 AND NOT has_database_privilege(current_database(),'CREATE')
 AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid)
 AND NOT has_table_privilege('galactique_deployment','UPDATE')
 AND NOT has_table_privilege('galactique_principals','INSERT,UPDATE,DELETE')
 AND NOT has_table_privilege('galactique_audit','UPDATE,DELETE')
 AND has_column_privilege('galactique_audit','verb','SELECT')
 AND has_table_privilege('galactique_records','INSERT')`)
    check(rows.length, 'Unexpected database privileges', 503)
  })
}
