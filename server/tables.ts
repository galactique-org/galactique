export type Query = <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<T[]>
export type Store = {
  transaction: <T>(fn: (q: Query) => Promise<T>) => Promise<T>
  close: () => Promise<void>
}
export async function initialize(store: Store, managed = false) {
  await store.transaction(async (q) => {
    if (!managed && (await q("SELECT to_regclass('st_deployment') AS binding"))[0]?.binding)
      throw Error('Managed databases cannot run in demo mode')
    await q(
      'CREATE TABLE IF NOT EXISTS st_migrations (id text PRIMARY KEY,installed_at timestamptz DEFAULT now())',
    )
    // Per-installation totals survive conversation cleanup. Never store an identity, prompt, or key.
    await q(`CREATE TABLE IF NOT EXISTS st_model_usage(
      month text, model text, requests bigint NOT NULL DEFAULT 0, missing bigint NOT NULL DEFAULT 0,
      input_tokens bigint NOT NULL DEFAULT 0, cached bigint NOT NULL DEFAULT 0,
      output_tokens bigint NOT NULL DEFAULT 0, PRIMARY KEY(month,model),
      CHECK(missing BETWEEN 0 AND requests AND cached BETWEEN 0 AND input_tokens AND output_tokens>=0))`)
    await q('CREATE TABLE IF NOT EXISTS st_publishers(slug text PRIMARY KEY,account text NOT NULL)')
    if (
      (
        await q(
          "INSERT INTO st_migrations(id) VALUES ('enterprise-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE st_service_policies(version int PRIMARY KEY,doc jsonb NOT NULL)',
        'CREATE TABLE st_stage(id text PRIMARY KEY,source text NOT NULL,header jsonb NOT NULL,actor text NOT NULL,created bigint NOT NULL,status text NOT NULL,issues jsonb)',
        'CREATE TABLE st_stage_pages(run text REFERENCES st_stage,part int,doc jsonb NOT NULL,PRIMARY KEY(run,part))',
        'CREATE TABLE st_source_keys(source text,external text,local_id text UNIQUE NOT NULL,PRIMARY KEY(source,external))',
        'CREATE TABLE st_source_versions(source text,external text,revision bigint,signature text NOT NULL,run text REFERENCES st_stage,PRIMARY KEY(source,external,revision))',
        'CREATE TABLE st_shadows(source text PRIMARY KEY,current_run text REFERENCES st_stage,highwater bigint NOT NULL,version int NOT NULL)',
        'CREATE TABLE st_switches(source text,version int,prev text REFERENCES st_stage,target text REFERENCES st_stage,actor text NOT NULL,at_ms bigint NOT NULL,PRIMARY KEY(source,version))',
      ])
        await q(sql)
    }
    if (
      (await q("INSERT INTO st_migrations(id) VALUES ('revenue-1') ON CONFLICT DO NOTHING RETURNING id"))
        .length
    ) {
      for (const sql of [
        'CREATE TABLE st_contacts(id text PRIMARY KEY,name text NOT NULL,email text NOT NULL UNIQUE)',
        'CREATE TABLE st_affiliations(contact text REFERENCES st_contacts,account text,PRIMARY KEY(contact,account))',
        'CREATE TABLE st_conversions(lead text PRIMARY KEY,signature text NOT NULL,at_ms bigint NOT NULL,result jsonb NOT NULL)',
        'CREATE TABLE st_forecasts(id text PRIMARY KEY,period text NOT NULL,actor text NOT NULL,at_ms bigint NOT NULL,label text NOT NULL,forecast jsonb NOT NULL)',
        'CREATE INDEX st_period_forecasts ON st_forecasts(period,at_ms DESC)',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO st_migrations(id) VALUES ('staffing-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE st_positions(code text PRIMARY KEY,title text NOT NULL,team text NOT NULL,manager text NOT NULL)',
        'CREATE TABLE st_workers(id text PRIMARY KEY,account text UNIQUE NOT NULL,seat text UNIQUE NOT NULL REFERENCES st_positions,since text NOT NULL,version int NOT NULL)',
        'CREATE TABLE st_postings(worker text REFERENCES st_workers,version int,seat text NOT NULL REFERENCES st_positions,effective text NOT NULL,actor text NOT NULL,recorded bigint NOT NULL,PRIMARY KEY(worker,version))',
        'CREATE TABLE st_transfers(id text PRIMARY KEY,worker text REFERENCES st_workers,destination text REFERENCES st_positions,status text NOT NULL,doc jsonb NOT NULL)',
        "CREATE UNIQUE INDEX st_one_move ON st_transfers(worker) WHERE status='Pending'",
        "CREATE UNIQUE INDEX st_reserved_seat ON st_transfers(destination) WHERE status='Pending'",
        'CREATE TABLE st_people_history(id text,revision int,actor text NOT NULL,at_ms bigint NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(id,revision))',
        'CREATE TABLE st_allowances(worker text REFERENCES st_workers,year int,days int NOT NULL,holidays jsonb NOT NULL,actor text NOT NULL,at_ms bigint NOT NULL,PRIMARY KEY(worker,year))',
        'CREATE TABLE st_absences(id text PRIMARY KEY,worker text REFERENCES st_workers,year int,doc jsonb NOT NULL,FOREIGN KEY(worker,year) REFERENCES st_allowances(worker,year))',
        'CREATE INDEX st_worker_absence ON st_absences(worker,year)',
      ])
        await q(sql)
    }
    if (
      (await q("INSERT INTO st_migrations(id) VALUES ('ledger-1') ON CONFLICT DO NOTHING RETURNING id"))
        .length
    ) {
      for (const sql of [
        'CREATE TABLE st_books(code text PRIMARY KEY,title text NOT NULL,currency text NOT NULL,first_month text NOT NULL,owner text NOT NULL,controller text NOT NULL,created bigint NOT NULL,CHECK(owner<>controller))',
        'CREATE TABLE st_journals(id text PRIMARY KEY,book text REFERENCES st_books,period text NOT NULL,reference text NOT NULL,original text REFERENCES st_journals,created bigint NOT NULL,doc jsonb NOT NULL,UNIQUE(book,reference))',
        'CREATE INDEX st_book_journals ON st_journals(book,period,created)',
        'CREATE TABLE st_decisions(journal text PRIMARY KEY REFERENCES st_journals,actor text NOT NULL,approved boolean NOT NULL,reason text NOT NULL,at_ms bigint NOT NULL)',
        'CREATE TABLE st_reversals(original text PRIMARY KEY REFERENCES st_journals,journal text UNIQUE REFERENCES st_journals)',
        'CREATE TABLE st_closes(book text REFERENCES st_books,period text,actor text NOT NULL,at_ms bigint NOT NULL,signature text NOT NULL,totals jsonb NOT NULL,PRIMARY KEY(book,period))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO st_migrations(id) VALUES ('history-person-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE st_source_people(source text,external text,account text NOT NULL,PRIMARY KEY(source,external),UNIQUE(source,account))',
      ])
        await q(sql)
    }
    if (
      (await q("INSERT INTO st_migrations(id) VALUES ('quota-1') ON CONFLICT DO NOTHING RETURNING id"))
        .length
    ) {
      for (const sql of [
        'CREATE TABLE st_quotas(period text,seller text,revision int,amount text NOT NULL,actor text NOT NULL,at_ms bigint NOT NULL,PRIMARY KEY(period,seller,revision))',
      ])
        await q(sql)
    }
    if (
      (await q("INSERT INTO st_migrations(id) VALUES ('hiring-1') ON CONFLICT DO NOTHING RETURNING id"))
        .length
    ) {
      for (const sql of [
        'CREATE TABLE st_requisitions(code text PRIMARY KEY,manager text NOT NULL,status text NOT NULL,doc jsonb NOT NULL)',
        'CREATE TABLE st_hiring_history(code text REFERENCES st_requisitions,revision int,actor text NOT NULL,at_ms bigint NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(code,revision))',
        'CREATE INDEX st_hiring_managers ON st_requisitions(manager,status)',
      ])
        await q(sql)
    }
    if (
      (await q("INSERT INTO st_migrations(id) VALUES ('time-1') ON CONFLICT DO NOTHING RETURNING id"))
        .length
    ) {
      for (const sql of [
        'CREATE TABLE st_worker_skills(worker text REFERENCES st_workers,skill text,actor text NOT NULL,at_ms bigint NOT NULL,PRIMARY KEY(worker,skill))',
        'CREATE TABLE st_shifts(id text PRIMARY KEY,worker text NOT NULL REFERENCES st_workers,offered text REFERENCES st_workers,doc jsonb NOT NULL)',
        'CREATE INDEX st_shifts_assignee ON st_shifts(worker)',
        'CREATE TABLE st_timecards(id text PRIMARY KEY,worker text NOT NULL REFERENCES st_workers,shift_id text UNIQUE REFERENCES st_shifts,doc jsonb NOT NULL)',
        'CREATE INDEX st_time_worker ON st_timecards(worker)',
        'CREATE TABLE st_time_history(id text,revision int,actor text NOT NULL,at_ms bigint NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(id,revision))',
        'CREATE TABLE st_time_changes(id text REFERENCES st_timecards,revision int,period text NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(id,revision))',
        'CREATE TABLE st_time_batches(id text PRIMARY KEY,period text NOT NULL,actor text NOT NULL,at_ms bigint NOT NULL,signature text UNIQUE NOT NULL,doc jsonb NOT NULL)',
        'CREATE TABLE st_time_exports(id text,revision int,batch text NOT NULL REFERENCES st_time_batches,PRIMARY KEY(id,revision),FOREIGN KEY(id,revision) REFERENCES st_time_changes(id,revision))',
      ])
        await q(sql)
    }
    if (
      (await q("INSERT INTO st_migrations(id) VALUES ('handoff-1') ON CONFLICT DO NOTHING RETURNING id"))
        .length
    ) {
      for (const sql of [
        'CREATE TABLE st_drills(run text PRIMARY KEY REFERENCES st_stage,writer text NOT NULL,epoch integer NOT NULL,head integer NOT NULL,delivered integer NOT NULL)',
        'CREATE TABLE st_replicas(run text REFERENCES st_drills,side text,external text,doc jsonb NOT NULL,PRIMARY KEY(run,side,external))',
        'CREATE TABLE st_deltas(run text REFERENCES st_drills,sequence integer,token text NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(run,sequence),UNIQUE(run,token))',
        'CREATE TABLE st_delta_acks(run text,sequence integer,actor text NOT NULL,at_ms bigint NOT NULL,digest text NOT NULL,PRIMARY KEY(run,sequence),FOREIGN KEY(run,sequence) REFERENCES st_deltas)',
        'CREATE TABLE st_authority(run text REFERENCES st_drills,epoch integer,doc jsonb NOT NULL,PRIMARY KEY(run,epoch))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO st_migrations(id) VALUES ('expenses-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE st_charges(book text REFERENCES st_books,reference text,account text NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(book,reference))',
        'CREATE TABLE st_expenses(id text PRIMARY KEY,book text REFERENCES st_books,charge text,worker text NOT NULL REFERENCES st_workers,doc jsonb NOT NULL,UNIQUE(book,charge),FOREIGN KEY(book,charge) REFERENCES st_charges)',
        'CREATE INDEX st_expense_worker ON st_expenses(worker)',
        'CREATE TABLE st_expense_proofs(digest text PRIMARY KEY,claim text NOT NULL REFERENCES st_expenses,bytes bytea NOT NULL)',
        'CREATE TABLE st_expense_history(claim text REFERENCES st_expenses,revision integer,actor text NOT NULL,at_ms bigint NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(claim,revision))',
        'CREATE TABLE st_expense_postings(journal text PRIMARY KEY REFERENCES st_journals,claim text NOT NULL REFERENCES st_expenses,book text NOT NULL REFERENCES st_books,proof text)',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO st_migrations(id) VALUES ('expense-members-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE st_expense_access(book text REFERENCES st_books,worker text REFERENCES st_workers,actor text NOT NULL,at_ms bigint NOT NULL,PRIMARY KEY(book,worker))',
      ])
        await q(sql)
    }
    if (
      (
        await q(
          "INSERT INTO st_migrations(id) VALUES ('expense-refs-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const sql of [
        'CREATE TABLE st_expense_refs(book text REFERENCES st_books,proof text,claim text NOT NULL REFERENCES st_expenses,PRIMARY KEY(book,proof))',
      ])
        await q(sql)
    }
    if (
      (await q("INSERT INTO st_migrations(id) VALUES ('company-1') ON CONFLICT DO NOTHING RETURNING id"))
        .length
    ) {
      for (const sql of [
        'CREATE TABLE st_company_cases(kind text,code text,version integer NOT NULL,updated bigint NOT NULL,participants text[] NOT NULL,doc jsonb NOT NULL,PRIMARY KEY(kind,code))',
        'CREATE INDEX st_company_lists ON st_company_cases(kind,updated DESC)',
        'CREATE INDEX st_company_members ON st_company_cases USING gin(participants)',
        'CREATE TABLE st_company_actions(token text PRIMARY KEY,kind text NOT NULL,code text NOT NULL,version integer NOT NULL,actor text NOT NULL,action text NOT NULL,at_ms bigint NOT NULL,signature text NOT NULL,hash text NOT NULL,UNIQUE(kind,code,version))',
        'CREATE TABLE st_company_links(scope text,source text,kind text NOT NULL,code text NOT NULL,PRIMARY KEY(scope,source))',
        'CREATE TABLE st_company_files(kind text,code text,digest text,body bytea NOT NULL,PRIMARY KEY(kind,code,digest))',
      ])
        await q(sql)
    }
    if (!(await q("SELECT id FROM st_migrations WHERE id='agent-v1'")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS st_threads(id text PRIMARY KEY,owner text NOT NULL,permissions text NOT NULL,updated bigint NOT NULL,version int NOT NULL,doc jsonb NOT NULL)',
      )
      await q('CREATE INDEX IF NOT EXISTS st_recent_threads ON st_threads(owner,updated DESC)')
      await q(
        'CREATE TABLE IF NOT EXISTS st_agent_quota(bucket text,account text,uses int NOT NULL,PRIMARY KEY(bucket,account))',
      )
      await q("INSERT INTO st_migrations(id) VALUES ('agent-v1')")
    }
    if (!(await q("SELECT id FROM st_migrations WHERE id='inventory-v1'")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS st_movements(source text,version int,token text, actor text,delta int,balance int,reason text,receipt text UNIQUE,at_ms bigint,PRIMARY KEY(source,version),UNIQUE(source,token))',
      )
      await q("INSERT INTO st_migrations(id) VALUES ('inventory-v1')")
    }
    if (!(await q("SELECT id FROM st_migrations WHERE id='attention-v1'")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS st_reviews(source text,rule text,version int,followup text,until_ms bigint,actor text,PRIMARY KEY(source,rule,version))',
      )
      await q("INSERT INTO st_migrations(id) VALUES ('attention-v1')")
    }
    if (!(await q("SELECT id FROM st_migrations WHERE id='feedback-v1'")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS st_feedback(record text,actor text,helpful boolean NOT NULL,PRIMARY KEY(record,actor))',
      )
      await q("INSERT INTO st_migrations(id) VALUES ('feedback-v1')")
    }
    if (!(await q("SELECT id FROM st_migrations WHERE id='connect-v1' ")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS st_feeds(name text PRIMARY KEY,models text[] NOT NULL,created bigint NOT NULL)',
      )
      await q(
        "CREATE TABLE IF NOT EXISTS st_deliveries(feed text REFERENCES st_feeds(name),seq bigint NOT NULL,attempts int DEFAULT 0,status text DEFAULT 'ready',available bigint DEFAULT 0,lease text,reason text,PRIMARY KEY(feed,seq))",
      )
      await q(
        "CREATE INDEX IF NOT EXISTS st_deliveries_ready ON st_deliveries(feed,available,seq) WHERE status IN ('ready','leased')",
      )
      await q(
        'CREATE TABLE IF NOT EXISTS st_samples(monitor text,external_id text,at_ms bigint NOT NULL,value_ms double precision NOT NULL,limit_ms double precision NOT NULL,incident_event text, PRIMARY KEY(monitor,external_id))',
      )
      await q('CREATE INDEX IF NOT EXISTS st_samples_history ON st_samples(monitor,at_ms DESC)')
      await q("INSERT INTO st_migrations(id) VALUES ('connect-v1')")
    }
    if (!(await q("SELECT id FROM st_migrations WHERE id='apps-v1'")).length) {
      await q(
        'CREATE TABLE IF NOT EXISTS st_runs(id text PRIMARY KEY,slug text NOT NULL,rev integer NOT NULL,status text NOT NULL,updated bigint NOT NULL,doc jsonb NOT NULL)',
      )
      await q('CREATE INDEX IF NOT EXISTS st_recent_runs ON st_runs(slug,updated DESC)')
      await q(
        'CREATE TABLE IF NOT EXISTS st_assignments(record text PRIMARY KEY,run text NOT NULL REFERENCES st_runs(id),ordinal int NOT NULL)',
      )
      await q(
        'CREATE TABLE IF NOT EXISTS st_runs_token(actor text,token text,run text NOT NULL,PRIMARY KEY(actor,token))',
      )
      await q("INSERT INTO st_migrations(id) VALUES ('apps-v1')")
    }
    if (!(await q("SELECT id FROM st_migrations WHERE id='2026-runtime-2'")).length) {
      for (const statement of [
        'CREATE TABLE IF NOT EXISTS st_records(id text PRIMARY KEY, doc jsonb NOT NULL)',
        "CREATE INDEX IF NOT EXISTS st_kind ON st_records((doc->>'table'))",
        'CREATE TABLE IF NOT EXISTS st_config(id text PRIMARY KEY,doc jsonb NOT NULL)',
        'CREATE TABLE IF NOT EXISTS st_events(id serial PRIMARY KEY,record text NOT NULL,doc jsonb NOT NULL)',
        'CREATE INDEX IF NOT EXISTS st_journal ON st_events(record,id)',
        'CREATE TABLE IF NOT EXISTS st_versions(record text NOT NULL, version int NOT NULL, doc jsonb NOT NULL, PRIMARY KEY(record,version))',
        'CREATE TABLE IF NOT EXISTS st_files(id text PRIMARY KEY,record text NOT NULL,name text NOT NULL,body bytea NOT NULL)',
        'CREATE TABLE IF NOT EXISTS st_sources(record text NOT NULL,attr text NOT NULL,source text NOT NULL,stamp bigint NOT NULL,PRIMARY KEY(record,attr))',
        'CREATE SEQUENCE IF NOT EXISTS st_counter START 1010001',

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
            `ALTER TABLE st_records ADD COLUMN IF NOT EXISTS ${col} text GENERATED ALWAYS AS (doc->>'${key}') STORED`,
        ),
        ...['created', 'updated', 'ended', 'due', 'paused', 'priority', 'version'].map(
          (key) =>
            `ALTER TABLE st_records ADD COLUMN IF NOT EXISTS ${key} bigint GENERATED ALWAYS AS ((doc->>'${key}')::numeric::bigint) STORED`,
        ),
        "ALTER TABLE st_records ADD COLUMN IF NOT EXISTS search_text tsvector GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, id || ' ' || (doc->>'title') || ' ' || (doc->>'description') || ' ' || (doc->>'owner') || ' ' || (doc->>'group') || ' ' || (doc->>'requester') || ' ' || (doc->>'state') || ' ' || (doc->'fields')::text)) STORED",
        'CREATE INDEX IF NOT EXISTS st_search ON st_records USING gin(search_text)',
        'CREATE INDEX IF NOT EXISTS st_recent ON st_records(updated DESC,id DESC)',
        'CREATE INDEX IF NOT EXISTS st_entities ON st_records(entity,updated DESC,id DESC)',
        'CREATE INDEX IF NOT EXISTS st_active ON st_records(assignee,updated DESC,id DESC) WHERE ended=0',
        'CREATE INDEX IF NOT EXISTS st_inbox ON st_records(reporter,updated DESC,id DESC)',
        'CREATE INDEX IF NOT EXISTS st_due ON st_records(due,id) WHERE ended=0 AND due>0',
        "CREATE INDEX IF NOT EXISTS st_pending ON st_records(gate,updated DESC) WHERE gate='Pending'",
        'CREATE INDEX IF NOT EXISTS st_parents ON st_records(parent_id,entity)',
        "CREATE INDEX IF NOT EXISTS st_serial ON st_records((doc->'fields'->>'Serial number')) WHERE entity='ci'",
        "CREATE INDEX IF NOT EXISTS st_event_keys ON st_records((doc->'fields'->>'Message key')) WHERE entity='event' AND ended=0",
        "CREATE INDEX IF NOT EXISTS st_po ON st_records((doc->'fields'->>'Purchase order')) WHERE entity='invoice'",
        'CREATE TABLE IF NOT EXISTS st_edges(source text, relation text,target text,PRIMARY KEY(source,relation,target))',
        'CREATE INDEX IF NOT EXISTS st_targets ON st_edges(target,relation,source)',
        'CREATE TABLE IF NOT EXISTS st_stream(seq bigserial PRIMARY KEY,record text NOT NULL, revision int NOT NULL, topic text NOT NULL, at_ms bigint NOT NULL, UNIQUE(record,revision))',
        'CREATE TABLE IF NOT EXISTS st_commands(actor text,token text,signature text NOT NULL,result jsonb,PRIMARY KEY(actor,token))',
        'CREATE TABLE IF NOT EXISTS st_packages(slug text,revision int,doc jsonb NOT NULL,installed_at bigint NOT NULL,PRIMARY KEY(slug,revision))',
        "CREATE TABLE IF NOT EXISTS st_jobs(id text PRIMARY KEY,record text NOT NULL,run_at bigint NOT NULL,payload jsonb NOT NULL,attempts int DEFAULT 0,status text DEFAULT 'pending',message text)",
        "CREATE INDEX IF NOT EXISTS st_next_jobs ON st_jobs(run_at,id) WHERE status='pending'",
        "INSERT INTO st_migrations(id) VALUES ('2026-runtime-2')",
      ])
        await q(statement)
    }
    if (
      (
        await q(
          "INSERT INTO st_migrations(id) VALUES('file-audience-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    )
      await q('ALTER TABLE st_files ADD COLUMN IF NOT EXISTS internal boolean NOT NULL DEFAULT false')
    if (
      (
        await q(
          "INSERT INTO st_migrations(id) VALUES('participant-indexes-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      for (const statement of [
        "CREATE INDEX IF NOT EXISTS st_account_items ON st_records((doc->'fields'->>'Account'),entity,updated DESC) WHERE doc->'fields'->>'Account' IS NOT NULL",
        "CREATE INDEX IF NOT EXISTS st_supplier_items ON st_records((doc->'fields'->>'Supplier'),entity,updated DESC) WHERE doc->'fields'->>'Supplier' IS NOT NULL",
        "CREATE INDEX IF NOT EXISTS st_delegated_items ON st_records((doc->>'delegatedBy'),reporter,entity) WHERE doc->>'delegatedBy' IS NOT NULL",
        "CREATE INDEX IF NOT EXISTS st_assigned_visits ON st_records(assignee,entity,lifecycle,updated DESC) WHERE assignee<>''",
      ])
        await q(statement)
    }
    if (
      (
        await q(
          "INSERT INTO st_migrations(id) VALUES ('response-indexes-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      await q(
        "CREATE INDEX IF NOT EXISTS st_support_queue ON st_records(entity,assignee,((doc->'chat'->>'started')::bigint),id) WHERE doc ? 'chat' AND ended=0 AND doc->'chat'->>'finished' IS NULL",
      )
      await q(
        "CREATE INDEX IF NOT EXISTS st_chat_activity ON st_records(entity,updated DESC) WHERE doc ? 'chat'",
      )
      await q(
        "CREATE INDEX IF NOT EXISTS st_service_downtime ON st_records((doc->'fields'->>'Service'),updated DESC) WHERE entity='outage' AND lifecycle<>'Canceled'",
      )
      await q(
        "CREATE INDEX IF NOT EXISTS st_roster_team ON st_records(team,id) WHERE entity='rotation' AND ended=0",
      )
    }
    if (
      (
        await q(
          "INSERT INTO st_migrations(id) VALUES ('service-feedback-1') ON CONFLICT DO NOTHING RETURNING id",
        )
      ).length
    ) {
      await q(`CREATE TABLE st_ratings (
        record text PRIMARY KEY REFERENCES st_records(id), actor text NOT NULL,
        score integer CHECK (score BETWEEN 1 AND 5), topic text, at_ms bigint NOT NULL
      )`)
      await q(
        "CREATE INDEX st_equipment_holder ON st_records((doc->'fields'->>'Assigned to'),id) WHERE entity='asset' AND lifecycle='In use' AND ended=0",
      )
      await q('CREATE INDEX st_closed_personal ON st_records(reporter,ended DESC,id) WHERE ended>0')
    }
    if (
      (await q("INSERT INTO st_migrations(id) VALUES ('reading-1') ON CONFLICT DO NOTHING RETURNING id"))
        .length
    ) {
      await q(
        'CREATE TABLE st_reading(record text REFERENCES st_records(id), revision integer, actor text, at_ms bigint NOT NULL, PRIMARY KEY(record,revision,actor))',
      )
    }
  })
  return store
}
