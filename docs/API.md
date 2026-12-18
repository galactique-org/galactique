# Galactique API

## Customer mode

Use HTTPS on the configured origin. The application ignores role and persona headers. Hosted accounts and new managed installations use passkeys. `X-Galactique-Login: passkey` on a 401 selects the email form. POST same-origin JSON to `/api/passkeys/options` with `email` and, for registration only, `invite` from the private URL fragment. Request a discoverable WebAuthn credential with user verification. Send `challenge`, the browser’s `response` and the same optional `invite` to `/api/passkeys/finish`. A challenge expires in five minutes and is consumed even on failed verification. Successful verification sets a host-only, Secure, HttpOnly, SameSite=Strict cookie. Sign out at `/api/session/end`. Key login, human bearer keys and recovery codes are disabled in passkey mode.

For legacy key-based deployments only, send an individual bearer credential or use `POST /api/session` with `{"key":"<workspace credential>"}` to set a secure, HTTP-only, same-site cookie. Cookie writes require the configured origin. `POST /api/session/end` accepts an empty JSON object. Sessions expire after eight hours. Provider introspection mode requires an access token from the corporate gateway and disables local sign-in.

Use an `Idempotency-Key` of 12–100 letters, digits, underscores or hyphens on a record or catalog create. An identical retry by the same actor returns the current authorized record. A different request at the same key produces a conflict. Keys are retained for at least seven days. Preserve body field order across retries.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | /health/live | Process liveness |
| GET | /health/ready | Database binding and active administrator |
| GET | /api/operations | Administrator view of worker heartbeats, job failure counts, agent configuration, recent actions and rolling process counters |
| POST | /api/operations/agent | Administrator pauses or resumes OpenAI using `{"enabled":false}` or `{"enabled":true}` |
| POST | /api/session/end-others | End other local sessions for the current account. Requires a session cookie and an empty JSON object. |
| GET | /api/users | Local admin session only. Each account includes `assignments`, a map of open record counts by model. Suspended users retain their assignments. |
| POST | /api/users | Local admin session only. Send `account`, `action` and `revision`. Create uses revision 0. Create and update require a profile. In passkey mode create, reset and reactivate require `email` and return a one-time `invitation`. Legacy installations return a key. |
| GET | /api/users/activity | Local admin session only. Newest first. Filter with `q` and `verb`, page with `before` and `limit`. |

The hosted beta accepts same-origin JSON at `POST /api/instance-request` with `company`, `slug`, `email` and `purpose`. Valid repeated submissions return the same generic receipt. Throttled requests receive 429. The retired shared trial endpoints return 410. See [company hosting](HOSTING.md).

The operator origin has a separate owner session. Each origin verifies its own challenge. The owner signs in with email and a passkey. Owner sessions expire after 30 minutes. Only a separate worker credential can access the jobs API. A successful provision claim includes the approved contact email for the first invitation. `GET /api/hosting` lists pending requests, installations, costs and recent events. Decisions use `POST /api/hosting` with `id`, `version`, `action` and the selected address label. Approval requires verification and the current base estimate in cents. Cost entries instead provide a UTC month and separate integer amounts in cents. Refresh on a stale version. Only the deployment worker uses `/api/jobs` to list approved operations, claim a version and report a result. These endpoints never return customer credentials. They are unavailable on company installations.

Activity search matches literal text in the actor or affected account, ignoring case. Filter by `REGISTER_PASSKEY`, `LOGIN`, `LOGOUT`, `END_OTHERS`, `CREATE`, `UPDATE`, `SUSPEND`, `REACTIVATE` or `RESET`. Use the last event's string `id` as the exclusive `before` cursor and set `limit` from 1 to 100 (default 100). A successful explicit sign-out is logged once. Expiry does not generate a sign-out event.

Use `GET /api/query?status=open&owner=example.user` to list a person's open assignments. To transfer records, send an array such as `[{"id":"INC1000001","version":3,"patch":{"owner":"desk.agent"}}]` to `POST /api/batch`. Each record must still have the supplied version and accept the new assignee. A failure rolls back the whole batch.

## Beta impersonation

Only the internal test workspace enables the hosted impersonation API. Public demo role changes run entirely in the tab. Older beta credentials and sessions cannot access the internal API. The hosting owner grants tester access through one-time invitations. The server checks eligibility during enrollment, sign-in and subsequent requests. Company deployments use separate identities. An administrator with a current local session sees `canImpersonate` in the workspace. `GET /api/impersonation` lists active non-admin accounts. `POST /api/impersonation` accepts `{"account":"demo.sam"}` and returns a tab selector called `id`. The same administrator cookie is required throughout. The target’s credentials and browser sessions are unchanged.

