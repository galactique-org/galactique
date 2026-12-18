# A company on Galactique

**Decision proposal · December 13, 2026** · [December 14 hosted beta update](../STATUS.md)

[Explore workflows and export a customer scope](index.html) · [Read the workflow register](WORKFLOWS.md) · [Rehearse a migration](MIGRATION.md) · [Current release evidence](../STATUS.md)

**Keep the workflow engine. Make migration the next product.** The first customer should be able to move an internal service queue, keep its history and deadlines, and run it without opening the old system. In parallel, use a salesperson changing teams to test whether the same platform can coordinate HR, IT and sales without disclosing private information. Earn authority over each additional process separately.

The long-term goal is one place to run the company. An employee can ask for help, a specialist can resolve exceptions, a manager can approve and an auditor can reproduce the result. They use the same business rules in an agent conversation, a form, a queue, an API or an automated process. Keep a fully usable manual path. The customer must also be able to leave with its data, policies and evidence.

## What we know

This first pass compares **85 business outcomes** to the local implementation using **119 official reference pages**. **All 85 have partial local behavior.** The [Company workspace](COMPANY.md) adds a first executable path for the 17 previously missing outcomes. The register still covers a finite sample of enterprise work. **Zero are approved for customer retirement.** The rows vary in size and overlap. Do not divide the counts to estimate parity, effort or revenue. The separate [ServiceNow ledger](../COVERAGE.md) maps 246 release headings and 106 built-in models. It remains useful for finding candidate work.

| Evidence from 0.5 | What to reuse | What blocks replacement |
| --- | --- | --- |
| [Playbooks](../../server/apps.ts), [execution tests](../../tests/runtime.test.ts) | Pinned versions, parallel steps, durable jobs, replay and optimistic updates | Long-lived effective dates, compensating external operations, policy changes during execution and promotion across environments |
| [Directory](../../server/directory.ts), [participation](../../shared/participation.ts), [customer tests](../../tests/customer.test.ts) | Deployment binding, multiple duties, portal scope, delegation, independent review, access revocation | Stable person and organization relationships beyond account strings, enterprise identity lifecycle, row and field policy across all channels. The roster parser caps a submission at 20,000 entries. |
| [Agent](../../server/agent.ts), [evaluation fixtures](../../tests/agent.test.ts) | Scoped reads, transactional previews, explicit confirmation, rejection of stale plans | Provider evaluation across roles, long-running authority, redaction, non-reversible tools, audit continuity after conversations are revoked |
| [Data and transactions](../../server/storage.ts), [tables](../../server/tables.ts), [connectors](../../server/connect.ts) | PostgreSQL transactions, version history, typed indexes, intake replay and outbound revision snapshots | Safe historical ingestion, change reconciliation, custom behavior translation, repeatable cutover and recovery |
| [Models](../../shared/catalog.ts), [business checks](../../shared/business.ts) | Cases, incidents, quotes, purchasing, inventory, controls and handoffs have working paths | A contact can be a text field, a journey can be a task generator, a quote can hold one product and Paid can be a status. Each needs a deeper domain model before it can carry the corresponding business responsibility. |

The initial assessment passed all 328 tests then in the workspace. The [seller transfer rehearsal](../../tests/enterprise-transfer.test.ts) uses a disposable managed database with runtime grants and a local agent. The [recorded scale study](../measurements.json) tested sequential operations on up to 50,000 synthetic incidents in one PGlite process. It says little about concurrent tenants, sustained writes, real browser latency, agent demand or disaster recovery. The [beta remains for synthetic data](../BETA.md).

## What the documentation changes about the design

