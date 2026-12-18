# When can a customer turn off the old system?

[Roadmap](README.md) · [Scope builder](index.html) · [Workflow evidence](WORKFLOWS.md)

**Use this as a design and acceptance plan.** The 0.5 beta is for synthetic data. It has no production migration adapters for ServiceNow, Salesforce or Workday. There is no customer sign-off or authority to change a live source. The local rehearsal below runs without vendor credentials.

## The customer experience to build

1. **Connect read-only or upload a controlled export.** Choose the systems, editions, modules, entities, date range and business owners. Start with metadata and redacted examples. Show the customer which rights, exports, retention limits and API allowances are missing before requesting broader access.
2. **Receive a fit report.** Group work by outcome and volume. Show existing equivalents, proposed mappings, unresolved items and examples side by side. Flag scripts, custom objects, approval chains, reports, identity rules and external effects that require human interpretation. Keep unmapped work visible.
3. **Resolve exceptions once.** Save reviewed mappings, value translations, identity links and policy decisions as a versioned package. Let the agent suggest mappings with evidence and confidence. It cannot silently drop a field, choose a person, grant a role or certify equivalence. Reuse the package on the next dry run and show only new differences.
4. **Try the job in a private rehearsal.** Let real roles walk the queue against authorized fixtures. Preserve old record numbers, deep-link lookup and saved report names. Show the new action next to its familiar name, the source evidence, any information loss and how to reverse it. Make a manual path available for every agent action.
5. **Switch one boundary with receipts.** Show the authoritative writer, latest checkpoint, discrepancies, next approval and time left to reverse. Keep the old reader and a tested return path through the agreed observation period. Export the evidence and the customer’s data in documented formats.

Measure elapsed time to first useful preview, person-hours spent mapping and validating, share of mappings reused without edits, unresolved records by severity, first-task completion without assistance, job duration, downtime, reconciliation lag and time to restore the old writer. Compare with the customer's existing migration and task baselines. Do not promise an effortless migration before repeated customer trials.

## What works now