The client sends the selector in `X-Galactique-Impersonation` and uses `/api/acting/` in place of `/api/` for the tab’s workflow requests. Both are required together. The workspace returns the effective user and `impersonatedBy`. Directory administration, operations, recovery, session management and further switches are blocked through this path. Use `POST /api/impersonation/end` with the returned `id` in a JSON object on the original administrator session to return. A stale selector cannot run a command as the administrator.

The account activity filters `IMPERSONATE` and `END_IMPERSONATION` show starts and stops. Filter by `ACTING` to see both along with impersonated reads and writes. Receipts store the selected account in `actor` and the initiating account in `administrator`. Search matches either. Routine reads are omitted from the default activity list.

## Enterprise workflows in the hosted beta and portable build

These routes are available in the `managed-5` beta and the portable application's internal router. Use synthetic data in an isolated workspace. All require internal accounts. In customer mode use the normal authenticated session. The portable file runs the same handlers locally and does not listen on a network port.

Each resource below supports GET for review and POST with a JSON command. Use the resource's own version, reference or event token where specified. The generic record-create idempotency header is specific to record and catalog creation. After a conflict, read the new state and compare the proposed change again. Examples in the linked tests run against disposable databases.

| Resource under `/api/` | Read scope and commands | Reproducible example |
| --- | --- | --- |
| `company` | GET lists workflows and available creation forms. Use `?kind=production&code=DOCK-1` to read the current revision, scoped rows and allowed actions. POST a command with `kind`, `code`, `version`, `token` (UUID), `action` and `values` (strings). Start at version 0 with action `start`. Identical retries return the original revision. Changed commands need a new token. | [Company workspace](enterprise/COMPANY.md) |
| `mail` | POST on an enabled dedicated installation with a same-origin internal browser session. See [connection and mail commands](MAIL.md#connection-and-mail-commands). Impersonation and bearer calls are excluded. | [Mail tests](../tests/mail.test.ts) |
| `company?team=1&kind=channels&code=DOCK` | GET projects one visible channel or mailbox for [Team space](enterprise/TEAM.md). Use `mail` for folders. POST to `company?team=1` with the same command envelope as `company`. The [actions](../server/company/team.ts) include `react`, `worksheet` (stringified cell map and base revision), `sheet` (budget rows and base), and optional schema-checked `rich` JSON alongside page text. Meetings use optional paired UTC `startTime` and `endTime` (HH:mm). `editMeeting` needs the current `meetingVersion` as its base. Read again on conflict. | [Team examples](../tests/team.test.ts) |
| `company/inbox?page=0` | GET reads available follow-ups across a page of 40 recent candidate records. Advance the zero-based page while `more` is true, including after an empty filtered page. | [Review routing](../tests/company-people.test.ts) |
| `company/import` | Administrator POST with `{source,kind,rows:[{code,values}]}` previews up to 100 creations inside a rollback. Repeat the same body with the returned `signature` to apply atomically. An existing source and code can only match the original importer and payload. | [CSV onboarding](../tests/company-import.test.ts) |
| `staging` | Administrators can `begin`, submit each `page`, `verify`, `select` and `restore`. Read a verified package at `staging/{id}`. Only the comparison pointer changes when selecting. | [Verified package](../tests/staging.test.ts) |
| `handoff?run={id}` | Administrators can `open` two copies of a verified package. POST to `handoff` with `run` in the body to `send`, `sync` or `switch`. Add `&after=0` to the read for up to 100 events with delivery evidence. Advance using the last event sequence. | [Writer change and handback](../tests/handoff.test.ts) |
| `service-calendar` | Administrators read and publish a versioned calendar using `version` and `calendar`. A null calendar selects continuous service. Existing clocks retain their policy. | [Hours and holds](../tests/service-calendar.test.ts) |
| `staffing` | Worker and People Ops views include assignment and leave history. Manager decisions follow the worker. Transfers require planned item versions and manager approvals. | [Transfer](../tests/staffing.test.ts) |
| `hiring` | Use the requisition version for management commands and the caller's application revision for `withdraw` and `accept`. The `start` command registers an accepted hire and starts onboarding together. | [Recruitment](../tests/hiring.test.ts) |
| `timekeeping?period=YYYY-MM` | Workers review shifts, request coverage and submit completed blocks. Managers approve or return. Only People Ops and administrators can create an immutable `batch` from a reviewed period and signature. The period selects exports by UTC start month. | [Working time](../tests/timekeeping.test.ts) |
| `expenses` | A book owner can `enroll` a worker or enter a `charge`. Submitters attach Base64 receipt bytes. Reviewers can read `expenses?receipt={id}` within scope. After manager approval, `post` creates a journal awaiting an independent controller decision. | [Expense and payment evidence](../tests/expenses.test.ts) |
| `revenue` | Sales can read open leads and customer affiliations, `convert` leads and `capture` forecasts. Select `?month=YYYY-MM` or `?capture={id}` to compare. Administrators manage quotas. | [Sales](../tests/revenue.test.ts) |
| `ledger?book={code}&period=YYYY-MM` | Assigned preparers create balanced journals, `bill` customers and propose linked reversals. The controller can `decide` and `close`. Posted amounts in statements are integer minor units encoded as strings. Command amounts are decimal strings in the book currency. | [Customer balances and subscription terms](../tests/receivables.test.ts) |

For migration files, the [event schemas](../shared/handoff.ts) define the allowed changes. A `send` command includes `format` set to `galactique-deltas-1`, the verified run ID and an ordered `events` array. Use the current writer and epoch, supply a unique stable token per event and start at `head + 1`. A retry must match the original event exactly. Use `sync` with `epoch` and `through` to deliver at most 100 changes at a time. Use the reviewed `checkpoint` and `epoch` when switching. Both copies stay isolated from production routing. See [practice scenarios](enterprise/PRACTICE.md) for the role sequence and limits.

## Equipment and service feedback

These routes require an internal account. The workspace includes counts of pending actions under `outstanding.equipment` and `outstanding.feedback`. Both lists accept a zero-based `offset` and return `rows` and `more`. Use the current record version on every write. On a 409 conflict, reload before deciding whether to retry.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | /api/equipment | Up to 20 devices in use by this holder. Asset staff can add `view=audit` for all holders. Use `q` for a device or holder and `status` for Unrequested, Pending, Confirmed, Missing or Reviewed. |
| POST | /api/equipment | Send `id`, `version` and `action`. Asset staff can `request` confirmation for a serialized device with an active internal holder. Only that holder may `confirm` or report `missing`. Staff must include a nonempty `note` with `review` to resolve a discrepancy. Returns `id`, `version` and `status`. |
| GET | /api/service-feedback | Up to 10 eligible completions from the last 90 days. Staff see additional `results` by authorized service, with response counts, average, scores of 1 or 2 and topic counts over the last 90 days. |
| POST | /api/service-feedback | Send `id`, `version` and either `skip: true` or an integer `score` from 1 to 5 with an optional `topic` of Speed, Communication, Ease of use or Quality of resolution. Either choice is final and recorded against the requester. Skips are excluded from reports. |

Survey eligibility covers `incident`, `request`, `workplace`, `hr_case`, `reservation`, `legal`, `privacy` and `safety`. Canceled and rejected work is excluded.

## Agent

| Method | Path | Behavior |
| --- | --- | --- |
| GET | /api/agent | Provider configuration and 30 recent conversations scoped to the current user |
| POST | /api/agent | Start with `{"prompt":"Show my requests","local":true}`. Omit local for the configured model. Optional context is a record ID. |
| GET | /api/agent/:id | Reopen a conversation by UUID |
| POST | /api/agent/:id | Continue with prompt and version, or submit only `{"action":"apply","version":1}` or `{"action":"dismiss","version":1}` |

A conversation holds up to 20 prompts of 4,000 characters. Each response records its provider, lookups, sources, status and optional proposal. The [OpenAI Responses adapter](../server/openai.ts) uses a [function tool](https://developers.openai.com/api/docs/guides/function-calling) for scoped reads and structured output for proposed actions. It allows up to six rounds. Rate limits are 30 model turns per account and 300 per installation per UTC hour. A turn may include multiple provider calls. Customer mode allows four in-flight provider turns per process.

A proposal includes up to six steps and expires after 15 minutes. The server executes a preview inside a savepoint, reads the visible record changes and rolls back. Database sequences can skip values. It revalidates permissions, versions and configuration on confirmation. Server-generated IDs are final only after commit. A proposal can cover record creation, updates, catalog orders, playbook starts, package publishing, new models or flows, exception actions, inventory movements and reconciliation subject to permissions. Administrators can pause new OpenAI proposals and application of pending ones. Provider credentials, approvals and arbitrary network requests are unavailable as tools.

The [workflow guide](WORKFLOWS.md#api-quick-reference) describes support chat, availability, operations, planning, reporting, decision summaries, access analysis and specialist administration. The same customer-mode session and write requirements apply. A new conversation may specify a specialist ID and revision. A specialist can narrow the proposal types and lookups available within the user's permissions. A draft demand for an application requires a version check and a review before creation.

## Recurring automations

Use an internal account. The [walkthrough](AUTOMATIONS.md) covers supported outcomes and role differences. An event rule is a validated data structure. The server checks authorization again for each request.

| Method and path | Result |
| --- | --- |
| GET `/api/capabilities?q=incident` | Record types the caller can work on, including fields, states, review gates, matching events and record API paths. Optional search up to 100 characters. Metadata grants no additional access. |
| GET `/api/automations/catalog` | Six trigger keys, filters, teams, priorities, actions, limits and examples. Internal employees can propose rules even without access to the underlying records. |
| POST `/api/agent` | Supply `prompt`, `local:true` and `automation:{}`. Use `automation.draft` for an edited rule. The last message contains a question or a proposed `automation` with an empty execution plan. Continue on `/api/agent/:id` with the current thread version. |
| GET `/api/automations` | The author's rules. Administrators also see submitted, returned and published items and the latest 80 run receipts. |
| GET `/api/automations/:id/versions` | Administrator view of published snapshots, newest first. |
| POST `/api/automations` | Send a UUID `id`, current `version` (zero for a new rule), `action` and the parameters below. A successful mutation returns the updated rule and increments its version. |

Example test request for a new rule follows. Generate a different UUID for each new rule.

```json
{
  "action": "test",
  "id": "cb85f4ff-7939-4933-a6ca-32c8246f9401",
  "version": 0,
  "spec": {
    "name": "Check customer impact",
    "event": "incident.created",
    "priority": 1,
    "amount": null,
    "comparison": "over",
    "route": "Infrastructure",
    "tasks": [{"team": "Service Desk", "title": "Check customer impact"}],
    "notice": ""
  }
}
```

- `save` stores the author's private `spec`. `test` returns `cases`, `warnings`, `executed` and a consistency `stamp` without saving the rule. Administrators run isolated example events inside a database savepoint. Other users receive simulated outputs.
- `submit` sends the tested `spec` and `stamp` for review. An administrator can `return` a submission with a nonempty `reason` of up to 300 characters.
- `activate` requires an administrator, the exact `spec` and the administrator's test stamp. The server repeats the test. A changed submission, stale stamp or overlapping assignment can produce a 409. Read the current rule, resolve conflicts and test again. `pause` needs only the administrator, action, ID and current version. A later activation creates a new published revision.
- Priority 0 means any priority. Financial totals use USD with up to two decimals and `over` or `at least`. Use null for no threshold. An empty route keeps the current team. An empty notice skips the activity message. At least one action is required. [Rule schema](../server/automation-draft.ts) and [event execution](../server/automations.ts) define the supported combinations.

The offline CLI uses the built-in catalog and synthetic examples. It requires no workspace credential. The preview accepts a description or a JSON object with `prompt` and optional `draft` on standard input. It exits with status 1 when no complete rule can be proposed.

```sh
node scripts/automations.ts inventory incident
node scripts/automations.ts catalog
echo 'When a critical incident is opened, route it to Infrastructure.' | node scripts/automations.ts preview
```

The read-only MCP bridge also lists `work_capabilities` (optional `q`), `automation_catalog` (no arguments) and `preview_automation` (required `prompt`). The bridge checks its workspace account. The last two tools use the local build's definitions and never read company records or publish changes. Use the workspace catalog and test endpoint to check the installed version before publication.

## Workspace operations

All paths here are under `/api/`. The client must recheck the current record and account after a conflict.

| Method and path | Contract |
| --- | --- |
| POST `recovery/enroll` | Legacy mode only. Same-origin local session, current `key`. Returns `code` once. Limited to active browser-managed internal users below administrator. |
| POST `recovery/redeem` | Legacy mode only. Same-origin browser sends `account` and `code`. Returns a new `key` once, terminates previous sessions and consumes the code. |
| GET `users/activity` | Local administrators can filter new events with `verb` values JOIN, MOVE, LEAVE, RETURN, ENROLL and RECOVER. Directory removals and access changes invalidate sessions. |
| GET `procedures` | Up to 100 most recently updated task transfers involving this user. Task approvers can review all. GET `procedures/:task` proposes the least loaded eligible agent in the assignment group. |
| POST `procedures` | Send `action` equal to `propose`, one to ten unique task numbers in `tasks` and the target account in `to`. An optional `suggestedVersion` rechecks the recommendation for a single task. Later actions use `id`, `revision` and `action` equal to approve, run, cancel or undo. Operations are atomic. |
| GET `protected/:record` | Staff access and creator ownership are required to retrieve an existing envelope. An empty result has version zero. |
| POST `protected/:record` | Use [the client implementation](../shared/sealed.ts) to construct `doc` with version, payload, unlock, backup and proof. Updates require the decrypted previous token in `previous`. Never send encryption keys. The server stores the ciphertext and a proof hash. |
| GET `library?q=term` | Internal audience-filtered search across titles and bodies of imported articles. Portal access is denied. |
| POST `library` | Administrator supplies the entire snapshot with current `version` (zero initially), `source` and up to 50 `pages`. An empty array withdraws all articles. Review the permissions in the originating system first. |
| GET `sample-template` | Administrator only. Returns the capped aggregate sample for [sandbox initialization](WORKFLOWS.md#build-in-an-isolated-sandbox). |

In **Learning and updates**, clear search and use **Sync external articles** for an administrator preview. Paste only the pages array. The equivalent HTTP request body is shown below. The client supplies the source permissions. Removing or changing a source article requires publishing a new full snapshot.

```json
{
  "version": 0,
  "source": "Operations handbook",
  "pages": [
    {
      "id": "handoff-1",
      "title": "Shift handoff",
      "body": "Review overdue assignments before ending a shift.",
      "link": "https://example.org/operations/handoff",
      "audience": "Service Desk"
    }
  ]
}
```

Use `Everyone` for all internal users, `Staff` for nonemployee staff roles or the exact team name. Serve only approved, synthetic examples in beta. A changed version returns a conflict. No background polling or remote authorization is configured.

## Product participants

Customer mode derives duties, approvals, delegations and external membership from the synchronized directory. `GET /api/workspace` returns the caller profile, allowed fields, directory and counts. `GET /api/query?queue=approvals` returns pending decisions the actor may take. For staff, `approval=Pending` is a status filter that also includes work requiring a different reviewer. `queue=personal` includes requests for the actor and their authorized delegated submissions.

* On `POST /api/orders` use optional `requestedFor`. On the incident, workplace and reservation create routes use `requester`. A matching per-person, per-service grant is required for delegated self-service. The server records the submitter in `openedBy`.
* Use `fields.Employee` on HR intake to specify the subject. The inquiring employee remains the recipient. The subject field is staff-only on read.
* Portal contacts and consumers can create `records/case` using a title, description and optional `fields.Product`. Identity, organization and channel come from the server. To address a quote, sales uses the authorized buyer as `requester`. An order created with the accepted quote as its parent inherits terms and buyer.
* A supplier can create `records/supplier_update` with a title and new `Contact`, `Email` or `Country` in `fields`. The server selects the company and snapshots its revision. Only a reviewer with supplier management rights can apply the changes. A stale request must be rejected and resubmitted.

Send a single response to `PATCH /api/records/:id`, for example `{"version":4,"participate":"reply","note":"The issue started at 10am"}`. The version is mandatory. Unsupported fields, stale versions and unavailable actions fail. Read the latest record after a conflict.

| Participant | Response keys and inputs |
| --- | --- |
| Customer | `reply` with note, `accept`, `decline` with note requesting more work |
| Named buyer | `acceptQuote`, `declineQuote` with note |
| Caller or HR recipient | `reply` with note. A resolved incident permits `confirmFix` or `reopen` with note. |
| Occupant | `checkin` or `release` on a booked reservation |
| Assigned technician | `travel`, `arrive`, then `finish` with note, positive numeric `hours` up to 24 and optional `parts` |
| Supplier | `acknowledge` a released order, `invoice` with `reference` after receipt. The server calculates the amount and returns the invoice ID on the purchase. |

The agent may propose reply, travel, arrival, completion, check-in and order acknowledgement. Other participant decisions stay in the record UI or authenticated API. The action list and scope rules are in [shared participation](../shared/participation.ts). See [examples](PARTICIPATION.md).

## Local examples

Use the Node build at `http://127.0.0.1:4310/api`. All writes require JSON. In the default demo the header `X-Persona` selects a fixture by name. The default is Alex Morgan, the local administrator. In configured mode send `Authorization: Bearer <workspace-key>` or use the session cookie. The server chooses the identity and namespace from the key. See [setup](../README.md).

## Example incident

```sh
curl 'http://127.0.0.1:4310/api/records/incident' \
  -H 'Content-Type: application/json' \
  -d '{"title":"Sign-in interrupted","fields":{"Impact":"Enterprise","Urgency":"Immediate"}}'
```

Use the response's actual ID and version in later calls. Replace INC1010001 if a different number was allocated.

```sh
curl -X PATCH 'http://127.0.0.1:4310/api/records/INC1010001' \
  -H 'Content-Type: application/json' \
  -d '{"version":1,"to":"In progress","note":"Assigned to the on-call team"}'

curl 'http://127.0.0.1:4310/api/records/INC1010001/history'
```

## Routes

| Method | Path under /api | Result or body |
| --- | --- | --- |
| GET | /workspace | 16 most recent visible records, model definitions, queue counts, current user, settings and up to 80 events. Admins also see flow definitions. |
| GET | /tables | Model definitions with field names, types, states, choices and reference targets |
| GET | /records | Filter by table, state, owner, group, priority, parent and free text q. Returns a page ordered by most recent edit. Default 50, maximum 250. |
| GET | /records/:id | Visible record |
| GET | /records/:id/history | Visible activity plus saved versions for staff |
| GET | /transitions?table=incident&days=30 | Counts, cumulative duration in milliseconds and up to 25 example IDs per state transition. The period accepts 1 to 365 days. |
| GET | /files/:id | Attachment bytes for a visible record |
| GET | /logs | Latest 2,000 activity entries, admin only |
| POST | /records/:table | Create a record using the table key. Requires title and any required custom fields. |
| PATCH | /records/:id | Version, one operation and an optional note |
| POST | /records/:id/files | File name in name and base64 bytes in data, up to 2 MB |
| POST | /orders | Catalog name, quantity from 1 to 20, option and details |
| POST | /reconcile | Serial, title, source and fields, admin only |
| POST | /batch | Array of id, version and patch objects, up to 250 changes |
| POST | /import | Array of table and data objects, up to 250 creates, admin only |
| POST | /tables | Create or extend a custom schema, admin only |
| POST | /flows | Save a flow, admin only |
| POST | /package | Atomically install new custom tables and flow definitions, admin only |
| POST | /preferences | Favorites, read cursor and saved views for the active user |
| POST | /assist/:id | Request a summary from the explicitly configured local model |

Record titles, dates and custom field values are strings. Priority is numeric, with 1 critical and 4 low. The [TypeScript types](../shared/model.ts) define Draft, Item, Schema, Flow and Settings. Clients cannot write the state, version or timestamps through a field patch.

For PATCH send the latest integer version. Choose one of the following operations.

- `{"version":2,"patch":{"owner":"Maya Chen","priority":2}}` edits fields.
- `{"version":3,"note":"Investigating","internal":true}` adds a work note.
- `{"version":4,"to":"Resolved","note":"Access restored"}` requests a transition.
- `{"version":1,"decision":"Approved"}` approves pending work. Rejection requires a reason in note.
- `{"version":1,"cancel":true,"note":"Duplicate request"}` requests cancellation.

A version conflict returns HTTP 409. Fetch the record and reconcile changes before retrying. Missing or hidden records return 404. A permission failure returns 403. Validation failures return 422. Errors have a string error field.

## Configuration item reconciliation

```json
{
  "serial": "GW-538",
  "source": "Inventory",
  "title": "VPN gateway – West",
  "fields": { "Location": "San Jose", "Class": "Network device" }
}
```

Each serial matches one item. Discovery takes precedence over Inventory, which takes precedence over Manual. The API records provenance for each attribute supplied through this endpoint and allows lower-priority replacements after seven days. Direct record edits do not establish provenance. The response includes ignored attribute names.

## Configuration package

Use Platform studio to export JSON and install it into another local instance. The package references built-in types by key. Definitions can be versioned in Git. Installation rejects existing model keys, missing or circular model references and conflicting flow identities. It does not migrate records, users, files, or secrets.

```json
{
  "tables": [
    {
      "key": "equipment_loans",
      "prefix": "LOAN",
      "label": "Equipment loans",
      "group": "Operations",
      "fields": [{"label":"Equipment code","type":"text","required":true}],
      "states": ["New", "Review", "Approved", "Completed"],
      "gate": "Review",
      "sla": 48
    }
  ],
  "flows": [
    {
      "name": "Route equipment loans",
      "table": "equipment_loans",
      "when": "created",
      "condition": "",
      "equals": "",
      "actions": [{"kind":"route","value":"Infrastructure"}],
      "active": true
    }
  ]
}
```

Triggers are created, updated, transition and breached. Conditions are exact string matches. Decision rows can choose an assignment group and priority. The action list runs synchronously in order. Generated children skip nested create flows to bound recursion. The scheduler processes a matching deadline at most once per record and deadline timestamp. Notifications appear in the in-app feed.

## Sessions and scoped queries

| Method | Endpoint | Behavior |
| --- | --- | --- |
| POST | /session | Configured server only. Send a JSON object with key. The response sets a session cookie. |
| POST | /session/end | Send an empty object to invalidate the current cookie session. |
| GET | /query | Same selection as /records. Returns rows, total and next. |
| GET | /records/:id/detail | Visible record, up to 250 adjacent records, graph context for infrastructure, activity and accessible revisions |
| GET | /graph/:id | Bounded service graph, associated open work and truncation flag |
| GET | /metrics?days=30&by=group | Aggregate totals, daily volumes, 18 trend points and up to 250 dimension groups. Days can be 7, 30 or 60. A model key in table narrows the report. |
| GET | /stream?after=0 | Admin diagnostic index, up to 250 revision metadata entries. Sequence allocation can precede commit. Use feeds for delivery. |

Use `models=incident,outage` for a combined view. Other filters include `queue=mine`, `queue=approvals`, `kind=work`, `owner=-` for unassigned work, `linked=ID`, `approval=Pending`, `status=open`, `status=closed`, `status=late`, and paired `field` and `value`. Full-text queries use token prefixes. Send `from=2030-02-01&until=2030-02-08&zone=America%2FLos_Angeles` for an inclusive start and exclusive end in a calendar view.

For the default updated-time order, pass the previous page's next token as `after`. The total counts matches remaining after the cursor. Use offset for calendars and explicit sort orders. A cursor is a position in a changing list. It does not pin a database snapshot across requests.

## Publish an application

`GET /apps` lists the current packages. `GET /apps/:slug` returns one package and `GET /apps/:slug/revisions` lists up to 50 published revisions plus the original bundled definition where applicable. Send the following body to `POST /apps` as an administrator. Developers can publish their own packages under a dev- prefixed slug with models in their assigned scope.

```json
{
  "slug": "new-site",
  "name": "Site opening",
  "purpose": "Prepare a site and confirm readiness",
  "revision": 1,
  "dependencies": [],
  "views": [{"name": "Open work", "models": ["task", "workplace"], "filter": "Open"}],
  "steps": [
    {"title": "Check equipment", "model": "task", "after": [], "group": "Infrastructure"},
    {"title": "Prepare the site", "model": "workplace", "after": []},
    {"title": "Verify opening", "model": "task", "after": [0, 1], "link": 1, "hours": 4}
  ]
}
```

Step references are zero-based. All selected prerequisites must finish. Linking a prerequisite carries its record ID, compatible references and supported business values. A purchase can populate the purchase order, supplier and total on an invoice. Use `completeAt` for an explicit milestone, `waitMinutes` to defer starting and `hours` for an active-step reminder. A package can have an empty steps array. The [manifest validator](../shared/manifest.ts) defines limits. Install any required custom models and package dependencies first. Publishing an update requires the next revision. Earlier definitions remain in history.

| Method | Endpoint | Body or result |
| --- | --- | --- |
| POST | /apps/:slug/start | Name, revision and a stable token, e.g. `{"name":"London","revision":1,"token":"london-2027-01"}`. Repeat with the same actor and payload to retrieve that run. |
| GET | /runs?app=new-site | Latest 100 runs filtered by visibility |
| GET | /runs/:id | Stored steps and current status |
| POST | /runs/:id | `{"version":2,"action":"retry"}` or action stop. Owner or administrator only. Stopping leaves already created work intact. |

## Business operations

| Method | Endpoint | Body or result |
| --- | --- | --- |
| GET | /attention | Up to 40 staff findings with total. Optional model, rule, id and offset. |
| POST | /attention | Source id, version, rule and action create or snooze. Repeated follow-ups are suppressed. |
| GET, POST | /signals/:monitor | Up to 100 recent readings. Send `{"key":"sample-42","value":950}` to record milliseconds against an active monitor. Use a stable key per observation. |
| GET, POST | /movements/:stock | Latest 100 stock movements. Send a nonzero signed integer delta, reason, optimistic version and a UUID token. Receiving a replenishment order created through /attention posts the approved quantity. |
| GET, POST | /feedback/:article | Aggregates and the reader's vote. Send `{"helpful":true}` to set or replace one vote on a visible published article. |

## Integration protocol

All integration routes require an administrator. `POST /intake` accepts a batch of 1 to 250 entries. A source and external ID identify one immutable input within a workspace. Replays return the original ID and version. A different payload with the same identity causes a 409 and rolls back the batch.

```json
[{"source":"facilities","external":"building-17","model":"workplace","data":{"title":"Prepare reception"}}]
```

1. Create a subscription with `POST /feeds` and `{"name":"ops","models":["incident","event"]}`. It receives future revisions including their original snapshots. No outbound connection is made.
2. Claim work with `POST /feeds/ops/claim` and `{"limit":25}`. The server returns a lease, expiration and rows. The maximum batch is 100. The claim lasts 60 seconds.
3. Deduplicate at the consumer using the workspace, feed and sequence. Use revision numbers when applying updates out of order. Expiration permits redelivery. Deliveries can occur more than once.
4. Send the lease UUID and an array of string sequence IDs to `POST /feeds/ops/ack`. Use `POST /feeds/ops/retry` with the same fields and an optional reason to defer with backoff. An invalid or expired ID invalidates the batch.
5. Check `GET /feeds` for counts. After five failed or expired attempts, inspect `GET /feeds/ops` and send a string seq to `POST /feeds/ops/replay` to requeue. Platform studio provides the same failure review.

Revision storage, history, samples and completed deliveries have no automatic retention policy in this build.

## Work questions and related records

These endpoints use the same credentials and visibility rules as the workspace. Public portal users do not have access to these staff and employee tools.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | /api/priorities | Returns an answer, count and ranked records. Specify `scope=personal` or `team`, `window=top`, `today` or `overdue`, and a limit of 1–10. The default is five personal results in UTC. Supply an IANA zone such as `zone=America%2FLos_Angeles` for local dates. |
| GET | /api/connections/:id | Staff view of related records, a brief and matching examples where available. Check `truncated` before treating links as exhaustive. |
| GET | /api/analysis/:kind | Use `repeats`, `bursts` or `risk` for repeated work, changes in alert volume or entered findings. The result includes the measurement scope. |
| GET | /api/answers | Filters published content using `q`, `format` (All, Lesson, Announcement or Reference), `offset` and `limit` (1–25). The result includes services, rows and flags for more pages and partial coverage. |
| POST | /api/answers | Send `{"id":"KB1000001","version":3}` with a visible publication and its current version. Acknowledgment is unique per reader and revision. |
| GET | /api/launch-policy/:slug | Eligible operators can check `paused`. Administrators also receive the policy revision, reason and actor. |
| POST | /api/launch-policy/:slug | Administrators send `{"paused":true,"reason":"Release review","version":0}` for a first pause. Resume with the returned policy version, a new reason and `paused` set to false. Stale writes fail. |

To ask the local agent the same daily question from a client, send `{"prompt":"What should I work on today?","local":true,"zone":"America/Los_Angeles"}` to `POST /api/agent`. This creates a conversation. Use the priorities endpoint for a read without conversation history.

## Read-only work tools

`GET /api/work-tools` lists available tools and record types for the current account. Append one returned name, such as `/api/work-tools/search_service_desk?table=incident&status=open&limit=5`. The five tool families cover service desk, operations, contracts, accounts and portfolio. Optional arguments are `table`, `q` (up to 180 characters), `status` (open, closed or all) and `limit` (1–20). Results include the total, IDs, record type, titles, state and timestamps. Treat titles and IDs as potentially sensitive.

The [stdio bridge](../scripts/bridge.ts) runs beside an authorized MCP client. Use a dedicated internal account with only the duties needed for that client. Set `GALACTIQUE_KEY_FILE` to a private file containing that account's workspace key. Keep the key out of command arguments, logs and client messages. Use a trusted HTTPS origin. The bridge rejects redirects. The example below targets the current beta. Use the verified origin and key for your own installation. Galactique’s planned public address is `https://galactique.org`.

```sh
GALACTIQUE_ORIGIN=https://workspace.example.org GALACTIQUE_KEY_FILE="$HOME/.config/example/reports.key" node scripts/bridge.ts
```

The local bridge follows the [MCP initialization sequence](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) with [stdio transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports). It implements [tool discovery and calls](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) for protocol version 2025-11-25. Only the bridge is read-only. The underlying credential retains all permissions of its account. The [preview](https://beta.galactique.org/#tools) uses the signed-in user's identity and does not configure an external client.

## Reporting, vocabulary and launch tests

- `GET /api/analytics` lists eligible task models and dimensions. For a dashboard, refresh `GET /api/analytics/incident?by=priority&days=30&limit=50`. The server groups visible tasks by state, team, priority or UTC creation month. Each row includes total, open, closed and overdue counts. Windows cover 1–366 days by creation date. The limit is 1–100 groups. Check `partial` for truncation. Each refresh rechecks access.
- `GET /api/analysis/patterns` groups up to 5,000 recent alert titles. A pattern needs at least three new alerts within 24 hours and more than double the prior seven-day daily average. This endpoint returns a masked pattern, counts and a representative ID. It excludes raw titles.
- Administrators use `GET /api/search-settings` to retrieve a version and synonym groups. Send both properties and a `query` to `POST /api/search-settings` to compare results without publishing. Omit `query` to replace the groups at that version. Groups contain 2–10 distinct single words. There may be up to 60 groups. Editors should keep the prior groups to undo a publication using the new version.
- `POST /api/test-app` takes a [full application definition](#publish-an-application). Administrators and developers can test a new revision. The endpoint tries to publish it and launch the playbook, returns the initial step states, then rolls back the trial. Publication and launch restrictions still apply. This check can consume sequence numbers.

## Inventory snapshots

Administrators send a named complete snapshot to `POST /api/inventory` for review.

```json
{
  "source": "Inventory",
  "feed": "west",
  "items": [
    {"serial":"GW-1","title":"West gateway","fields":{"Location":"Seattle","Class":"Network device"}}
  ]
}
```

Use Inventory or Discovery with a stable feed ID and 1–100 unique serials. Review the proposed changes, skipped fields and missing serials. Submit the same payload with `confirm` equal to the returned `hash` to apply it atomically. The server recalculates the proposal. Stale confirmations fail. Higher-priority field observations remain protected for seven days, with Discovery ahead of Inventory and then Manual. Missing serials are relative to the immediately preceding snapshot of that source and feed. No deletion or retirement takes place. No network connection to devices is required.
