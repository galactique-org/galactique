export type Query = <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<T[]>
export type Store = {
  transaction: <T>(fn: (q: Query) => Promise<T>) => Promise<T>
  close: () => Promise<void>
}
export async function initialize(store: Store, managed = false) {
  await store.transaction(async (q) => {
    if (!managed && (await q("SELECT to_regclass('galactique_deployment') AS binding"))[0]?.binding)
      throw Error('Managed databases cannot run in demo mode')
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_migrations (id text PRIMARY KEY,installed_at timestamptz DEFAULT now())',
    )
    // Per-installation totals survive conversation cleanup. Never store an identity, prompt, or key.
    await q(`CREATE TABLE IF NOT EXISTS galactique_model_usage(
      month text, model text, requests bigint NOT NULL DEFAULT 0, missing bigint NOT NULL DEFAULT 0,
      input_tokens bigint NOT NULL DEFAULT 0, cached bigint NOT NULL DEFAULT 0,
      output_tokens bigint NOT NULL DEFAULT 0, PRIMARY KEY(month,model),
      CHECK(missing BETWEEN 0 AND requests AND cached BETWEEN 0 AND input_tokens AND output_tokens>=0))`)
    await q(
      'CREATE TABLE IF NOT EXISTS galactique_publishers(slug text PRIMARY KEY,account text NOT NULL)',
    )
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('enterprise-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_service_policies(version int PRIMARY KEY,doc jsonb NOT NULL)',
        'CREATE TABLE galactique_stage(id text PRIMARY KEY,source text NOT NULL,header jsonb NOT NULL,actor text NOT NULL,created bigint NOT NULL,status text NOT NULL,issues jsonb)',
        'CREATE TABLE galactique_stage_pages(run text REFERENCES galactique_stage,part int,doc jsonb NOT NULL,PRIMARY KEY(run,part))',
        'CREATE TABLE galactique_source_keys(source text,external text,local_id text UNIQUE NOT NULL,PRIMARY KEY(source,external))',
        'CREATE TABLE galactique_source_versions(source text,external text,revision bigint,signature text NOT NULL,run text REFERENCES galactique_stage,PRIMARY KEY(source,external,revision))',
        'CREATE TABLE galactique_shadows(source text PRIMARY KEY,current_run text REFERENCES galactique_stage,highwater bigint NOT NULL,version int NOT NULL)',
        'CREATE TABLE galactique_switches(source text,version int,prev text REFERENCES galactique_stage,target text REFERENCES galactique_stage,actor text NOT NULL,at_ms bigint NOT NULL,PRIMARY KEY(source,version))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('revenue-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_contacts(id text PRIMARY KEY,name text NOT NULL,email text NOT NULL UNIQUE)',
        'CREATE TABLE galactique_affiliations(contact text REFERENCES galactique_contacts,account text,PRIMARY KEY(contact,account))',
        'CREATE TABLE galactique_conversions(lead text PRIMARY KEY,signature text NOT NULL,at_ms bigint NOT NULL,result jsonb NOT NULL)',
        'CREATE TABLE galactique_forecasts(id text PRIMARY KEY,period text NOT NULL,actor text NOT NULL,at_ms bigint NOT NULL,label text NOT NULL,forecast jsonb NOT NULL)',
        'CREATE INDEX galactique_period_forecasts ON galactique_forecasts(period,at_ms DESC)',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('staffing-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_positions(code text PRIMARY KEY,title text NOT NULL,team text NOT NULL,manager text NOT NULL)',
        'CREATE TABLE galactique_workers(id text PRIMARY KEY,account text UNIQUE NOT NULL,seat text UNIQUE NOT NULL REFERENCES galactique_positions,since text NOT NULL,version int NOT NULL)',
        'CREATE TABLE galactique_postings(worker text REFERENCES galactique_workers,version int,seat text NOT NULL REFERENCES galactique_positions,effective text NOT NULL,actor text NOT NULL,recorded bigint NOT NULL,PRIMARY KEY(worker,version))',
        'CREATE TABLE galactique_transfers(id text PRIMARY KEY,worker text REFERENCES galactique_workers,destination text REFERENCES galactique_positions,status text NOT NULL,doc jsonb NOT NULL)',
        "CREATE UNIQUE INDEX galactique_one_move ON galactique_transfers(worker) WHERE status='Pending'",
        "CREATE UNIQUE INDEX galactique_reserved_seat ON galactique_transfers(destination) WHERE status='Pending'",
        'CREATE TABLE galactique_people_history(id text,revision int,actor text NOT NULL,at_ms bigint NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(id,revision))',
        'CREATE TABLE galactique_allowances(worker text REFERENCES galactique_workers,year int,days int NOT NULL,holidays jsonb NOT NULL,actor text NOT NULL,at_ms bigint NOT NULL,PRIMARY KEY(worker,year))',
        'CREATE TABLE galactique_absences(id text PRIMARY KEY,worker text REFERENCES galactique_workers,year int,doc jsonb NOT NULL,FOREIGN KEY(worker,year) REFERENCES galactique_allowances(worker,year))',
        'CREATE INDEX galactique_worker_absence ON galactique_absences(worker,year)',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('ledger-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_books(code text PRIMARY KEY,title text NOT NULL,currency text NOT NULL,first_month text NOT NULL,owner text NOT NULL,controller text NOT NULL,created bigint NOT NULL,CHECK(owner<>controller))',
        'CREATE TABLE galactique_journals(id text PRIMARY KEY,book text REFERENCES galactique_books,period text NOT NULL,reference text NOT NULL,original text REFERENCES galactique_journals,created bigint NOT NULL,doc jsonb NOT NULL,UNIQUE(book,reference))',
        'CREATE INDEX galactique_book_journals ON galactique_journals(book,period,created)',
        'CREATE TABLE galactique_decisions(journal text PRIMARY KEY REFERENCES galactique_journals,actor text NOT NULL,approved boolean NOT NULL,reason text NOT NULL,at_ms bigint NOT NULL)',
        'CREATE TABLE galactique_reversals(original text PRIMARY KEY REFERENCES galactique_journals,journal text UNIQUE REFERENCES galactique_journals)',
        'CREATE TABLE galactique_closes(book text REFERENCES galactique_books,period text,actor text NOT NULL,at_ms bigint NOT NULL,signature text NOT NULL,totals jsonb NOT NULL,PRIMARY KEY(book,period))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('history-person-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_source_people(source text,external text,account text NOT NULL,PRIMARY KEY(source,external),UNIQUE(source,account))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('quota-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_quotas(period text,seller text,revision int,amount text NOT NULL,actor text NOT NULL,at_ms bigint NOT NULL,PRIMARY KEY(period,seller,revision))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('hiring-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_requisitions(code text PRIMARY KEY,manager text NOT NULL,status text NOT NULL,doc jsonb NOT NULL)',
        'CREATE TABLE galactique_hiring_history(code text REFERENCES galactique_requisitions,revision int,actor text NOT NULL,at_ms bigint NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(code,revision))',
        'CREATE INDEX galactique_hiring_managers ON galactique_requisitions(manager,status)',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('time-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_worker_skills(worker text REFERENCES galactique_workers,skill text,actor text NOT NULL,at_ms bigint NOT NULL,PRIMARY KEY(worker,skill))',
        'CREATE TABLE galactique_shifts(id text PRIMARY KEY,worker text NOT NULL REFERENCES galactique_workers,offered text REFERENCES galactique_workers,doc jsonb NOT NULL)',
        'CREATE INDEX galactique_shifts_assignee ON galactique_shifts(worker)',
        'CREATE TABLE galactique_timecards(id text PRIMARY KEY,worker text NOT NULL REFERENCES galactique_workers,shift_id text UNIQUE REFERENCES galactique_shifts,doc jsonb NOT NULL)',
        'CREATE INDEX galactique_time_worker ON galactique_timecards(worker)',
        'CREATE TABLE galactique_time_history(id text,revision int,actor text NOT NULL,at_ms bigint NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(id,revision))',
        'CREATE TABLE galactique_time_changes(id text REFERENCES galactique_timecards,revision int,period text NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(id,revision))',
        'CREATE TABLE galactique_time_batches(id text PRIMARY KEY,period text NOT NULL,actor text NOT NULL,at_ms bigint NOT NULL,signature text UNIQUE NOT NULL,doc jsonb NOT NULL)',
        'CREATE TABLE galactique_time_exports(id text,revision int,batch text NOT NULL REFERENCES galactique_time_batches,PRIMARY KEY(id,revision),FOREIGN KEY(id,revision) REFERENCES galactique_time_changes(id,revision))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('handoff-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_drills(run text PRIMARY KEY REFERENCES galactique_stage,writer text NOT NULL,epoch integer NOT NULL,head integer NOT NULL,delivered integer NOT NULL)',
        'CREATE TABLE galactique_replicas(run text REFERENCES galactique_drills,side text,external text,doc jsonb NOT NULL,PRIMARY KEY(run,side,external))',
        'CREATE TABLE galactique_deltas(run text REFERENCES galactique_drills,sequence integer,token text NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(run,sequence),UNIQUE(run,token))',
        'CREATE TABLE galactique_delta_acks(run text,sequence integer,actor text NOT NULL,at_ms bigint NOT NULL,digest text NOT NULL,PRIMARY KEY(run,sequence),FOREIGN KEY(run,sequence) REFERENCES galactique_deltas)',
        'CREATE TABLE galactique_authority(run text REFERENCES galactique_drills,epoch integer,doc jsonb NOT NULL,PRIMARY KEY(run,epoch))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('expenses-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_charges(book text REFERENCES galactique_books,reference text,account text NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(book,reference))',
        'CREATE TABLE galactique_expenses(id text PRIMARY KEY,book text REFERENCES galactique_books,charge text,worker text NOT NULL REFERENCES galactique_workers,doc jsonb NOT NULL,UNIQUE(book,charge),FOREIGN KEY(book,charge) REFERENCES galactique_charges)',
        'CREATE INDEX galactique_expense_worker ON galactique_expenses(worker)',
        'CREATE TABLE galactique_expense_proofs(digest text PRIMARY KEY,claim text NOT NULL REFERENCES galactique_expenses,bytes bytea NOT NULL)',
        'CREATE TABLE galactique_expense_history(claim text REFERENCES galactique_expenses,revision integer,actor text NOT NULL,at_ms bigint NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(claim,revision))',
        'CREATE TABLE galactique_expense_postings(journal text PRIMARY KEY REFERENCES galactique_journals,claim text NOT NULL REFERENCES galactique_expenses,book text NOT NULL REFERENCES galactique_books,proof text)',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('expense-members-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_expense_access(book text REFERENCES galactique_books,worker text REFERENCES galactique_workers,actor text NOT NULL,at_ms bigint NOT NULL,PRIMARY KEY(book,worker))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('expense-refs-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_expense_refs(book text REFERENCES galactique_books,proof text,claim text NOT NULL REFERENCES galactique_expenses,PRIMARY KEY(book,proof))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('company-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE galactique_company_cases(kind text,code text,version integer NOT NULL,updated bigint NOT NULL,participants text[] NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(kind,code))',
        'CREATE INDEX galactique_company_lists ON galactique_company_cases(kind,updated DESC)',
        'CREATE INDEX galactique_company_members ON galactique_company_cases USING gin(participants)',
        'CREATE TABLE galactique_company_actions(token text PRIMARY KEY,kind text NOT NULL,code text NOT NULL,version integer NOT NULL,actor text NOT NULL,action text NOT NULL,at_ms bigint NOT NULL,signature text NOT NULL,hash text NOT NULL,UNIQUE(kind,code,version))',
        'CREATE TABLE galactique_company_links(scope text,source text,kind text NOT NULL,code text NOT NULL,PRIMARY KEY(scope,source))',
        'CREATE TABLE galactique_company_files(kind text,code text,digest text,body bytea NOT NULL,PRIMARY KEY(kind,code,digest))',
      ])
        await q(sql)
    }
    if (!(await q("SELECT id FROM galactique_migrations WHERE id='agent-v1'")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS galactique_threads(id text PRIMARY KEY,owner text NOT NULL,permissions text NOT NULL,updated bigint NOT NULL,version int NOT NULL,doc jsonb NOT NULL)',
      )
      await q(
        'CREATE INDEX IF NOT EXISTS galactique_recent_threads ON galactique_threads(owner,updated DESC)',
      )
      await q(
        'CREATE TABLE IF NOT EXISTS galactique_agent_quota(bucket text,account text,uses int NOT NULL,PRIMARY KEY(bucket,account))',
      )
      await q("INSERT INTO galactique_migrations(id) VALUES ('agent-v1')")
    }
    if (!(await q("SELECT id FROM galactique_migrations WHERE id='inventory-v1'")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS galactique_movements(source text,version int,token text, actor text,delta int,balance int,reason text,receipt text UNIQUE,at_ms bigint,PRIMARY KEY(source,version),UNIQUE(source,token))',
      )
      await q("INSERT INTO galactique_migrations(id) VALUES ('inventory-v1')")
    }
    if (!(await q("SELECT id FROM galactique_migrations WHERE id='attention-v1'")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS galactique_reviews(source text,rule text,version int,followup text,until_ms bigint,actor text,PRIMARY KEY(source,rule,version))',
      )
      await q("INSERT INTO galactique_migrations(id) VALUES ('attention-v1')")
    }
    if (!(await q("SELECT id FROM galactique_migrations WHERE id='feedback-v1'")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS galactique_feedback(record text,actor text,helpful boolean NOT NULL,PRIMARY KEY(record,actor))',
      )
      await q("INSERT INTO galactique_migrations(id) VALUES ('feedback-v1')")
    }
    if (!(await q("SELECT id FROM galactique_migrations WHERE id='connect-v1' ")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS galactique_feeds(name text PRIMARY KEY,models text[] NOT NULL,created bigint NOT NULL)',
      )
      await q(
        "CREATE TABLE IF NOT EXISTS galactique_deliveries(feed text REFERENCES galactique_feeds(name),seq bigint NOT NULL,attempts int DEFAULT 0,status text DEFAULT 'ready',available bigint DEFAULT 0,lease text,reason text,PRIMARY KEY(feed,seq))",
      )
      await q(
        "CREATE INDEX IF NOT EXISTS galactique_deliveries_ready ON galactique_deliveries(feed,available,seq) WHERE status IN ('ready','leased')",
      )
      await q(
        'CREATE TABLE IF NOT EXISTS galactique_samples(monitor text,external_id text,at_ms bigint NOT NULL,value_ms double precision NOT NULL,limit_ms double precision NOT NULL,incident_event text, PRIMARY KEY(monitor,external_id))',
      )
      await q(
        'CREATE INDEX IF NOT EXISTS galactique_samples_history ON galactique_samples(monitor,at_ms DESC)',
      )
      await q("INSERT INTO galactique_migrations(id) VALUES ('connect-v1')")
    }
    if (!(await q("SELECT id FROM galactique_migrations WHERE id='apps-v1'")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS galactique_runs(id text PRIMARY KEY,slug text NOT NULL,rev integer NOT NULL,status text NOT NULL,updated bigint NOT NULL,doc jsonb NOT NULL)',
      )
      await q('CREATE INDEX IF NOT EXISTS galactique_recent_runs ON galactique_runs(slug,updated DESC)')
      await q(
        'CREATE TABLE IF NOT EXISTS galactique_assignments(record text PRIMARY KEY,run text NOT NULL REFERENCES galactique_runs(id),ordinal int NOT NULL)',
      )
      await q(
        'CREATE TABLE IF NOT EXISTS galactique_runs_token(actor text,token text,run text NOT NULL,PRIMARY KEY(actor,token))',
      )
      await q("INSERT INTO galactique_migrations(id) VALUES ('apps-v1')")
    }
    if (!(await q("SELECT id FROM galactique_migrations WHERE id='2026-runtime-2'")).length) {
      for (const statement of [
        'CREATE TABLE IF NOT EXISTS galactique_records(id text PRIMARY KEY, doc jsonb NOT NULL)',
        "CREATE INDEX IF NOT EXISTS galactique_kind ON galactique_records((doc->>'table'))",
        'CREATE TABLE IF NOT EXISTS galactique_config(id text PRIMARY KEY,doc jsonb NOT NULL)',
        'CREATE TABLE IF NOT EXISTS galactique_events(id serial PRIMARY KEY,record text NOT NULL,doc jsonb NOT NULL)',
        'CREATE INDEX IF NOT EXISTS galactique_journal ON galactique_events(record,id)',
        'CREATE TABLE IF NOT EXISTS galactique_versions(record text NOT NULL, version int NOT NULL, doc jsonb NOT NULL, PRIMARY KEY(record,version))',
        'CREATE TABLE IF NOT EXISTS galactique_files(id text PRIMARY KEY,record text NOT NULL,name text NOT NULL,body bytea NOT NULL)',
        'CREATE TABLE IF NOT EXISTS galactique_sources(record text NOT NULL,attr text NOT NULL,source text NOT NULL,stamp bigint NOT NULL,PRIMARY KEY(record,attr))',
        'CREATE SEQUENCE IF NOT EXISTS galactique_counter START 1010001',

        // Derived columns keep existing documents and revisions intact. PostgreSQL
        // maintains column types and indexes for every writer, including imports.
        ...Object.entries({
          entity: 'table',
          lifecycle: 'state',
          team: 'group',
          assignee: 'owner',
          reporter: 'requester',
          parent_id: 'parent',
          gate: 'approval',
        }).map(
          ([col, key]) =>
            `ALTER TABLE galactique_records ADD COLUMN IF NOT EXISTS ${col} text GENERATED ALWAYS AS (doc->>'${key}') STORED`,
        ),
        ...['created', 'updated', 'ended', 'due', 'paused', 'priority', 'version'].map(
          (key) =>
            `ALTER TABLE galactique_records ADD COLUMN IF NOT EXISTS ${key} bigint GENERATED ALWAYS AS ((doc->>'${key}')::numeric::bigint) STORED`,
        ),
        "ALTER TABLE galactique_records ADD COLUMN IF NOT EXISTS search_text tsvector GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, id || ' ' || (doc->>'title') || ' ' || (doc->>'description') || ' ' || (doc->>'owner') || ' ' || (doc->>'group') || ' ' || (doc->>'requester') || ' ' || (doc->>'state') || ' ' || (doc->'fields')::text)) STORED",
        'CREATE INDEX IF NOT EXISTS galactique_search ON galactique_records USING gin(search_text)',
        'CREATE INDEX IF NOT EXISTS galactique_recent ON galactique_records(updated DESC,id DESC)',
        'CREATE INDEX IF NOT EXISTS galactique_entities ON galactique_records(entity,updated DESC,id DESC)',
        'CREATE INDEX IF NOT EXISTS galactique_active ON galactique_records(assignee,updated DESC,id DESC) WHERE ended=0',
        'CREATE INDEX IF NOT EXISTS galactique_inbox ON galactique_records(reporter,updated DESC,id DESC)',
        'CREATE INDEX IF NOT EXISTS galactique_due ON galactique_records(due,id) WHERE ended=0 AND due>0',
        "CREATE INDEX IF NOT EXISTS galactique_pending ON galactique_records(gate,updated DESC) WHERE gate='Pending'",
        'CREATE INDEX IF NOT EXISTS galactique_parents ON galactique_records(parent_id,entity)',
        "CREATE INDEX IF NOT EXISTS galactique_serial ON galactique_records((doc->'fields'->>'Serial number')) WHERE entity='ci'",
        "CREATE INDEX IF NOT EXISTS galactique_event_keys ON galactique_records((doc->'fields'->>'Message key')) WHERE entity='event' AND ended=0",
        "CREATE INDEX IF NOT EXISTS galactique_po ON galactique_records((doc->'fields'->>'Purchase order')) WHERE entity='invoice'",
        'CREATE TABLE IF NOT EXISTS galactique_edges(source text, relation text,target text,PRIMARY KEY(source,relation,target))',
        'CREATE INDEX IF NOT EXISTS galactique_targets ON galactique_edges(target,relation,source)',
        'CREATE TABLE IF NOT EXISTS galactique_stream(seq bigserial PRIMARY KEY,record text NOT NULL, revision int NOT NULL, topic text NOT NULL, at_ms bigint NOT NULL, UNIQUE(record,revision))',
        'CREATE TABLE IF NOT EXISTS galactique_commands(actor text,token text,signature text NOT NULL,result jsonb,PRIMARY KEY(actor,token))',
        'CREATE TABLE IF NOT EXISTS galactique_packages(slug text,revision int,doc jsonb NOT NULL,installed_at bigint NOT NULL,PRIMARY KEY(slug,revision))',
        "CREATE TABLE IF NOT EXISTS galactique_jobs(id text PRIMARY KEY,record text NOT NULL,run_at bigint NOT NULL,payload jsonb NOT NULL,attempts int DEFAULT 0,status text DEFAULT 'pending',message text)",
        "CREATE INDEX IF NOT EXISTS galactique_next_jobs ON galactique_jobs(run_at,id) WHERE status='pending'",
        "INSERT INTO galactique_migrations(id) VALUES ('2026-runtime-2')",
      ])
        await q(statement)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES('file-audience-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    )
      await q(
        'ALTER TABLE galactique_files ADD COLUMN IF NOT EXISTS internal boolean NOT NULL DEFAULT false',
      )
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES('participant-indexes-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const statement of [
        "CREATE INDEX IF NOT EXISTS galactique_account_items ON galactique_records((doc->'fields'->>'Account'),entity,updated DESC) WHERE doc->'fields'->>'Account' IS NOT NULL",
        "CREATE INDEX IF NOT EXISTS galactique_supplier_items ON galactique_records((doc->'fields'->>'Supplier'),entity,updated DESC) WHERE doc->'fields'->>'Supplier' IS NOT NULL",
        "CREATE INDEX IF NOT EXISTS galactique_delegated_items ON galactique_records((doc->>'delegatedBy'),reporter,entity) WHERE doc->>'delegatedBy' IS NOT NULL",
        "CREATE INDEX IF NOT EXISTS galactique_assigned_visits ON galactique_records(assignee,entity,lifecycle,updated DESC) WHERE assignee<>''",
      ])
        await q(statement)
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('response-indexes-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      await q(
        "CREATE INDEX IF NOT EXISTS galactique_support_queue ON galactique_records(entity,assignee,((doc->'chat'->>'started')::bigint),id) WHERE doc ? 'chat' AND ended=0 AND doc->'chat'->>'finished' IS NULL",
      )
      await q(
        "CREATE INDEX IF NOT EXISTS galactique_chat_activity ON galactique_records(entity,updated DESC) WHERE doc ? 'chat'",
      )
      await q(
        "CREATE INDEX IF NOT EXISTS galactique_service_downtime ON galactique_records((doc->'fields'->>'Service'),updated DESC) WHERE entity='outage' AND lifecycle<>'Canceled'",
      )
      await q(
        "CREATE INDEX IF NOT EXISTS galactique_roster_team ON galactique_records(team,id) WHERE entity='rotation' AND ended=0",
      )
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('service-feedback-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      await q(`CREATE TABLE galactique_ratings (
        record text PRIMARY KEY REFERENCES galactique_records(id), actor text NOT NULL,
        score integer CHECK (score BETWEEN 1 AND 5), topic text, at_ms bigint NOT NULL
      )`)
      await q(
        "CREATE INDEX galactique_equipment_holder ON galactique_records((doc->'fields'->>'Assigned to'),id) WHERE entity='asset' AND lifecycle='In use' AND ended=0",
      )
      await q(
        'CREATE INDEX galactique_closed_personal ON galactique_records(reporter,ended DESC,id) WHERE ended>0',
      )
    }
    if (
      (
        await q(
          "INSERT INTO galactique_migrations(id) VALUES ('reading-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      await q(
        'CREATE TABLE galactique_reading(record text REFERENCES galactique_records(id), revision integer, actor text, at_ms bigint NOT NULL, PRIMARY KEY(record,revision,actor))',
      )
    }
  })
  return store
}
