# One Galactique installation per customer

Galactique’s public address is `https://galactique.org`. Use the [beta runbook](BETA.md) for the beta at beta.galactique.org. The steps below prepare a new **dedicated Linux Lightsail instance**. Each customer has their own DNS name, host, credentials, database, private network and backup set. The beta has exercised Docker, PostgreSQL, DNS and TLS. Test the customer's identity service and chosen OpenAI project in staging before enabling them.

## Topology

```text
Browser over HTTPS
    |
Caddy                             published ports 80 and 443
    |
Node application                  private port 4310
    |-- PostgreSQL 17             private network, persistent volume
    |-- OpenAI Responses API      outbound HTTPS when enabled
    |-- identity introspection    optional outbound HTTPS
    |-- personal mail            optional outbound IMAP and SMTP over TLS or HTTPS
    |
Periodic jobs and escalation checks in the same Node process

One-time migration container --> PostgreSQL as database owner
```

The [Compose file](../deploy/compose.yaml) mounts the runtime password separately from the migration password. Only the application gets the provider key. The runtime role has no direct identity updates or audit edits. A restricted database function verifies a local admin session before changing a browser-managed user and recording the action. Application permissions run in server code. The deployment assumes a trusted host administrator and container runtime. The database link uses the isolated local Docker network. There is no cross-host database encryption configuration here.

The browser runs the assets in `dist`. The server uses a PostgreSQL connection pool with serializable transactions and bounded retries. The [migration](../server/directory.ts) binds a database to a customer ID, issuer and audience. It refuses to convert a demo database. There is no role switcher or seeded sample data in a customer installation.

## Prepare the host

1. Use a clean Linux host with a static address and a public DNS name. Set matching DNS records, including any IPv6 record. Allow public HTTP and HTTPS. Restrict SSH to operator addresses and keep ports 4310 and 5432 closed. Check [Lightsail firewall rules](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-firewall-and-port-mappings-in-amazon-lightsail.html) in both address families.
2. Install Docker Engine with the Compose v2 plugin, Bash, OpenSSL, Python 3 and standard GNU utilities. Use a current Compose release with `up --wait`. Ensure there is capacity to build the frontend and store both a database and a second copy during a recovery drill. Size from measurements on the target workload.
3. Extract this release to a root-controlled directory such as `/opt/galactique`. Verify the archive checksum before executing scripts. Preserve executable bits. Use an isolated Docker machine to run `deploy/verify` before installation. That job starts a disposable stack with local commands, validates Caddy configuration and tests PostgreSQL HTTP writes and restore. It uses a random Compose project name and removes that project's volumes on exit.

## First installation

From the extracted release directory, substitute the customer's actual domain and a permanent lowercase tenant ID.

```sh
sudo deploy/setup north.example.org north
sudo deploy/galactique up
sudo deploy/galactique status
curl --fail https://north.example.org/health/ready
```

Setup silently prompts for a customer-specific OpenAI project key. It creates a private directory at `/etc/galactique` with a 0700 mode, two database passwords, configuration, provider secrets, a roster containing account bindings and passkey sign-in enabled by default. Existing configuration is left intact. A Mac Keychain item stays on the Mac. Keep customer keys out of source, shell arguments, images, logs, browser settings and chat.

If free-form AI is intentionally disabled, run `sudo deploy/setup north.example.org north --local-only` **instead of** the first command. Local commands still run inside the customer's permissions. To enable OpenAI later, install the customer credential as `openai` in the protected directory, remove the two local-only overrides in `settings` and run `sudo deploy/galactique up`. The default model is `gpt-5-mini`. A compatible replacement can be assigned with `GALACTIQUE_OPENAI_MODEL` in `settings`.