[Import an open backlog](TEAM.md#import-an-open-backlog) to test one channel with a controlled five-column CSV. Review summaries, prerequisite order, page contents and access. Retry with unchanged input, then change a source summary and inspect the conflict. Compare the issue map with the original file before considering a wider migration. Use only fictional data on the public beta.

[Stage incident history](PRACTICE.md#3-rehearse-a-queue) for content-addressed staging, interrupted upload recovery, file checks and caller versus staff access in an isolated queue. See [the staffing tests](../../tests/staffing.test.ts) for the newer two-manager workflow. The older draft import and directory rehearsal below still exercise a separate access change.

The [writer rehearsal](PRACTICE.md#switch-the-simulated-writer-and-return-it) tests the handback protocol on a bounded incident projection. [Automated checks](../../tests/handoff.test.ts) submit a missing sequence, retry accepted changes, reject a cycle, force a discrepancy on the receiving side and switch back after a deletion. Source and Target are isolated copies within one database. The next operational test requires independently captured changes on separate systems and evidence that both endpoints respect the same writer assignment.

The [incident migration assessment](INCIDENT-REVIEW.md) runs locally on a synthetic manifest with up to 20 pages. It identifies blockers before a rehearsal. Start with **Platform studio → Migration** or run `npm run --silent assess:incidents -- docs/enterprise/incident-corrected.json`. Passing the assessment leaves cutover unapproved.

Run `node --test tests/enterprise-transfer.test.ts` from the project root. The [test](../../tests/enterprise-transfer.test.ts) creates three synthetic managed principals and four already-mapped input drafts in memory. It exercises the [request router](../../server/router.ts) and [agent](../../server/agent.ts) under the restricted runtime role. Directory provisioning is a separate privileged operation.

| Check | Observed result | Remaining evidence for X01 |
| --- | --- | --- |
| Replay the drafts | Stable record IDs, three HR tasks in total and no second set. A changed payload using the same source key conflicts. | True source adapters, change ingestion, corrected dates, deletions and historical loading without side effects |
| View as seller | The seller can brief the deal with a local agent and cannot read the private journey. | Real identity provider, multiple jobs, delegated roles and separation between sales teams with the same model access |
| Change a deal after preparing a handoff | The stale batch rejects both owner changes. Refreshing transfers exactly one task and one deal, preserving the revised title and amount. | Independently reviewed plan, account and team policy, scheduled execution and recovery across systems |
| Change duties | A separate directory sync removes sales rights. The former seller cannot read the deal or the old conversation. The prior lost deal stays unchanged. | Historical credit, correction after cutover and a durable decision record independent of the chat |

The test runner chooses the records and performs the steps. It does not wait for the effective date. The directory update and assignment changes are separate transactions. It finalizes the lost deal locally rather than importing a closed state. It does not test real vendor services, model inference, load or human acceptance.

### Why ordinary import cannot carry history

[Connect.receive](../../server/connect.ts) is an administrator-only, create-oriented API. It accepts 1–250 drafts, keys a request by source and external ID, and checks the supplied model and data on replay. [Platform.create](../../server/platform.ts) assigns the first state, a new ID and current timestamps, can run automation, and can create child work. A generic batch update uses expected local revisions. A feed leases committed versions for downstream consumption. None of these establishes a source change cursor or restores original history.

Never simulate old approvals by acting as their original authors, run present-day automation on old events or let an old state create a new payment. Build a separate staging and historical import path. Preserve imported audit facts as attributed source evidence with a separate importer identity. Activate operational rules only for reviewed, live work.

## Source contracts to verify

| Source | First read path and identity | Catch-up and critical exceptions |
| --- | --- | --- |
| ServiceNow | Inventory accessible tables, extensions, dictionary values and policies. Use permitted [Table API](https://www.servicenow.com/docs/r/api-reference/rest-apis/c_TableAPI.html) reads and a separate [attachment export](https://www.servicenow.com/docs/r/api-reference/rest-apis/c_AttachmentAPI.html). Preserve instance, table, internal ID and human number. Inspect [field mapping](https://www.servicenow.com/docs/r/integrate-applications/system-import-sets/t_CreatingAFieldMap.html) and unique matching behavior. | Capture parent/child types, custom choices, journal audiences, SLA segments, approval votes, relationships and binaries. Verify read permissions against independent source counts. Use a stable ordered overlap plus reconciliation if a reliable change stream is unavailable. Require explicit evidence for deletes. |
| Salesforce | Use supported [Bulk API query jobs](https://developer.salesforce.com/docs/platform/api-asynch/guide/query-create-job.html) for eligible objects. Key by org, object and canonical record ID. Inventory record types, owners, shares, flows, activities, files and related line items separately. | Start authorized change capture before snapshot. Persist its checkpoint only after durable processing. Handle merge, delete, undelete, missing events and overflow according to [replication guidance](https://developer.salesforce.com/docs/platform/change-data-capture/guide/cdc-replication-steps.html). Re-snapshot unsupported objects or gaps before switching. |
| Workday | Use a customer-authorized report or supported integration tied to a tenant and version. Check [integration options](https://developer.workday.com/documentation/pmt1545076237838) and [integration limits](https://doc.workday.com/admin-guide/en-us/manage-workday/tenant-configuration/it-administrator-resources/limitations-and-availability/dan1370797408285.html). Keep worker, position, job, organization, event and financial identifiers distinct. | Retain entry time, effective time and correction links. Verify future events, multiple jobs, rehires, rescissions and retroactivity against [change detection](https://doc.workday.com/workday-education/en-us/course-manuals/creating-and-securing-integrations/change-detection.html) and the actual tenant setup. Rebuild affected intervals upon correction. |

API availability and entitlements differ by tenant. Snapshot plus deltas, authorized periodic export and a bounded freeze are alternatives. Demonstrate completeness for the chosen mode. A missing feed, expired cursor or inaccessible table is an explicit blocker until an accepted alternative is proven.

## First implementation contract

| Artifact | Minimum fields and behavior |
| --- | --- |
| Run manifest | Tenant, source instance, edition, approved scope, extraction bounds, schema and mapping versions, requester, owner, checksums, counts, source permission evidence and checkpoint. Reject a tenant or schema mismatch. |
| Identity map | Unique source instance, object type and source ID to local durable ID, aliases, relationship type and confidence. Resolve a person independently of login and display name. Review collisions before linking. |
| Versioned fact | Source key, revision or change ID, operation, content hash, recorded time, effective interval, actor, audience, original zone, evidence pointer and local version. Identical retries are inert. A changed payload under the same revision is quarantined. A new revision is evaluated against authority and ordering. |
| Transformation | Map fields, choices, currency, precision, units, calendar, defaulting rules, references and output permissions. Record every excluded field and approved reason. Treat code, macros and scripted rules as specifications to reimplement and test in isolation. |
| Reconciliation | Each fact gets a disposition, target version or rejection reason. Compare identity sets, relationships, amounts, history, visibility, binary hashes and canonical reports. Record unresolved exceptions, reviewer and retest evidence. |
| External effect | Business operation ID, destination, intended result, writer generation, attempt, receipt, last verified state, retry policy and compensating action. A retry never assumes a timeout means failure. |

**Suggested load order.** Capture a consistent boundary and start recording changes. Load reference data, identities without active grants, organizations and approved permissions. Reserve stable IDs, load core entities and history, then resolve circular references in a second pass. Validate relationship closure before release. Add files and journals with the original visibility, open approvals, due timers and queued work. Rebuild projections. Drain ordered changes and validate again. Keep business delivery disabled through rehearsal.

### First incident fixture

Use fictional source records and a versioned calendar. A support analyst opens a four-business-hour ticket on Friday at 16:00 local time. The schedule is Monday through Friday, 09:00–17:00. Monday is excluded. The ticket is held from Tuesday 10:00 until 11:00. The expected deadline is **Tuesday 13:00 local time**. On Tuesday at 11:00, two working hours remain. Repeat across a daylight-saving weekend, under another viewer's zone, and with the hold correction arriving after the first snapshot.

| Injected condition | Required result |
| --- | --- |
| Incident references a missing caller or a duplicate identity | Report the source ID and withhold the unresolved relationship. No fallback to the importer or a guessed employee. |
| Source has a custom waiting state, a private note and an unreadable attachment | Require a reviewed state mapping, preserve the audience and block release until the file reconciles or the owner formally excludes it from scope. |
| Load stops after the parent and before the last journal page | Resume at a durable checkpoint. Count each source version once. No email, notification, agent mutation or new fulfillment work occurs. |
| New resolution races a correction to a previous hold | Preserve both revisions, recompute deadlines under the correct rules and compare with an independent source report. Reject a stale agent proposal. |
| Support analyst loses access during an open session | Verify the same denial via query, history, files, agent retrieval and export. The caller still sees authorized public updates. |

## Decision and reversal protocol

The [scope builder](index.html) exports a CSV. Every selected row starts **Blocked**. Duplicate a row for each required variant by region, policy, role or exception. Add missing workflows found in discovery. Record source edition and customer owner. Attach a fixture, run ID, source and target results, discrepancies, rollback proof and date of sign-off. The label in the global research register does not change when one customer accepts a variant.

1. **Baseline.** The business owner signs the scope, expected outputs, non-business-day cases, workload profile and acceptable recovery time, data loss, lag and downtime. Record transaction volume and cost. Identify every writer including batch jobs, integrations and agents.
2. **Rehearse.** Use repeatable snapshots on an isolated managed instance. Exercise success, denial, retry, correction, reversal, delegation, delayed execution, search, export and reports for every required variant. Verify keyboard, language, time zone and device needs with the users who perform the work.
3. **Shadow.** Keep the source as sole writer. Mirror inputs into a non-delivering target and compare outputs, authorizations and effects. Run representative peak and exception cycles. Include close, retro pay, year-end or other infrequent events via replay where applicable. Finance and payroll owners set jurisdiction-specific acceptance criteria and parallel periods with qualified reviewers.
4. **Switch.** After signed technical and business review, pause writes for the bounded queue, drain in-flight work, record source and destination checkpoints, reconcile final deltas and confirm a restorable backup. Fence the old writer and its jobs before routing work to the new writer. Keep a journal of all post-switch activity.
5. **Reverse when needed.** Stop new dispatch on access drift, missing facts, duplicate effects, unexplained financial differences or breached agreed limits. Freeze and snapshot the target. Reconcile pending external receipts, replay only verified new changes through the tested reverse mapping and confirm the original system matches. Fence the target before re-enabling the former writer. If the reverse path cannot preserve a change, hold both writers and escalate to the named owner. Use compensating business entries for completed external effects.
6. **Retire.** End the source dependency only when continued observation, exports, retention, off-host restoration, support and billing prove it is safe to do so. The customer owner signs off separately on archive access, removing obsolete credentials, discontinuing integrations and ending a subscription.

**Minimum proposed release gates**

- Account for every in-scope source fact exactly once as migrated, deliberately archived or blocked. Require zero unresolved required facts, missing authoritative links, unexplained control-total differences, duplicate effects or unauthorized reads and writes. Compare monetary results by entity, period, book and currency at approved precision.
- Require every mandatory variant to pass end to end with dated evidence, including unavailable model and human escalation paths. A high-volume success never compensates for a failed mandatory exception.
- Meet customer-agreed performance and recovery targets with managed PostgreSQL under concurrent interactive requests, import and agent traffic. Restore on a different host and exercise reversal with post-switch edits. Confirm the migration can be repeated by another operator.
- Record business owner, platform operations, identity and privacy review, plus any required domain sign-offs. Track unsupported variants, continuing integration costs and licenses still needed. Do not mark a vendor removable while a mandatory dependency remains.