| Reference behavior | Consequence for this product |
| --- | --- |
| A worker transfer can route decisions by origin and destination. Correcting staffing history can require a different sequence from entering a normal change. See [Workday transfer routing](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/change-job/new-change-job/dan1370797455532.html) and [corrections](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/staffing-history/dan1370797155471.html). | Store effective time separately from time recorded. Model a person, a job assignment, a position and a login independently. Recompute affected actions on correction. |
| Moving account ownership affects related records differently depending on their owner and status. See [Salesforce ownership behavior](https://help.salesforce.com/s/articleView?id=sf.account_owner_transfer.htm&language=en_US&type=5). | A transfer needs an itemized plan for open deals, other sellers’ work, team shares and historical credit. A global replacement of the owner field would corrupt history. |
| Lifecycle activities can start at creation or at a milestone. Service clocks depend on schedules and time zones. See [ServiceNow lifecycle triggers](https://www.servicenow.com/docs/r/employee-service-management/lifecycle-events/le-activity-set-trigger-types.html), [schedules](https://www.servicenow.com/docs/r/it-service-management/service-level-management/c_SLASchedule.html) and [zones](https://www.servicenow.com/docs/r/it-service-management/service-level-management/c_TimeZonesInSLAs.html). | Use durable timers with explicit zone, calendar version and pause history. Recalculate before acting when a date changes. Loading an old incident must not restart its clock. |

A single user request connects these requirements. “Move Lee to Operations next Monday and hand off the West accounts.” HR sees the change record and approval chain. IT sees the required access delta. Sales sees the named accounts and eligible successor. Lee sees assignments and effective time. Only the respective authorized owners can approve each part. If the date moves, pending grants are canceled and recalculated. If execution partially fails, affected privileges stay restricted while a named operator reconciles receipts. A new message or model retry cannot recommit a transfer.

## Which customer to start with

**Working hypothesis.** Start with one internal IT team with standard incident intake, a published knowledge base, a known business-hours calendar and an accountable service owner. Prefer a queue that can be isolated by routing rule and has a measurable standalone cost or an approaching renewal. Exclude custom-script-dependent and safety-critical work from this first trial. Add their needs to the backlog. No customer, budget, deadline or country has been committed.

| Candidate | Why it matters | Decision |
| --- | --- | --- |
| Internal incidents with knowledge | Existing role paths, clear counts and deadlines, a reversible routing boundary | First retirement trial. The pilot preset selects P01–P08, S01, S03 and S04. Add every locally required variant. |
| Customer case to shared outage | Tests CRM identity plus IT resolution, without exposing other customers | Second trial after audience and channel reconciliation. Use X02, P09, C01–C02 and S05–S07. |
| Seller transfer | Forces effective dates, restricted handoffs, changed access and reporting across all three suites | Parallel engineering test from day one. Keep source HR authoritative until H02 and correction handling pass. |
| Payroll or financial close | High potential value, costly errors and large localization burden | Start expert discovery and shadow calculations early. Transfer writing authority only after independent domain acceptance. |

A queue can move without eliminating a subscription. Track separately the workflows customers can run, licenses they can stop renewing and cash actually saved. Calculate annual savings from avoidable invoices and administration less new hosting, model, connector, support and operating costs. Track one-time migration, retraining and dual-run costs separately. Confirm contract minimums, shared bundles and remaining archive dependencies before counting any savings.

## First 90 days

This is a proposed sequence for a staffed team. Dates are planning windows. Evidence decides when a customer can move.

| Window | Accountable lead and build order | Demonstration required to advance |
| --- | --- | --- |
| Days 1–15 | Product and migration engineering. Select a design partner, inventory a queue, build a read-only metadata profiler and produce the first customer-specific register. Platform engineering records the current performance and authorization baseline. | An operator can explain every required field, custom rule, permission, report, integration and exception. Unknowns appear as blockers with owners. Use synthetic equivalents until data approval. |
| Days 16–30 | Data platform. Implement source keys, versioned mapping, dry run, quarantine and the history-only loader. Identity engineering maps principals before work. | Reprocess the same bounded extract twice, interrupt and resume, reconcile actors and attachment hashes, detect changed payloads and prove zero outbound effects. |
| Days 31–45 | Service team. Add calendar-aware clocks, hold segments and article versions. Agent team exposes the same scoped commands with citations and previews. | Run S01, S03 and S04 as caller, analyst, manager and blocked reader. Match remaining time across a holiday and a zone change. Reject an outdated proposal. |
| Days 46–60 | Integrations and operations. Implement incremental catch-up, event receipts, a writer switch and failback. People and revenue teams implement the X01 dated simulation with separate approvals. | Correct a worker date and race an owner edit. Resume after a worker crash. Run a migration in shadow mode with no duplicate notifications. |
| Days 61–75 | Reliability, security and customer administrators. Replay agreed load on managed PostgreSQL, verify corporate access, test recovery on a separate host and evaluate the live provider under an approved policy. | Meet signed latency, queue lag, recovery and privacy targets. Reconcile after restoring a backup. Repeat core work with the model disabled. |
| Days 76–90 | Service owner, support and finance. Rehearse the cutover and reversal, measure training and support effort, record acceptance and verify what spending can actually end. | A documented go or no-go for **one queue**. If any mandatory result is missing, retain the incumbent writer. A broader product retirement is a separate decision. |

**Incident assessment.** The [incident migration assessment](INCIDENT-REVIEW.md) checks a synthetic manifest and paged extract in the browser or CLI. It covers field and choice mapping, reference integrity, revision conflicts, unsupported automations, evidence counts and calendar differences. The current [tests](../../tests/incident-review.test.ts) include a 2,000-row chain and a daylight-saving weekend. This is an offline assessment of supplied facts. It leaves P06 and S03 open.

**Portable walkthrough.** The [practice company](PRACTICE.md) connects manager decisions, work ownership, leave, sales forecasting and journal review. [Staging and queue rehearsal](PRACTICE.md#3-rehearse-a-queue) add restartable pages, a stable source map, role-based replay and a reversible comparison. The [calendar tests](../../tests/service-calendar.test.ts) cover live deadlines through resolution and reopening. No customer cutover has been approved.

The practice company also supports hiring from an approved role, onboarding, coverage swaps, hours corrections, expenses, customer billing and subscription changes. The [operations walkthrough](../../tests/operations-browser.ts) exercises hiring, pay inputs, billing and expenses across roles. The [transfer checks](../../tests/enterprise-routing.test.ts) verify that the previous manager loses access to an expense receipt, pending hours move to the new manager and a prior agent proposal becomes stale. Signed terms and foreign currency conversions are entered as evidence. No payments are executed.

**Migration milestone.** The [writer rehearsal](../../tests/handoff.test.ts) starts from an immutable verified package. Two local copies exchange changes, reject missing events and old writers, and reconcile before moving authority in either direction. A [sequential local exercise](writer-rehearsal.json) replayed 4,000 changes over 2,000 incidents with one receipt per change after retries. The next test needs an external change feed, complete source records, a real routing boundary and a recovery drill on separate infrastructure. See the [migration contract](MIGRATION.md).

**[Company workspace](https://beta.galactique.org/#company).** The [workflow guide](COMPANY.md) covers 18 workflows, personal review routing, agent proposals and controlled import. [A restore drill](company-rehearsal.json) brought 1,000 orders and a shared mailbox into a fresh PGlite instance with unchanged action receipts after import replay. [Finance tests](../../tests/company-finance.test.ts) follow partial receipts through supplier settlement and an accepted quote through billing, seat changes and period close.

## Expansion order

Waves define dependencies and ownership. Teams may research later work early. No wave inherits sign-off from the one before it.

| Wave | Product responsibility | Dependencies and exit example |
| --- | --- | --- |
| 0 · Shared foundations | Identity, policy, workflows, agent tools, migration and reporting | All later slices use the same command, version, evidence and recovery conventions. Prove a denied action stays denied through every client. |
| 1 · Service delivery | Employee help, incident and customer response, knowledge, confidential HR intake | Establish a reversible queue, then repeat the migration with a different customer without a customer-specific code branch. |
| 2 · People and CRM | Worker and position history, recruiting, account and contact identity, pipeline, forecasts, assets and governance | Validate dated relationships, consent, ownership and corrections. Pass X01 and X03, plus a historical pipeline reconciliation. |
| 3 · Operations | Time, leave, training, benefits, compensation planning, campaigns, quoting, subscriptions, field delivery, buying and receiving | Add reusable line items, pricing versions, quantities, units, currencies and commitments. Run partial fulfillment, returns and corrections before relying on downstream totals. |
| 4 · Financial control | Double-entry books, settlement, payroll, billing, recognition, assets, project finance and consolidation | Start F10 first. Connect subledgers, then bank reconciliation, then X04 and X05. Require signed parallel pay and close results by legal entity and jurisdiction. |
| 5 · Other suites and industries | Communications, documents, development, logistics, manufacturing, education, grants and care administration | Start from the buyer’s remaining software spend. For each product establish the unique interaction model, data portability, reliability needs and independent domain tests. |

## Architecture to build toward

1. **Keep one deployable application initially.** Create typed modules for identity and parties, people, service, sales, procurement, inventory and finance. Each owns its tables, commands, history and invariants. Keep generic records for cases and configurable extensions. Gradually extract business rules from [Platform](../../server/platform.ts) behind stable interfaces as each workflow gets tests. Keep the existing router and UI working during the change.
2. **Represent time and money explicitly.** Use stable keys and dated relationships for employment, territories, delegated authority and price agreements. Store business validity and recorded revisions separately. Use exact decimal quantities, currency, rounding policies and balanced, append-only postings with linked reversals. A lifecycle transition can request a posting. Only a reconciled result establishes settlement.
3. **Commit business state and durable intent together.** Within one database use local transactions, unique business keys, expected revisions and an outbox. Across providers use a durable process with deadlines, deduplicated acknowledgments, reconciliation and compensating actions. Keep imported history inert. A timeout is an unknown result until an authoritative check resolves it.
4. **Keep a tenant boundary that can grow.** Retain a dedicated customer database initially. Build repeatable provisioning, migrations, backup and restore by tenant. Separate background work from interactive request capacity. Budget connections, job slots, storage and inference per tenant. Isolate large attachments with access-checked references and content hashes. Add replicas or partition history only after measurements justify them.
5. **Make every read explainable.** Build searchable projections and versioned measures from committed events with visible freshness. Carry policy labels and provenance into search, reports, exports and retrieval. Recheck current access on use. Support as-of reports, corrections and rebuilds from retained history. Keep privileged decisions auditable separately from removable chat context.

## What agent-native means for each person

| Person | Default help | Authority boundary |
| --- | --- | --- |
| Employee, contractor or delegate | Ask in ordinary language, see eligibility and expected cost, track changes or speak to a person | Separate requester, beneficiary and delegate. Explain when authority expires. |
| Customer, supplier or field partner | See relevant orders, visits and requests, respond with evidence and follow progress | Restrict by organization, relationship and action. A support contact does not acquire purchasing rights. |
| Frontline specialist | Prioritize a queue, compare similar work, draft replies and prepare a batch with exceptions | Cite each source revision. Show affected records and stop on drift. Keep manual edit and retry paths. |
| Manager or executive | Explain plan versus actual, simulate changes and request a decision | Disclose coverage gaps and freshness. Reconcile individual contributions without revealing restricted records. |
| Reviewer, payroll or finance owner | Compare evidence with policy and investigate anomalies | Keep approval independent. A model cannot choose employment outcomes, grant itself authority, certify controls or release funds. |
| Builder, operator or auditor | Draft an app, test against fixtures, inspect traces and recover failed work | Require explicit publication, sandbox isolation, bounded tool access, immutable receipts and a pause control. |

For every workflow, publish a versioned command contract covering input schema, effective actor, purpose, read scope, preconditions, preview, confirmation, idempotency, evidence and recovery. Use the same validators for the UI, agents and integration clients. Automate only explicitly authorized, bounded actions with an expiry, budget and escalation owner. Treat retrieved documents as data. A model proposes work and explains decisions. Deterministic code enforces permissions and domain invariants.

Test a role-by-intent matrix with correct, ambiguous, stale, adversarial, multilingual and provider-off inputs. Score completion, citation correctness, edit distance from the accepted result, latency and cost per completed workflow. A single unauthorized read or write, fabricated approval, duplicate external effect or silent loss blocks that release. Compare against a manual baseline and replay the suite after model, prompt, policy or connector changes.

## How the register grows

The [editable register](WORKFLOWS.md) is a research starting point. Its eight reference vendors are ServiceNow, Salesforce, Workday, Microsoft, Google, GitHub, Atlassian and Stripe. Coverage is deepest in the first three. Reference labels identify the source of a use case, not every competing vendor. One outcome may combine several references. Proposed exception tests are our product requirements, not claims that every vendor implements the precise example.

For each customer, reconcile procurement and renewal lists with identity-provider usage, actual transaction volumes, administrator inventories and staff interviews. Include spreadsheets, shared inboxes, reports and manual reconciliations outside licensed applications. Walk through a normal day, a rejected request, an outage, a correction and a period close. Add a new outcome whenever the current test would miss a reason the incumbent must stay. Maintain dated source links, product edition, owner, local evidence and fixtures across vendor releases.

Next research batches should cover enterprise resource planning beyond finance, professional services, communication and editing depth, e-commerce storefronts, data integration and analytics, design and engineering, legal discovery, localization and vertical systems. Preserve the distinction between software that can be replaced and external counterparties such as banks, carriers, identity issuers and public agencies. A dependency can remain even when an application subscription ends.

Measure progress against **each customer's mandatory variants**. Track passed variants, production volume on the new writer, unresolved reconciliations, time to first successful rehearsal, human mapping effort, rollback time, support effort and realized spend retired. A rare required exception can block a product exit regardless of volume. Publish the denominator and missing evidence with each result.

To update the offline explorer, edit [WORKFLOWS.md](WORKFLOWS.md) and run `npm run enterprise`. The [renderer](render.ts) checks IDs, required fields, local evidence paths and reference hosts. It does not determine whether a workflow works or a link is still current.