The private directory must stay inaccessible to other host users. Its mounted files are read-only and readable by the service UIDs inside the containers. Plain files on the host require disk protection and controlled backup access. Read [Docker's Compose secrets guide](https://docs.docker.com/compose/how-tos/use-secrets/). Rotate credentials using secure file replacement and a container recreation. Updating the PostgreSQL bootstrap password file alone does not rotate an existing database role.

Run `sudo deploy/enroll admin` on the trusted deployment host. Enter the independently verified email when prompted. Deliver the protected `/etc/galactique/admin.invite` file through an approved private channel. Remove the copy once used. It contains a single-use URL valid for 24 hours. Only an invited user should receive that link. Open it, enter the matching email, and create a passkey. Later visits use email and the passkey. One credential is registered per account. Sign-in requires device verification. The server stores the public credential and account binding.

To switch an existing local installation to passkeys, test on a staging copy first. Set `"passkeys": true` in the protected config, run `sudo deploy/galactique up`, then issue invitations for the initial administrator and roster accounts. Use **Reset passkey** in Users for existing browser-managed accounts. Key sign-in and recovery codes stop working. Retain the trusted operator path. For a lost roster credential, independently verify identity before running `sudo deploy/enroll admin --reset` with the correct account name. This revokes the old credential and sessions. A fresh invite replaces any outstanding one.

Existing key-based deployments and corporate identity provider configurations keep their sign-in method. Only non-hosted legacy installations support `GALACTIQUE_PASSKEYS=0` during initial setup. Keep provider credentials separate from user sign-in.

## People and permissions

Local workspace administrators can use **Users → Add user** to create internal accounts from the browser. The page handles permissions, passkey reset, suspension and reactivation. It also lists server-managed accounts as read-only. Use the host commands below for the bootstrap administrator, external accounts, delegation, gateway identities and other entries managed in the server roster.

```sh
sudo deploy/accounts add sam --role employee --group Operations
sudo deploy/accounts add jordan --role agent --group 'Service Desk' --models incident,task,request,request_item,catalog_task
sudo deploy/accounts add maya --role approver --group Infrastructure --models request,request_item,catalog_task
sudo deploy/accounts add riley --role developer --group Engineering --models incident,task,workplace
sudo deploy/galactique sync
```

After sync, run `sudo deploy/enroll sam` for each new roster account, substituting its account name. Verify recipients, share invitations privately and remove delivery copies. Legacy key mode creates a key file during account creation instead.

* An employee sees their own supported portal records and published public knowledge. Field visibility is defined in [the shared model](../shared/model.ts).
* Staff roles require explicit model keys, product duties or both. The grants combine. Private models also require the appropriate team. Assigned groups must use a name in the [team list](../shared/model.ts). Model keys appear in the [coverage ledger](COVERAGE.md).
* A developer can publish packages with a `dev-` ID using authorized models. Only the publisher or an administrator can publish the next revision. Private model restrictions still apply. Application definitions are shared metadata. Keep confidential business information in protected records.
* Approvers and administrators can decide on eligible records. Use `--approvals` to limit an approver or grant specific review powers to a staff member with access to those models. The requester, creator and recorded contributors to a gated record cannot approve it. Use a second individual for a review.
* Administrators have broad access. Limit the role to trusted operators. The initial directory contains one administrator. Add an independent reviewer before testing approval flows.

```sh
sudo deploy/accounts rotate jordan
sudo deploy/galactique sync
sudo deploy/accounts suspend jordan
sudo deploy/galactique sync
```

Sync is authoritative for the server roster. Omitted server-managed subjects become inactive. Browser-managed users and credentials are kept separately in PostgreSQL and survive sync. Rotating or removing a directory binding invalidates its sessions, passkey and invitations. Keep at least one administrator. An account and subject identify the same person permanently. To reinstate a suspended person, put the archived subject entry back into the roster, rotate its key and sync. Never assign old identifiers to someone else. Edit roles and groups in `directory.json` with a privileged editor and preserve the file mode for the container. Reload the browser after a policy change.

Each sync records additions, permission changes, departures and returns under the account name. **Users → Account activity** can filter these by event. Repeating an unchanged roster adds no new account lifecycle event. Old sessions stay invalid after a return. Reusing an account for another subject is rejected.

Browser-managed internal users can save a recovery code after confirming the current key in My account. Codes expire after 90 days. Only a digest is stored. A replacement, successful recovery or administrator change invalidates the prior code. The runtime role has no general table grant for recovery codes. Deployment must run the normal migration to install the restricted function before serving the new release. Use the existing host procedure for server-managed keys.

### Product duties and external participants

For the customer directory, `--duties` is a comma-separated list of [product responsibilities](../shared/participation.ts). The following assumes the account `sam` already exists. The same HR specialist can handle workplace work and use their personal help center. A field technician can only open visits assigned to them. A grant to the raw `visit` model gives broader staff privileges, so omit it for a technician.

```sh
sudo deploy/accounts add taylor --role agent --group 'People Ops' --duties people_ops,workplace
sudo deploy/accounts add kai --role agent --group 'Field Services' --duties technician
sudo deploy/accounts add harper --role agent --group 'Field Services' --duties dispatcher
sudo deploy/accounts add morgan --role employee --group Operations --delegate sam:catalog,incident,workplace,hr
sudo deploy/accounts add robin --role agent --group Finance --duties buyer --approvals purchase,supplier_update
sudo deploy/accounts add sasha --role agent --group Finance --duties payables
sudo deploy/accounts add jordan.sales --role agent --group Sales --duties sales
sudo deploy/accounts add sales.review --role approver --group Sales --duties sales --approvals quote
sudo deploy/accounts add nina --role agent --group 'Customer Care' --duties customer_support
sudo deploy/accounts add reese --role agent --group 'Service Desk' --duties service_desk,operations,customer_support
sudo deploy/accounts add chris --role agent --group Security --duties compliance
sudo deploy/accounts add alexis --role agent --group 'Business Apps' --duties portfolio
sudo deploy/accounts add portfolio.review --role approver --group 'Business Apps' --duties portfolio --approvals demand
sudo deploy/accounts add ellis --role agent --group Operations --duties assets
sudo deploy/accounts add casey --role agent --group Operations --duties sustainability
sudo deploy/galactique sync
```

Create an account in Sales and move it to Active. For supplier access create a supplier in Procurement, move it to Review and obtain independent approval. Replace the illustrative identifiers below with those **active record IDs** from this installation. An external group is a display label. The ID, membership type and record relationship decide access. A personal consumer has no organization. Use separate identities for employees and outside participants.

```sh
sudo deploy/accounts add cameron --role external --group Northwind --kind contact --organization ACC1000005 --purchasing
sudo deploy/accounts add avery --role external --group Northwind --kind customer_admin --organization ACC1000005
sudo deploy/accounts add jules --role external --group Personal --kind consumer
sudo deploy/accounts add grace --role external --group Alpine --kind supplier --organization SUP1000008
sudo deploy/galactique sync
```

Sync rejects mismatched organizations, inactive references, missing delegation targets and mixed privileges. Remove external entries when retiring their organization. An inactive organization immediately blocks portal requests. A role, team, model or participant profile change ends local cookie sessions and removes saved agent threads for that account. Rotate or suspend a credential separately to revoke bearer access. Suspension through the CLI also removes grants to act for that person. The [participant guide](PARTICIPATION.md) covers authority and limitations.

### Corporate authentication option

The provided Caddy configuration supports direct workspace sign-in. Corporate browser sign-in requires a separate trusted identity gateway. Plan this **before** binding the database. Set the true issuer and audience in `config.json`, add the object below, install the introspection client secret in `introspection` and use the provider's exact subject identifiers in `directory.json`. Remove digest fields and local delivery keys. Pair this with a gateway that authenticates the user, strips caller-supplied authorization headers, injects that user's bearer token and prevents bypass. Configure MFA, logout and session revocation there.

```json
{
  "introspection": {
    "endpoint": "https://identity.example.org/oauth/introspect",
    "client": "north-service",
    "clients": ["north-gateway"]
  }
}
```

This adapter checks active status, expiry, issuer, audience, allowed client, subject and the `galactique` scope. It requires the provider to return these fields and a Bearer token type. Confirm the exact contract against the provider and [RFC 7662](https://www.rfc-editor.org/rfc/rfc7662.html). Test an expired, revoked and wrong-audience token. The adapter disables workspace key sign-in. It does not implement an OAuth browser redirect or provision provider accounts.

## Optional personal mail

On a dedicated installation with browser sessions, [configure the Mail client](MAIL.md#install-on-a-dedicated-workspace) to use a company-operated IMAP and SMTP service or delegated cloud access. Mount the optional configuration only on the application. Outbound mail connections are separate from the public HTTPS listener. The public demo has no live mail service.

## Operating checks

* `GET /health/live` is a process check. `GET /health/ready` checks database binding and an active administrator. Neither tests external providers. Use external uptime alerts. Compose health status alone will not recover every unhealthy application.
* Open **Platform studio → Server & AI** to check job failures, timer heartbeats, recent agent activity and hourly usage. Pause outbound requests there. Existing calls may finish. Pending OpenAI proposals are blocked while paused. The local command path stays available. Check provider billing and policy before enabling production data.
* **Agent studio → Monthly costs** shows [per-installation token totals](enterprise/CHECKS.md#estimate-an-installations-cost). The additive table `galactique_model_usage` stores model and UTC month totals from the upgrade onward. No user identifiers or prompt text are stored in this table. Include it in backups. The hourly cleanup keeps these aggregates when deleting old threads.
* Use `sudo deploy/galactique logs` for recent app and proxy logs. Application log entries contain a request ID, area, method, status and duration. Correlate the ID with the `X-Request-ID` header. Export logs to approved storage and configure alert thresholds for job lag, server errors, disk capacity, certificate renewal and failed backups.
* The application checks timers and escalations every 30 seconds. Database claims limit duplicate runs. Cleanup runs hourly, retaining idle conversations for about 30 days, request replay keys for seven days and quota buckets for about 48 hours. Other records, audit data, files, revisions and deliveries need an agreed retention policy. Conversations and backups may contain sensitive data.

## Backup, recovery and upgrades

```sh
backup=$(sudo deploy/galactique backup)
sudo deploy/galactique drill "$backup"
```

Backup produces a private PostgreSQL custom-format dump under `/var/backups/galactique`. Drill restores it to a randomly named temporary database, checks the binding, administrator and current record revisions, reports row counts and removes that scratch database. This runs on the same machine. Encrypt and copy dumps and configuration to separately controlled storage. Schedule backups, verify their age and practice a full restore on a replacement host. Choose recovery objectives with the customer. The [PostgreSQL dump guidance](https://www.postgresql.org/docs/current/backup-dump.html) and [Lightsail snapshots](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-configuring-automatic-snapshots.html) describe complementary recovery options.

For disaster recovery, prepare an **empty, isolated** replacement host with the matching release and protected configuration. Keep public access off. Run the following there using the verified backup. Use the same customer ID, issuer and audience as the backup. Run from a privileged shell that can read the dump.

```sh
cd /opt/galactique
export GALACTIQUE_HOME=/etc/galactique
sudo env GALACTIQUE_HOME="$GALACTIQUE_HOME" docker compose --env-file "$GALACTIQUE_HOME/settings" -f deploy/compose.yaml up -d --wait db
sudo env GALACTIQUE_HOME="$GALACTIQUE_HOME" docker compose --env-file "$GALACTIQUE_HOME/settings" -f deploy/compose.yaml exec -T db pg_restore --single-transaction --no-owner --no-acl -U postgres -d galactique < /secure/customer.dump
sudo env GALACTIQUE_HOME="$GALACTIQUE_HOME" docker compose --env-file "$GALACTIQUE_HOME/settings" -f deploy/compose.yaml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d galactique -c 'DELETE FROM galactique_sessions'
sudo deploy/galactique up
```

Verify the restored directory, row counts, attachments, access controls, active jobs and feed positions. Reconcile external effects before enabling deliveries or routing traffic. Ensure only one instance can accept customer writes. Document actual elapsed time and missing transactions.

**Current beta schema.** This checkout requires `managed-5`. The owner migration upgrades matching `managed-1`, `managed-2`, `managed-3` and `managed-4` deployments and refreshes runtime grants. Back up and restore-test the dedicated database first. The upgrade includes staging history, isolated incident replay and writer receipts, calendar policies, staffing, hiring, time exports, expenses and receipt bytes, sales, journals, an internal attachment flag and the [Company workspace](enterprise/COMPANY.md). Keep `galactique_company_cases`, `galactique_company_links`, `galactique_company_actions` and `galactique_company_files` together with the source records, journals and directory in backups. The runtime may update current case state. Request receipts, references and file bytes are append-only under the runtime role. Visibility expiry does not erase bytes, including from backups. Include these tables in the backup and restrict access to exports. The schema stores application statements, offers and employee evidence. Keep the existing binaries away from the upgraded database. The portable practice company is isolated and has no managed setup endpoint. The existing beta was upgraded on December 14, 2026. See [verification](STATUS.md).

Version 0.5 retains the `managed-2` contract. Run the migration to add indexes for the chat queue, activity, service outages and on-call coverage. Schedule a maintenance window for these index builds. The new [product workflows](WORKFLOWS.md) store specialist revisions, availability and annual plans in the existing configuration store. Back up the entire database to preserve them.

The 0.4 migration upgrades a matching `managed-1` deployment to `managed-2`, adds a profile column with an empty default and builds relationship indexes. Existing staff retain their model grants until changed. Budget for index creation on large installations. Earlier agent threads may no longer match the permission scope. Keep old binaries off the upgraded database. For an upgrade, back up and drill first, review dependency and configuration changes, then run `deploy/galactique up` from the new release. It builds before stopping the old application, migrates with the owner and recreates the runtime and proxy. Expect downtime. A failed migration can leave the application stopped. Keep the prior release and a known-good restore point available. Test rollback on an isolated replacement. Never remove a customer database volume to attempt an upgrade.

## Production decision

Run the [acceptance checklist](STATUS.md) with a real staging tenant. This design has a single host and a single database. It does not establish high availability, a recovery guarantee, compliance or capacity for a particular workload.
