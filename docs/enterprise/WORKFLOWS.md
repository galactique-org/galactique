# Enterprise workflow register

[Feature guide](../FEATURES.md) · [Plan](README.md) · [Search and select workflows](index.html) · [Migration and acceptance](MIGRATION.md)

Research baseline of December 13, 2026 against Galactique 0.5. Each entry is a business outcome, a proposed accountable role and a first discriminating test. The **test**, **agent** and **carry over** bullets describe targets. Only **today** describes the local product. A **Partial** entry has related behavior to extend. A **Gap** lacks the core workflow even if adjacent records exist. Both block retirement. A source link supports the reference use case. A code or test link points to the current behavior or nearest local boundary. Neither link certifies equivalence. Public guides span releases and editions. Validate against the customer's actual configuration.

## Cross-company journeys

### X01 · Transfer a seller to a different team

Wave 2 · Partial · Sales operations

- **Today** A dated move reserves the new position and requires independent decisions from both managers. Application atomically rechecks open tasks and opportunities, updates the manager for pending leave and retains prior assignments. Access changes remain separate.
- **Test** Move only approved open work at the effective instant. A date correction, late deal edit or failed access change must leave no orphan or premature grant. Preserve closed credit.
- **Agent** Show the proposed handoff separately to HR, IT and sales. Hide the HR reason from sales.
- **Carry over** Worker and position history, pending tasks, opportunity teams, shares and credit.

[Workday · Worker transfer](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/change-job/new-change-job/dan1370797455532.html) · [Workday · Corrections](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/staffing-history/dan1370797155471.html) · [ServiceNow · Employee transfers](https://www.servicenow.com/docs/r/store-release-notes/store-rn-content-employee-experience-employee-transfer.html) · [Salesforce · Ownership](https://help.salesforce.com/s/articleView?id=sf.account_owner_transfer.htm&language=en_US&type=5) · [tests/staffing.test.ts](../../tests/staffing.test.ts)

### X02 · Resolve a customer escalation caused by a shared outage

Wave 1 · Partial · Support lead

- **Today** Two accounts can share an investigation while receiving separate public updates.
- **Test** Route two cases to one incident. Meet different response clocks, reopen one case and prove the other customer cannot see its details.
- **Agent** Draft two evidence-backed updates and request separate publication approval.
- **Carry over** Contacts, account access, cases, comments, outage links and remaining clocks.

[ServiceNow · Case escalation](https://www.servicenow.com/docs/r/customer-service-management/use-case-account-escalation.html) · [ServiceNow · Major incidents](https://www.servicenow.com/docs/r/it-service-management/service-operations-workspace/resolve-close-mim-sow.html) · [Salesforce · Milestones](https://trailhead.salesforce.com/content/learn/projects/set-up-case-escalation-entitlements/create-entitlement-process) · [tests/response.test.ts](../../tests/response.test.ts)

### X03 · Make a new hire productive on day one

Wave 2 · Partial · Hiring manager

- **Today** The latest accepted offer becomes one dated assignment and one private onboarding journey with three tasks. Provisioning access and reserving equipment still require separate coordination.
- **Test** On a delayed start, postpone app access, keep one device reservation and reschedule orientation. On a rescind, recover the device and cancel all outstanding grants.
- **Agent** Explain the critical path and propose reversible changes to each owner.
- **Carry over** Prehire IDs, dates, job, site, open orders and serial custody.

[Workday · Hire](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/hire-and-terminate/dan1370797156321.html) · [ServiceNow · Activity triggers](https://www.servicenow.com/docs/r/employee-service-management/lifecycle-events/le-activity-set-trigger-types.html) · [Microsoft · Identity lifecycle](https://learn.microsoft.com/en-us/entra/id-governance/what-are-lifecycle-workflows) · [tests/hiring.test.ts](../../tests/hiring.test.ts)

### X04 · Collect and recognize a subscription sale

Wave 4 · Partial · Revenue controller

- **Today** An accepted quote and sales order can anchor one subscription, with full-month price checks, amendments, partial cash and earned or deferred amounts across period closes. The signed agreement reference is entered manually. Entitlement delivery and daily proration remain open.
- **Test** Amend a live contract, prorate the invoice, apply partial cash and reconcile deferred and earned amounts to the ledger across period close.
- **Agent** Show the affected contract lines and proposed postings for finance review.
- **Carry over** Order lines, contract revisions, service periods, receipts and balances.

[Salesforce · Revenue](https://trailhead.salesforce.com/content/learn/modules/agentforce-revenue-management-quick-look/get-to-know-agentforce-revenue-management) · [Workday · Customer contracts](https://doc.workday.com/admin-guide/en-us/financial-management/revenue/customer-contracts/dan1370797700631.html) · [Workday · Cash application](https://doc.workday.com/admin-guide/en-us/financial-management/customer-accounts/customer-payments/zpo1575680014825.html) · [tests/company-finance.test.ts](../../tests/company-finance.test.ts)

### X05 · Replenish stock and settle the supplier

Wave 4 · Partial · Procurement lead

- **Today** An ordered purchase now connects partial delivery, return and invoice matching to stockroom movements, independent payables journals and simulated settlement. Close checks the last clearing entries. Shipment integrations and bank delivery remain open.
- **Test** Receive six of ten, return one, pay only the five accepted units, close the balance later and reconcile stock, payables and bank.
- **Agent** Flag the discrepancy with receipt evidence and route the correction.
- **Carry over** Purchase lines, lots, receipts, credits, payment references and bank lines.

[Workday · Receiving](https://doc.workday.com/workday-education/en-us/course-manuals/procure-to-pay-for-administrators/receiving-and-returns.html) · [Workday · Matching](https://doc.workday.com/workday-education/en-us/course-manuals/procure-to-pay-for-administrators/matching.html) · [Workday · Bank matching](https://doc.workday.com/admin-guide/en-us/financial-management/cash/bank-account-reconciliation-setup/dan1370796828146.html) · [tests/company-finance.test.ts](../../tests/company-finance.test.ts)

## Platform, agents and migration

### P01 · Join, change duties, leave and return

Wave 0 · Partial · Identity administrator

- **Today** Managed directory changes revoke sessions and preserve account bindings.
- **Test** Replay the full lifecycle through the customer identity provider. Reject identifier reuse and verify every device loses old access even after rehire.
- **Agent** Explain the access delta and surface grants needing review.
- **Carry over** Immutable person keys, memberships, delegation expiry and revocations.

[Microsoft · Identity lifecycle](https://learn.microsoft.com/en-us/entra/id-governance/what-are-lifecycle-workflows) · [Workday · Integrations](https://developer.workday.com/documentation/pmt1545076237838) · [tests/customer.test.ts](../../tests/customer.test.ts)

### P02 · Enforce policy on every surface

Wave 0 · Partial · Data steward

- **Today** Field visibility, private groups and portal rules cover specific models.
- **Test** Deny a former account team member through list, search, aggregation, history, files, exports and agent recall while allowing the current team.
- **Agent** Explain a denial using only facts visible to the caller.
- **Carry over** Role hierarchies, sharing rules, restrictions, exceptional grants and expiry.

[Salesforce · Data access](https://trailhead.salesforce.com/content/learn/modules/lex_implementation_user_setup_mgmt/lex_implementation_user_setup_mgmt_configure_user_access-hoc) · [ServiceNow · HR restrictions](https://www.servicenow.com/docs/r/employee-service-management/hr-service-delivery/hr-coe-security-policies.html) · [tests/participants.test.ts](../../tests/participants.test.ts)

### P03 · Publish a workflow without breaking running work

Wave 0 · Partial · Application owner

- **Today** Versioned apps pin playbook runs and support pausing and retrying.
- **Test** Promote a reviewed version with changed routing, roll it back, then finish old and new runs under their original policies without duplicated actions.
- **Agent** Simulate a version against historical inputs and highlight changed side effects.
- **Carry over** Definitions, dependencies, execution versions, variables and pending timers.

[ServiceNow · Rollback](https://www.servicenow.com/docs/r/yokohama/platform-administration/rollback-scoped-applications.html?contentId=W0QRaLi30sQZU6nriJUHlg) · [ServiceNow · Triggers](https://www.servicenow.com/docs/r/build-workflows/workflow-studio/flow-triggers.html) · [tests/runtime.test.ts](../../tests/runtime.test.ts)

### P04 · Route an independent decision to the right delegate

Wave 0 · Partial · Approver

- **Today** Managed gates can reject contributors and handle scoped approvals.
- **Test** Delegate a threshold decision for a date range. Revoke during review and require a new eligible approver. Reject self-approval and replay.
- **Agent** Summarize evidence, alternatives and conflicts. Leave the decision to the reviewer.
- **Carry over** Authority limits, delegation chains, reasons, votes and timestamps.

[ServiceNow · Workflow approval](https://www.servicenow.com/docs/r/servicenow-platform/approvals/c_GeneApprovalsUsingWorkflows.html) · [Salesforce · Approvals](https://trailhead.salesforce.com/content/learn/modules/business_process_automation/approvals) · [tests/customer.test.ts](../../tests/customer.test.ts)

### P05 · Preview and control an agent action

Wave 0 · Partial · Agent administrator

- **Today** Private proposals recheck authority and versions at confirmation with local and simulated-provider tests.
- **Test** Replay the same intent by persona, including hostile attachment text and stale evidence. Verify action, parameters, refusal, receipts and provider-off fallback.
- **Agent** Cite visible records, show the exact diff, request confirmation and offer a human handoff.
- **Carry over** Tool grants, versioned instructions, approved examples and audit policy.

[Salesforce · Agent evaluation](https://trailhead.salesforce.com/content/learn/modules/agentforce-agent-testing/set-up-testing-criteria) · [Salesforce · Agent access](https://trailhead.salesforce.com/content/learn/projects/quick-start-create-employee-agents-in-agentforce/grant-access-and-use-the-agents) · [tests/agent.test.ts](../../tests/agent.test.ts)

### P06 · Land a restartable snapshot with its relationships

Wave 0 · Partial · Migration engineer

- **Today** Incident packages resume by page hash. Verified runs retain author mappings, audience labels, source versions and file bytes. A disposable queue checks real read paths. The comparison switch affects staged history only.
- **Test** Stop mid-file, restart and reconcile each source ID, reference, timestamp, attachment checksum and denied field. No workflow fires while loading history.
- **Agent** Suggest mappings from metadata and quarantine ambiguous references.
- **Carry over** Schemas, choice codes, identities, relationships, journals and binaries.

[ServiceNow · Field mapping](https://www.servicenow.com/docs/r/integrate-applications/system-import-sets/t_CreatingAFieldMap.html) · [ServiceNow · Table API](https://www.servicenow.com/docs/r/api-reference/rest-apis/c_TableAPI.html) · [ServiceNow · Attachments](https://www.servicenow.com/docs/r/api-reference/rest-apis/c_AttachmentAPI.html) · [Salesforce · Bulk query](https://developer.salesforce.com/docs/platform/api-asynch/guide/query-create-job.html) · [tests/staging.test.ts](../../tests/staging.test.ts)

### P07 · Keep sources in sync through cutover and failback

Wave 0 · Partial · Integration owner

- **Today** Two isolated copies of a verified package support contiguous event replay, merge aliases, retained deletions, delivery receipts and writer changes in both directions. Live routing and external capture are untested.
- **Test** Recover a missing event, merge, delete and out-of-order correction. Reverse the writer switch and prove no update vanished or ran twice.
- **Agent** Explain conflicting versions and recommend which owner should resolve them.
- **Carry over** Watermarks, replay handles, revisions, tombstones, authority and acknowledgments.

[Salesforce · Change events](https://developer.salesforce.com/docs/platform/change-data-capture/guide/cdc-replication-steps.html) · [Workday · Change detection](https://doc.workday.com/workday-education/en-us/course-manuals/creating-and-securing-integrations/change-detection.html) · [Workday · Integration limits](https://doc.workday.com/admin-guide/en-us/manage-workday/tenant-configuration/it-administrator-resources/limitations-and-availability/dan1370797408285.html) · [tests/handoff.test.ts](../../tests/handoff.test.ts)

### P08 · Reconcile metrics across roles and periods

Wave 0 · Partial · Report owner

- **Today** Scoped aggregates and bounded record analysis exist.
- **Test** Reproduce a signed source report at a historical cutoff. Match totals, exclusions, drill-through and export visibility for manager and worker.
- **Agent** Explain a variance down to authorized source revisions.
- **Carry over** Metric definitions, fiscal calendar, dimensions, snapshots and report grants.

[Microsoft · Analytics permissions](https://learn.microsoft.com/power-bi/service-admin-rls) · [Salesforce · Deal history](https://trailhead.salesforce.com/content/learn/modules/introduction-to-revenue-intelligence-for-sales-cloud/review-deal-health-with-pipeline-inspection) · [tests/analysis.test.ts](../../tests/analysis.test.ts)

### P09 · Hand an agent conversation to a person

Wave 1 · Partial · Service desk lead

- **Today** Capacity-based chat routing and exclusive claims work locally.
- **Test** Transfer an authenticated conversation between queues during a disconnect, recover the waiting position and redact internal notes on reconnect.
- **Agent** Summarize the issue, capture consent to share and offer a named queue.
- **Carry over** Transcript visibility, presence, skills, pending claims and service clocks.

[ServiceNow · Live handoff](https://www.servicenow.com/docs/r/conversational-interfaces/virtual-agent/transfer-to-live-agent.html) · [Salesforce · Routing](https://trailhead.salesforce.com/content/learn/modules/service-cloud-platform-quick-look/deliver-omnichannel-service) · [tests/response.test.ts](../../tests/response.test.ts)

## Service delivery and technology

### S01 · Restore service and verify the fix

Wave 1 · Partial · Service desk analyst

- **Today** Callers can return or confirm a resolved incident.
- **Test** Resume an imported hold with the original clock, merge a duplicate, restore service and reopen on a failed fix. Match the caller and queue history.
- **Agent** Triage with matching knowledge, draft a resolution and ask the caller to confirm.
- **Carry over** Incident numbers, actors, cause codes, hold periods, public and private journals.

[ServiceNow · Incident closure](https://www.servicenow.com/docs/r/it-service-management/incident-management/resolve-and-close-an-incident.html) · [ServiceNow · SLA processing](https://www.servicenow.com/docs/r/it-service-management/service-level-management/c_SLAProcessing.html) · [tests/participants.test.ts](../../tests/participants.test.ts)

### S02 · Order and receive authorized equipment

Wave 1 · Partial · Employee

- **Today** A delegate can order an item through review and fulfillment. Pending orders support withdrawal.
- **Test** Order a laptop and an accessory. Cancel only the backordered line and preserve delivery evidence and cost for the other.
- **Agent** Check eligibility for the beneficiary, price alternatives and preview the request.
- **Carry over** Catalog versions, variable values, beneficiaries, item approvals and fulfillment tasks.

[ServiceNow · Requests](https://www.servicenow.com/docs/r/servicenow-platform/service-catalog/request-fulfillment.html) · [ServiceNow · Reclamation](https://www.servicenow.com/docs/r/it-asset-management/hardware-asset-management/reclaim-asset.html) · [tests/participants.test.ts](../../tests/participants.test.ts)

### S03 · Meet a business-hours commitment

Wave 1 · Partial · Service owner

- **Today** Each new incident can pin a weekday policy with a time zone and holiday exceptions. Deadlines account for holds, resolution and reopening. Agents can explain the clock. Split shifts and contract-based calendars remain open.
- **Test** Replay a Friday opening across a local holiday and daylight-saving change with two pauses and a priority change. Match source deadlines and breach notices.
- **Agent** Explain remaining business minutes and recommend an escalation.
- **Carry over** Schedules, zones, holidays, entitlement versions and elapsed segments.

[ServiceNow · SLA schedules](https://www.servicenow.com/docs/r/it-service-management/service-level-management/c_SLASchedule.html) · [ServiceNow · SLA time zones](https://www.servicenow.com/docs/r/it-service-management/service-level-management/c_TimeZonesInSLAs.html) · [ServiceNow · SLA processing](https://www.servicenow.com/docs/r/it-service-management/service-level-management/c_SLAProcessing.html) · [tests/service-calendar.test.ts](../../tests/service-calendar.test.ts)

### S04 · Publish, correct and retire a trusted answer

Wave 1 · Partial · Knowledge editor

- **Today** Reviewed articles, replacement, feedback and visibility checks exist.
- **Test** Schedule a reviewed replacement, withdraw a bad translation and verify all searches and agent citations respect the new audience immediately.
- **Agent** Propose an edit grounded in resolved cases and attribute each source.
- **Carry over** Article versions, locale, permissions, feedback, expiry and redirects.

[ServiceNow · Knowledge](https://www.servicenow.com/docs/r/yokohama/servicenow-platform/knowledge-management/r_KnowledgeWorkflows.html) · [tests/answers.test.ts](../../tests/answers.test.ts)

### S05 · Prevent repeated incidents

Wave 1 · Partial · Problem manager

- **Today** Problem fields and linked changes capture a cause and workaround.
- **Test** Connect recurring incidents to one known error, notify affected owners of the workaround, and reopen investigation if the fix fails.
- **Agent** Cluster related reports and suggest a cause with uncertainty visible.
- **Carry over** Problem links, impact, workaround versions and fix evidence.

[ServiceNow · Workarounds](https://www.servicenow.com/docs/r/it-service-management/problem-management/communicate-workaround.html) · [ServiceNow · Problem to change](https://www.servicenow.com/docs/r/it-service-management/problem-management/fix-a-change.html) · [tests/platform.test.ts](../../tests/platform.test.ts)

### S06 · Implement or back out a change

Wave 1 · Partial · Change manager

- **Today** Three routes, required plans and an approval gate exist.
- **Test** Catch a dependency freeze conflict, allow a separately reviewed emergency path and verify restoration after an unsuccessful release.
- **Agent** Show affected services, conflicting windows and rollback prerequisites.
- **Carry over** Change templates, approvals, blackout calendars, dependencies and test results.

[ServiceNow · Changes](https://www.servicenow.com/docs/r/it-service-management/change-management/normal-standard-emergency-states.html) · [ServiceNow · Discovery](https://www.servicenow.com/docs/r/it-operations-management/itom-visibility/itom-visibility-use-case-product-view.html) · [tests/platform.test.ts](../../tests/platform.test.ts)

### S07 · Manage a major incident through review

Wave 1 · Partial · Incident commander

- **Today** On-call dispatch, linked cases and outage calculations exist.
- **Test** Page the backup after nonresponse, change command during the outage and reconcile the public timeline to measured downtime and corrective work.
- **Agent** Maintain a cited timeline and draft role-specific status updates.
- **Carry over** Rotations, interruptions, affected services, messages and action owners.

[ServiceNow · Major incidents](https://www.servicenow.com/docs/r/it-service-management/service-operations-workspace/resolve-close-mim-sow.html) · [ServiceNow · Case escalation](https://www.servicenow.com/docs/r/customer-service-management/use-case-account-escalation.html) · [tests/response.test.ts](../../tests/response.test.ts)

### S08 · Identify devices and map dependent services

Wave 2 · Partial · Configuration manager

- **Today** Source precedence by field and serial matching feed a dependency graph.
- **Test** Reconcile renamed and replaced devices across two discovery sources. Quarantine ambiguous matches and prove stale imports cannot erase dependencies.
- **Agent** Explain conflicting observations and propose an identity match.
- **Carry over** Source IDs, classes, attribute authority, freshness and relationship types.

[ServiceNow · Identification](https://www.servicenow.com/docs/r/api-reference/rest-apis/c_IdentifyReconcileAPI.html) · [ServiceNow · Discovery](https://www.servicenow.com/docs/r/it-operations-management/itom-visibility/itom-visibility-use-case-product-view.html) · [tests/platform.test.ts](../../tests/platform.test.ts)

### S09 · Turn monitoring noise into actionable work

Wave 2 · Partial · Operations engineer

- **Today** Entered readings can raise one incident for a repeated critical alert.
- **Test** Replay a burst from two collectors and a delayed clear. Correlate a shared cause, suppress planned maintenance and keep unresolved work open.
- **Agent** Explain the alert group and propose an owner with supporting signals.
- **Carry over** Event keys, clock skew, maintenance windows and correlation rules.

[ServiceNow · Alert grouping](https://www.servicenow.com/docs/r/it-operations-management/event-management/Alert-Groups.html) · [tests/connect.test.ts](../../tests/connect.test.ts)

### S10 · Recover and redeploy equipment

Wave 2 · Partial · Asset custodian

- **Today** Holder confirmation and missing-device review exist.
- **Test** Handle an employee exit with a lost device and a returned device. Only release inspected stock and preserve the loss investigation.
- **Agent** List outstanding returns and propose a custody follow-up.
- **Carry over** Asset tags, serials, people, inventory movements and disposal evidence.

[ServiceNow · Reclamation](https://www.servicenow.com/docs/r/it-asset-management/hardware-asset-management/reclaim-asset.html) · [Workday · Termination](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/hire-and-terminate/hire-and-terminate-concepts/dan1370797453963.html) · [tests/response.test.ts](../../tests/response.test.ts)

### S11 · Optimize and reconcile software usage

Wave 2 · Partial · License manager

- **Today** Purchased and assigned counts expose shortages. Guided reviews track reclaim counts.
- **Test** Reconcile suites, overlapping rights and inactive users from actual usage. Reverse an incorrect reclamation and prove the entitlement balance.
- **Agent** Recommend candidates with usage dates and excluded exceptions.
- **Carry over** Contracts, publisher terms, installations, allocations and usage periods.

[ServiceNow · Software asset management](https://www.servicenow.com/docs/r/it-asset-management/software-asset-management/c_SAMOverview.html) · [tests/response.test.ts](../../tests/response.test.ts)

### S12 · Reserve a workspace and recover from a closure

Wave 2 · Partial · Workplace coordinator

- **Today** Delegated bookings and overlap checks support check-in.
- **Test** Resolve a recurring booking collision after a building closes without losing accommodations or duplicating calendar invites.
- **Agent** Find equivalent accessible rooms and propose a move.
- **Carry over** Sites, spaces, capacity, equipment, recurring exceptions and calendar IDs.

[ServiceNow · Workplace](https://www.servicenow.com/docs/r/employee-service-management/workplace-service-delivery/workplace-service-delivery-apps.html) · [tests/participants.test.ts](../../tests/participants.test.ts)

## Customer, sales and marketing

### C01 · Open a case for the right customer

Wave 1 · Partial · Customer support representative

- **Today** Contact and account-wide visibility differ. Customers can respond to a proposed solution.
- **Test** Receive a forwarded email and a portal duplicate. Correlate safely, verify the customer, resolve and reopen without exposing another account.
- **Agent** Find related cases within scope and draft a public reply.
- **Carry over** Account hierarchy, contacts, case IDs, email threads and file visibility.

[Salesforce · Routing](https://trailhead.salesforce.com/content/learn/modules/service-cloud-platform-quick-look/deliver-omnichannel-service) · [ServiceNow · Case escalation](https://www.servicenow.com/docs/r/customer-service-management/use-case-account-escalation.html) · [tests/participants.test.ts](../../tests/participants.test.ts)

### C02 · Apply the correct coverage and milestones

Wave 1 · Partial · Support manager

- **Today** Opening a case can check the entitlement account, status and expiration.
- **Test** Consume the last included case concurrently, apply a contract renewal and trigger separate first-response and resolution escalations.
- **Agent** Quote the coverage basis and alert the owner before a breach.
- **Carry over** Contract lines, entitled products, remaining units and milestone history.

[ServiceNow · Entitlements](https://www.servicenow.com/docs/r/customer-service-management/configure-csm-entitlements.html) · [Salesforce · Milestones](https://trailhead.salesforce.com/content/learn/projects/set-up-case-escalation-entitlements/create-entitlement-process) · [tests/platform.test.ts](../../tests/platform.test.ts)

### C03 · Maintain one customer across teams

Wave 2 · Partial · Account steward

- **Today** Conversion creates a stable contact, confirms reuse by normalized email and links the same contact to multiple accounts. Shared email addresses and reversible merges still need resolution.
- **Test** Handle two people with one email, a person with two companies and a mistaken merge. Restore links and grants on split.
- **Agent** Rank possible matches with field provenance and ask for a decision.
- **Carry over** Account and contact IDs, affiliations, teams, consent and merge history.

[Salesforce · Identity resolution](https://trailhead.salesforce.com/content/learn/modules/data-and-identity-in-salesforce-cdp/select-identity-resolution-match-rules) · [Salesforce · Duplicate control](https://trailhead.salesforce.com/content/learn/modules/contact-and-account-settings-in-nonprofit-success-pack/merge-duplicate-contacts-and-accounts-npsp) · [tests/revenue.test.ts](../../tests/revenue.test.ts)

### C04 · Qualify and convert a lead

Wave 2 · Partial · Sales representative

- **Today** A qualified lead can close into an active or new account, a linked contact and an optional deal in one replayable transaction. The agent previews new contacts and diverts email matches to manual review. C09 covers attribution across recorded campaign touches in the hosted beta and portable demo.
- **Test** Convert into an existing company, create a distinct contact and optionally a deal. Retry without duplicating activities or losing campaign credit.
- **Agent** Explain duplicate candidates and preview exactly which records will change.
- **Carry over** Lead source, campaigns, activity timeline, owners and conversion mappings.

[Salesforce · Lead conversion](https://trailhead.salesforce.com/content/learn/modules/prospect-tracking-with-salesforce-leads-quick-look/track-prospects-with-salesforce-leads) · [Salesforce · Campaigns](https://trailhead.salesforce.com/content/learn/modules/campaign_basics/campaigns_basics_unit_3) · [tests/revenue.test.ts](../../tests/revenue.test.ts)

### C05 · Manage a deal from qualification to win or loss

Wave 2 · Partial · Account executive

- **Today** Opportunity stages and quote acceptance feed the pipeline. Snapshots preserve owner, stage, amount, probability and expected close. Split credit and arbitrary historical reconstruction remain open.
- **Test** Move a deal backward, split credit between sellers, close lost with reason and reproduce pipeline as of the prior week.
- **Agent** Identify missing next steps and summarize what changed since review.
- **Carry over** Stage histories, products, probabilities, splits, activities and currencies.

[Salesforce · Opportunity stages](https://trailhead.salesforce.com/content/learn/modules/leads_opportunities_lightning_experience/work-your-opportunities) · [Salesforce · Deal history](https://trailhead.salesforce.com/content/learn/modules/introduction-to-revenue-intelligence-for-sales-cloud/review-deal-health-with-pipeline-inspection) · [tests/revenue.test.ts](../../tests/revenue.test.ts)

### C06 · Forecast bookings and manage quotas

Wave 2 · Partial · Sales leader

- **Today** Monthly targets are revisioned by seller. Saved forecasts retain deal-level changes, exact weighted amounts and exclusions. Territory rollups, split credit, fiscal periods and controlled overrides remain open.
- **Test** Roll up territory forecasts, handle a mid-quarter reassignment and trace a manager override without double-counting a split deal.
- **Agent** Explain movement versus last submission and identify the contributing deals.
- **Carry over** Fiscal periods, territories, quotas, overrides and historical snapshots.

[Salesforce · Forecasts](https://trailhead.salesforce.com/content/learn/modules/revenue-intelligence-setup/review-your-collaborative-forecasts-setup) · [Salesforce · Forecast hierarchy](https://trailhead.salesforce.com/content/learn/modules/sales-forecasting/configure-sales-forecasting-in-salesforce) · [tests/revenue.test.ts](../../tests/revenue.test.ts)

### C07 · Register and protect a partner deal

Wave 2 · Partial · Channel manager

- **Today** Registration can gate a linked opportunity.
- **Test** Resolve competing registrations, expire exclusivity and verify partner users see only approved deal details and their own referrals.
- **Agent** Surface conflict evidence and propose a routing decision.
- **Carry over** Partner organizations, territory rules, protected dates and referrals.

[Salesforce · Partner sales](https://trailhead.salesforce.com/content/learn/modules/channel-management-and-partner-portal-strategy/manage-and-grow-your-channel) · [shared/guides.ts](../../shared/guides.ts)

### C08 · Honor consent across channels

Wave 2 · Partial · Marketing operations

- **Today** A guided sequence checks contact permission and stop requests.
- **Test** Revoke email consent during a campaign, retain permitted service notices and prevent sends from every queued campaign after revocation.
- **Agent** Explain allowed purposes and flag contacts with ambiguous evidence.
- **Carry over** Contact points, purposes, evidence, source and withdrawal timestamps.

[Salesforce · Consent](https://trailhead.salesforce.com/content/learn/modules/consent-management-fundamentals-for-marketing-cloud-next/get-started-with-consent-management) · [shared/guides.ts](../../shared/guides.ts)

### C09 · Run and attribute a multistep campaign

Wave 3 · Partial · Campaign manager

- **Today** Campaigns use systematic holdouts, recorded responses and conversion stops. Influence splits each live opportunity by distinct campaign with exact cent totals. Delivery, consent imports and statistical lift analysis remain open.
- **Test** Run a holdout, branch on a response, stop after conversion and reconcile multi-campaign influence to unique deal totals.
- **Agent** Preview audience exclusions and explain attribution changes.
- **Carry over** Audience versions, campaign members, events, suppression lists and influence rules.

[Salesforce · Journeys](https://trailhead.salesforce.com/content/learn/modules/journey-builder-campaigns/build-a-journey-campaign) · [Salesforce · Campaigns](https://trailhead.salesforce.com/content/learn/modules/campaign_basics/campaigns_basics_unit_3) · [tests/company-programs.test.ts](../../tests/company-programs.test.ts)

### C10 · Configure and approve a complex quote

Wave 3 · Partial · Sales operations

- **Today** One product, quantity, discount, review, authorized buyer decision and expiry checks work.
- **Test** Enforce bundle compatibility, quantity tiers and negotiated currency. Reprice one line after approval and require a fresh decision.
- **Agent** Compare permitted offers and explain every price and exception.
- **Carry over** Catalog revisions, price books, bundles, discount tiers and quote versions.

[Salesforce · Bundle discounts](https://trailhead.salesforce.com/content/learn/modules/discounting-tools-in-salesforce-cpq/explore-discount-options-within-bundles) · [Salesforce · Revenue](https://trailhead.salesforce.com/content/learn/modules/agentforce-revenue-management-quick-look/get-to-know-agentforce-revenue-management) · [tests/participants.test.ts](../../tests/participants.test.ts)

### C11 · Fulfill, cancel and return an order

Wave 3 · Partial · Order manager

- **Today** One accepted quote can produce an order with buyer tracking.
- **Test** Split two lines across warehouses, cancel one shipment and return part of the other. Reconcile available stock and credits.
- **Agent** Show delivery choices and propose a return tied to the original line.
- **Carry over** Order lines, allocations, shipments, returns and refund references.

[Salesforce · Fulfillment](https://trailhead.salesforce.com/content/learn/modules/om-salesforce-order-management/om-streamline-order-fulfillment-payment) · [Salesforce · Order changes](https://trailhead.salesforce.com/content/learn/modules/om-salesforce-order-management/om-use-order-summaries) · [tests/participants.test.ts](../../tests/participants.test.ts)

### C12 · Amend and renew subscriptions

Wave 3 · Partial · Renewal manager

- **Today** An agreement line can expand through the same end month, reduce unused seats against an open invoice and renew remaining seats once. Original terms stay attached to posted journals. Usage, daily proration and automatic entitlements are open.
- **Test** Co-term a seat expansion, apply a downgrade credit and renew only eligible lines once. Retain original signed terms.
- **Agent** Show change cost and downstream entitlement effects for review.
- **Carry over** Contract lines, service periods, renewal terms, amendments and usage.

[Salesforce · Amendments](https://trailhead.salesforce.com/content/learn/projects/simplify-home-security-subscription-renewals/amend-a-contract) · [Salesforce · Renewals](https://trailhead.salesforce.com/content/learn/modules/sf_cpq/sf_cpq_manage_contracts_renewals) · [Stripe · Subscription changes](https://docs.stripe.com/api/subscriptions/update?api-version=2025-04-30.basil) · [tests/receivables.test.ts](../../tests/receivables.test.ts)

### C13 · Schedule and reschedule field work

Wave 3 · Partial · Dispatcher

- **Today** Dispatch checks assignee and overlapping visits.
- **Test** Find an eligible technician by skill, parts, travel time and promised window. Replan on sickness without double-booking.
- **Agent** Compare schedules by missed promises and travel time.
- **Carry over** Territories, skills, shifts, routes, assets and parts reservations.

[Salesforce · Optimization](https://trailhead.salesforce.com/content/learn/modules/field-service-lightning-optimization/explore-optimization) · [Salesforce · Field inventory](https://trailhead.salesforce.com/content/learn/modules/field_service_basics/field_service_basics_intro) · [tests/participants.test.ts](../../tests/participants.test.ts)

### C14 · Complete a visit without connectivity

Wave 3 · Partial · Field technician

- **Today** Assigned visit steps and reviewed travel actions exist. The UI can queue a local draft.
- **Test** After offline parts use, reconnect to a reassigned visit. Preserve evidence without charging parts twice or leaking the new assignment.
- **Agent** Summarize conflicts and present a safe retry to the dispatcher.
- **Carry over** Appointments, mobile authorizations, offline operations, evidence and inventory.

[Salesforce · Field mobile](https://trailhead.salesforce.com/content/learn/modules/field-service-mobile/set-up-a-mobile-worker) · [Salesforce · Field inventory](https://trailhead.salesforce.com/content/learn/modules/field_service_basics/field_service_basics_intro) · [tests/participants.test.ts](../../tests/participants.test.ts)

## People and workforce

### H01 · Resolve a confidential employee inquiry

Wave 1 · Partial · HR specialist

- **Today** Delegated intake distinguishes the requester from the subject. People Ops cases are private.
- **Test** Limit an investigation to named specialists, reassign after a conflict and deny unrelated HR staff, managers and the subject.
- **Agent** Route by topic and propose a redacted reply.
- **Carry over** Subject, requester, category, restrictions, notes and retention holds.

[ServiceNow · HR restrictions](https://www.servicenow.com/docs/r/employee-service-management/hr-service-delivery/hr-coe-security-policies.html) · [ServiceNow · HR cases](https://www.servicenow.com/docs/r/employee-service-management/hr-service-delivery/c_HRCaseManagement.html) · [tests/participants.test.ts](../../tests/participants.test.ts)

### H02 · Maintain worker and position history

Wave 2 · Partial · HR partner

- **Today** One active position per worker has dated assignment history, recorded time, pending reservations and reviewed transfers. Concurrent jobs and corrections after application remain open.
- **Test** Record concurrent jobs, a future transfer and a backdated correction. Reproduce both what was effective and what was known on either date.
- **Agent** Explain organizational changes and identify decisions at risk.
- **Carry over** Person, employment and position keys, organization hierarchy, entities and dated revisions.

[Workday · Worker transfer](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/change-job/new-change-job/dan1370797455532.html) · [Workday · Corrections](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/staffing-history/dan1370797155471.html) · [tests/staffing.test.ts](../../tests/staffing.test.ts)

### H03 · Open and fill an approved position

Wave 2 · Partial · Recruiter

- **Today** An independent manager approves headcount. Internal applicants can apply or withdraw per position. Screening and interview dates lead to an offer and a filled seat. External sourcing and interview coordination are open.
- **Test** Approve headcount, post, screen and interview. Withdraw one application while retaining another for the same person. Close the filled slot.
- **Agent** Schedule interviews and collect missing information. Leave selection to people.
- **Carry over** Headcount authority, requisitions, applicants, permissions and stage history.

[Workday · Requisitions](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/job-requisitions/dan1370797162029.html) · [Workday · Recruiting](https://doc.workday.com/admin-guide/en-us/human-capital-management/recruiting/recruiting-setup/san1412355600558.html) · [tests/hiring.test.ts](../../tests/hiring.test.ts)

### H04 · Convert an accepted offer to a hire

Wave 2 · Partial · Recruiter

- **Today** People Ops can replace an offer. Only the latest revision can be accepted. Starting an accepted hire creates one assignment and onboarding journey together. Rehire and rescission are open.
- **Test** Revise compensation, invalidate a prior offer and create only one employment and onboarding event on acceptance. Handle a returning worker.
- **Agent** Check offer conditions and draft the handoff for HR approval.
- **Carry over** Prehire links, offers, acceptance evidence and previous worker IDs.

[Workday · Recruiting](https://doc.workday.com/admin-guide/en-us/human-capital-management/recruiting/recruiting-setup/san1412355600558.html) · [Workday · Hire](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/hire-and-terminate/dan1370797156321.html) · [tests/hiring.test.ts](../../tests/hiring.test.ts)

### H05 · End employment and support rehire

Wave 2 · Partial · HR operations

- **Today** Offboarding tasks and managed account removal and return are separate.
- **Test** At the correct site time stop access, remove delegations and hand over work. Rescind before exit without revoking prematurely.
- **Agent** Inventory assignments, credentials and assets with accountable owners.
- **Carry over** Termination, rescission, notice dates, identities, assets and outstanding work.

[Workday · Termination](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/hire-and-terminate/hire-and-terminate-concepts/dan1370797453963.html) · [Microsoft · Identity lifecycle](https://learn.microsoft.com/en-us/entra/id-governance/what-are-lifecycle-workflows) · [ServiceNow · Lifecycle](https://www.servicenow.com/docs/r/employee-service-management/lifecycle-events/define-lifecycle-event-process.html) · [tests/customer.test.ts](../../tests/customer.test.ts)

### H06 · Convert a contractor to an employee

Wave 2 · Partial · Workforce administrator

- **Today** A conversion reserves a vacant position and the existing account. Manager approval, an access receipt and a directory check precede hiring and journey creation. Vendor cancellation and remote permission revocation need external evidence.
- **Test** End the vendor contract and start employment without duplicate identities, lingering permissions or double-counted headcount.
- **Agent** Flag overlapping contracts and propose identity links.
- **Carry over** Contingent worker IDs, supplier, contracts and ongoing assignments.

[Workday · Conversion](https://doc.workday.com/admin-guide/en-us/human-capital-management/staffing/contingent-worker-staffing/dan1370797156671.html) · [tests/company-people.test.ts](../../tests/company-people.test.ts)

### H07 · Request, change and cancel leave

Wave 3 · Partial · Employee

- **Today** Fixed annual allowances support weekday requests, holiday exclusions, reservation, manager review and withdrawal. Accruals, partial days, carryover and payroll integration remain open.
- **Test** Accrue across year end, apply carryover caps, correct an approved half day and reconcile payroll input to the displayed balance.
- **Agent** Explain the calculation and propose eligible dates.
- **Carry over** Plans, eligibility, opening balances, accruals, booked days and calendars.

[Workday · Time off](https://doc.workday.com/admin-guide/en-us/human-capital-management/absence/time-off/set-up-time-off/hui1582540877280.html) · [Workday · Absence and time](https://doc.workday.com/admin-guide/en-us/human-capital-management/time-tracking/time-tracking-payroll-and-absence/dan1370796796017.html) · [tests/staffing.test.ts](../../tests/staffing.test.ts)

### H08 · Approve and correct time worked

Wave 3 · Partial · Time approver

- **Today** Workers report completed UTC intervals with breaks. Managers review corrections separately. An export groups approved changes by start month and preserves prior batches. H15 and H16 cover fictional hourly pay calculations in the hosted beta and portable demo. Punch capture and statutory payroll remain open.
- **Test** Resolve an overnight missed punch, remove overlap with leave and post a corrected prior period once.
- **Agent** Flag conflicts and show the effect of each correction.
- **Carry over** Time blocks, zones, premiums, approvals, closed periods and pay codes.

[Workday · Time tracking](https://doc.workday.com/admin-guide/en-us/workday-feature-descriptions/workday-workforce-management/future--time-tracking.html) · [Workday · Absence and time](https://doc.workday.com/admin-guide/en-us/human-capital-management/time-tracking/time-tracking-payroll-and-absence/dan1370796796017.html) · [tests/timekeeping.test.ts](../../tests/timekeeping.test.ts)

### H09 · Publish staffing schedules and handle swaps

Wave 3 · Partial · Shift manager

- **Today** Managers schedule future shifts against verified skills. Acceptance rechecks coverage, overlapping shifts and reserved leave. A substitute can report the completed shift. Demand planning and rest rules are open.
- **Test** Cover demand by skill and availability, reject a swap that breaks coverage and propagate an accepted swap to time entry.
- **Agent** Offer feasible swaps and show any uncovered shifts.
- **Carry over** Demand, shift templates, availability, skills and swaps.

[Workday · Scheduling](https://www.workday.com/en-us/products/workforce-management/scheduling.html) · [tests/timekeeping.test.ts](../../tests/timekeeping.test.ts)

### H10 · Manage enrollment and life events

Wave 3 · Partial · Benefits specialist

- **Today** Workers submit dated coverage and dependent changes. Eligibility dates, event windows, simulated carrier responses and reversals feed pay inputs. Carrier exchange, plan rules and dependent verification remain open.
- **Test** Recalculate eligibility after a life event, change dependents, reconcile carrier acknowledgment and reverse an incorrect deduction input.
- **Agent** Explain options from the applicable plan and flag missing documents.
- **Carry over** Plan years, dependents, elections, event dates and carrier results.

[Workday · Benefits](https://doc.workday.com/admin-guide/en-us/workday-feature-descriptions/workday-human-capital-management/future--benefits.html) · [tests/company-people.test.ts](../../tests/company-people.test.ts)

### H11 · Allocate and approve merit and bonuses

Wave 3 · Partial · Compensation manager

- **Today** Budgeted USD merit is prorated by service days. Bonus and threshold exceptions require independent review before private publication. Effective salary updates, market ranges and additional currencies remain open.
- **Test** Prorate awards, enforce currency and budget limits, route exceptions and publish statements only after approval.
- **Agent** Model budget alternatives without choosing recipients or awards.
- **Carry over** Bands, plans, eligibility, ratings, rates and award history.

[Workday · Merit matrix](https://doc.workday.com/admin-guide/en-us/human-capital-management/compensation/set-up-compensation-reviews/dan1370796711847.html) · [Workday · Calibration](https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/talent-and-performance-calibration/tre1453753298823.html) · [tests/company-people.test.ts](../../tests/company-people.test.ts)

### H12 · Certify required training

Wave 3 · Partial · Learning coordinator

- **Today** Lessons, acknowledgments and team development reviews provide limited evidence.
- **Test** Enroll a cohort, verify a prerequisite and assessment, expire certification and assign recertification to eligible workers.
- **Agent** Recommend required courses and remind overdue learners.
- **Carry over** Course versions, enrollment, attempts, completions and certification dates.

[Workday · Learning](https://doc.workday.com/admin-guide/en-us/human-capital-management/learning/learning-content/fmy1549361902097.html) · [shared/guides.ts](../../shared/guides.ts)

### H13 · Calibrate performance and plan succession

Wave 3 · Partial · Talent lead

- **Today** A manager supplies a rating, People Ops records calibration and holds a private succession slate. Workers see the released rating. Broader calibration panels and succession histories remain open.
- **Test** Collect manager input, calibrate ratings, restrict successor slates and preserve prior ratings after an org change.
- **Agent** Schedule overdue reviews and summarize evidence without ranking people.
- **Carry over** Goals, reviews, calibration groups, nominations and confidentiality rules.

[Workday · Calibration](https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/talent-and-performance-calibration/tre1453753298823.html) · [Workday · Succession](https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/succession/tre1456350736583.html) · [tests/company-people.test.ts](../../tests/company-people.test.ts)

### H14 · Reconcile headcount and hiring cost to budget

Wave 3 · Partial · Workforce planner

- **Today** Approved open and filled positions show annual ceilings, committed pay and calendar-year salary estimates in whole USD. Vacancies use planned starts. Department budgets, benefits and scenario transfers remain open.
- **Test** Delay hiring, transfer vacancies and reconcile filled and open seats to approved salary budgets.
- **Agent** Explain cost variance by date, vacancy and rate.
- **Carry over** Positions, staffing plans, pay assumptions, cost centers and versions.

[Workday · Workforce plans](https://www.workday.com/en-us/products/adaptive-planning/workforce-planning/overview.html) · [Workday · Org scenarios](https://www.workday.com/en-us/products/adaptive-planning/scenario-modeling-software.html) · [tests/hiring.test.ts](../../tests/hiring.test.ts)

### H15 · Calculate, approve and settle pay

Wave 4 · Partial · Payroll processor

- **Today** A synthetic hourly calculation compares wages, bonus, deductions and net against supplied parallel results. Exceptions block journals. Controller approval and settlement references are separate. Jurisdiction rules, filings and live payroll rails remain open.
- **Test** For one jurisdiction, match parallel results by worker and component, hold an exception, release once and reconcile settlement and accounting receipts.
- **Agent** Explain prior-period differences without changing pay or releasing funds.
- **Carry over** Year-to-date balances, earnings, deductions, elections, pay groups and payment IDs.

[Workday · Payroll overview](https://doc.workday.com/workday-education/en-us/course-manuals/payroll-for-administrators/payroll-overview.html) · [tests/company-people.test.ts](../../tests/company-people.test.ts)

### H16 · Correct prior pay and issue an off-cycle result

Wave 4 · Partial · Payroll controller

- **Today** Effective rates identify settled months to recheck. Corrections use component deltas and reconcile linked reversals and year totals. Cross-year tax adjustment and off-cycle bank delivery remain open.
- **Test** Apply a backdated rate, trace affected periods and pay only the net difference. Reconcile a reversal and year-to-date totals after retry.
- **Agent** Trace adjustments to source changes for independent review.
- **Carry over** Historical results, effective inputs, corrections and cutoffs.

[Workday · Retro results](https://doc.workday.com/admin-guide/en-us/payroll/retroactive-payroll/review-retroactive-payroll-results/axk1552083088844.html) · [Workday · Off-cycle pay](https://doc.workday.com/workday-education/en-us/course-manuals/payroll-for-administrators/retro-and-off-cycle-processing.html) · [tests/company-people.test.ts](../../tests/company-people.test.ts)

## Procurement and finance

### F01 · Onboard a supplier and approve profile changes

Wave 3 · Partial · Procurement administrator

- **Today** Supplier records and version-bound partner changes exist.
- **Test** Detect duplicate legal entities, separate sensitive account verification and block pending changes after a profile edit.
- **Agent** Compare submissions with approved evidence and flag discrepancies.
- **Carry over** Supplier sites, contacts, terms, verification evidence and prior changes.

[Workday · Sourcing](https://www.workday.com/en-us/products/spend-management.html) · [ServiceNow · Third parties](https://www.servicenow.com/docs/r/governance-risk-compliance/third-party-risk-management/tprm-assessing-tpr.html) · [tests/participants.test.ts](../../tests/participants.test.ts)

### F02 · Run a competitive sourcing event

Wave 3 · Partial · Sourcing manager

- **Today** A sourcing request can lead to a purchase or contract.
- **Test** Freeze bid criteria, receive confidential bids, disqualify a late bid and trace a split award to purchase lines.
- **Agent** Compare compliant bids with the frozen rubric and cite evidence.
- **Carry over** Rounds, bidders, responses, scorecards, approvals and awards.

[Workday · Sourcing](https://www.workday.com/en-us/products/spend-management.html) · [shared/catalog.ts](../../shared/catalog.ts)

### F03 · Requisition, approve and amend a purchase

Wave 3 · Partial · Buyer

- **Today** A reviewed single-product purchase can post a stock movement.
- **Test** Reserve budget across cost centers, amend a line above threshold and require reapproval before dispatch. Release any unused commitment.
- **Agent** Compare contracted options and preview budget effects.
- **Carry over** Requisitions, price terms, distributions, commitments and revisions.

[Workday · Buying](https://www.workday.com/en-us/products/spend-management/procure-to-pay.html) · [tests/runtime.test.ts](../../tests/runtime.test.ts)

### F04 · Partially receive, inspect and return goods

Wave 3 · Partial · Receiving clerk

- **Today** Multiple deliveries can record accepted quantities, rejected serial notes and returns. Idempotent stockroom movements distinguish received and unbilled quantities. Per-serial custody and post-payment returns remain open.
- **Test** Receive two shipments, reject a damaged serial, retry the first shipment and reconcile accepted units to the invoice basis.
- **Agent** Highlight discrepancies and draft a return.
- **Carry over** Order lines, shipment IDs, receipts, inspections and returns.

[Workday · Receiving](https://doc.workday.com/workday-education/en-us/course-manuals/procure-to-pay-for-administrators/receiving-and-returns.html) · [tests/company-finance.test.ts](../../tests/company-finance.test.ts)

### F05 · Match supplier bills and resolve exceptions

Wave 3 · Partial · Accounts payable analyst

- **Today** Single-product receipts support several exact-price invoices against remaining quantities. Duplicate supplier references are blocked and posted matches can feed a payment batch. Tolerance approvals and post-payment credits remain open.
- **Test** Match multiple invoices to receipt lines, block duplicates, route tolerance exceptions and apply a credit without reusing consumed quantity.
- **Agent** Explain price, tax and quantity differences with evidence.
- **Carry over** Supplier invoice keys, lines, receipt allocations, holds and credits.

[Workday · Matching](https://doc.workday.com/workday-education/en-us/course-manuals/procure-to-pay-for-administrators/matching.html) · [Workday · Supplier invoices](https://doc.workday.com/admin-guide/en-us/financial-management/supplier-accounts/invoicing-and-payables/dan1370796846553.html) · [tests/company-finance.test.ts](../../tests/company-finance.test.ts)

### F06 · Settle payables and reconcile bank activity

Wave 4 · Partial · Treasurer

- **Today** Reviewed purchases feed simulated batches with separate release, timeout inquiry, rejection retry, unique statement references and clearing journals. Bank transmission and imported statement matching remain open.
- **Test** Prepare a payment batch, separate release authority, recover a timeout by inquiry and reconcile a rejection without paying twice.
- **Agent** Flag unusual payee changes for independent review.
- **Carry over** Payment runs, beneficiary verification, bank references, acknowledgments and statements.

[Workday · Bank matching](https://doc.workday.com/admin-guide/en-us/financial-management/cash/bank-account-reconciliation-setup/dan1370796828146.html) · [Workday · Finance](https://www.workday.com/en-us/products/financial-management.html) · [tests/company-finance.test.ts](../../tests/company-finance.test.ts)

### F07 · Submit and correct expenses

Wave 3 · Partial · Employee

- **Today** A worker splits a card charge or personal purchase using statement amounts. A manager can return it for correction. Separate posting review checks payment evidence, and duplicate files and payment references are blocked. External card feeds and settlement remain open.
- **Test** Match a card charge to a foreign receipt, split a personal expense and prevent duplicate reimbursement after resubmission.
- **Agent** Extract a draft and cite policy exceptions.
- **Carry over** Card feeds, receipts, rates, policy versions and reimbursement status.

[Workday · Expenses](https://doc.workday.com/admin-guide/en-us/financial-management/expenses/ufk1583490690220.html) · [tests/expenses.test.ts](../../tests/expenses.test.ts)

### F08 · Bill a customer and issue credit

Wave 4 · Partial · Revenue accountant

- **Today** A controller posts customer invoices and credits through balanced journals in one book currency. Receivables and deferred balances reconcile to control accounts. Tax, document delivery and paid refunds are open.
- **Test** Bill milestones independently of recognition, post a credit memo and reconcile open customer items by currency.
- **Agent** Show billable lines and explain withheld items.
- **Carry over** Contracts, milestones, tax treatment, invoice lines and open items.

[Workday · Customer contracts](https://doc.workday.com/admin-guide/en-us/financial-management/revenue/customer-contracts/dan1370797700631.html) · [Salesforce · Revenue](https://trailhead.salesforce.com/content/learn/modules/agentforce-revenue-management-quick-look/get-to-know-agentforce-revenue-management) · [tests/receivables.test.ts](../../tests/receivables.test.ts)

### F09 · Apply cash and collect overdue invoices

Wave 4 · Partial · Collections analyst

- **Today** Posted receipts can be split across open invoices for one customer. Month-end aging, unapplied cash and linked reversals reconcile across closed periods. Bank matching, disputes and collection campaigns remain open.
- **Test** Split a remittance, hold unapplied cash, challenge a short payment and reverse a failed deposit. Tie aging to control totals.
- **Agent** Suggest matches with uncertainty and draft a reminder.
- **Carry over** Receipts, allocations, disputes, write-off approvals and bank references.

[Workday · Cash application](https://doc.workday.com/admin-guide/en-us/financial-management/customer-accounts/customer-payments/zpo1575680014825.html) · [Workday · Bank matching](https://doc.workday.com/admin-guide/en-us/financial-management/cash/bank-account-reconciliation-setup/dan1370796828146.html) · [tests/receivables.test.ts](../../tests/receivables.test.ts)

### F10 · Post and reverse balanced journals

Wave 4 · Partial · Controller

- **Today** Single-currency books validate amounts in minor units and require independent posting. Period locks, immutable decisions, trial balances and linked reversals are implemented. The chart and supported currencies are fixed.
- **Test** Balance each book and currency at governed precision, reject duplicate and closed-period postings and link reversal lines to originals.
- **Agent** Draft a journal from evidence and explain validation failures.
- **Carry over** Chart, books, dimensions, periods, rates, opening balances and journals.

[Workday · Journals](https://doc.workday.com/admin-guide/en-us/financial-management/financial-accounting/journals/dan1370796977663.html) · [Workday · Period close](https://doc.workday.com/admin-guide/en-us/financial-management/financial-accounting/period-and-year-close/dan1370796981162.html) · [tests/ledger.test.ts](../../tests/ledger.test.ts)

### F11 · Close and consolidate multiple entities

Wave 4 · Partial · Group controller

- **Today** Closed ledgers translate at supplied rates with rounding and limited paired eliminations. The controller can lock and reopen the group while preserving prior snapshots. Entity reopen, rule-driven eliminations and statutory reporting remain open.
- **Test** Lock subledgers, translate results, eliminate intercompany balances and reconcile statements. Reopen under authority and reproduce both versions.
- **Agent** Explain intercompany differences and missing attestations.
- **Carry over** Ownership, rates, eliminations, trial balances and certifications.

[Workday · Consolidation](https://www.workday.com/en-us/products/financial-management/close-consolidate.html) · [Workday · Period close](https://doc.workday.com/admin-guide/en-us/financial-management/financial-accounting/period-and-year-close/dan1370796981162.html) · [tests/company-finance.test.ts](../../tests/company-finance.test.ts)

### F12 · Recognize revenue over performance periods

Wave 4 · Partial · Revenue controller

- **Today** Monthly service schedules calculate earned amounts with cumulative rounding and separate controller approval. Seat reductions adjust prospective service months. Allocation across bundled obligations remains open.
- **Test** Allocate a bundle, recognize over time, account for a modification and tie deferred balances to the ledger.
- **Agent** Explain changes and cite performance evidence for review.
- **Carry over** Modifications, obligations, allocations, schedules and posted amounts.

[Workday · Customer contracts](https://doc.workday.com/admin-guide/en-us/financial-management/revenue/customer-contracts/dan1370797700631.html) · [tests/receivables.test.ts](../../tests/receivables.test.ts)

### F13 · Capitalize, depreciate and dispose of equipment

Wave 4 · Partial · Asset accountant

- **Today** USD hardware books capture cost, monthly straight-line depreciation, center changes, disposals and linked reversals. Cross-book synchronization, tax schedules and impairment remain open.
- **Test** Depreciate from in-service date, transfer cost centers and reconcile disposal and a corrected retirement across books.
- **Agent** Explain book versus physical inventory differences.
- **Carry over** Registers, useful lives, depreciation and disposal proceeds.

[Workday · Disposal](https://doc.workday.com/admin-guide/en-us/financial-management/business-assets/asset-lifecycle-management/reference--dispose-of--remove--or-delete-assets.html) · [Workday · Finance](https://www.workday.com/en-us/products/financial-management.html) · [tests/company-finance.test.ts](../../tests/company-finance.test.ts)

### F14 · Cost and bill project work

Wave 4 · Partial · Project accountant

- **Today** Approved time, dated hourly rates, a fee cap and later corrections drive margin, utilization and ledger invoice or credit proposals. Earned or paid adjustments and allocation of a single time card across projects remain open.
- **Test** Apply dated rates and a fee cap, correct approved time and tie utilization, margin and receivables to one project.
- **Agent** Identify unbilled work and show the billing basis.
- **Carry over** Project hierarchy, resources, rates, time, expenses and billable balances.

[Workday · Projects](https://doc.workday.com/admin-guide/en-us/financial-management/projects/dan1370796778659.html) · [Workday · Project billing](https://doc.workday.com/admin-guide/en-us/financial-management/project-billing/sel1431474774941.html) · [tests/company-finance.test.ts](../../tests/company-finance.test.ts)

## Governance and delivery

### G01 · Fund and replan a project portfolio

Wave 2 · Partial · Portfolio director

- **Today** Annual scenarios compare funding options and detect stale proposals.
- **Test** Model multi-year skill constraints, approve funding, reverse a canceled investment and release capacity without changing the original forecast.
- **Agent** Compare options against budget and constrained roles.
- **Carry over** Goals, demands, dependencies, forecasts, skills and commitments.

[ServiceNow · Capacity](https://www.servicenow.com/docs/r/xanadu/it-business-management/portfolio-management/single-multiyear-planning-ovw.html?contentId=vPjzT473qGnjUtw2w9Chdg) · [ServiceNow · Scenario approval](https://www.servicenow.com/docs/r/it-business-management/scenario-planning-in-spw/approve-a-scenario-in-strategic-planning.html) · [tests/response.test.ts](../../tests/response.test.ts)

### G02 · Test controls and close findings

Wave 2 · Partial · Auditor

- **Today** Failed controls can open issues and asset evidence requests record review.
- **Test** Freeze the test population, sample evidence, assign deficiencies, independently retest fixes and reproduce the signed work papers.
- **Agent** Identify missing evidence and draft the test index.
- **Carry over** Control versions, population, samples, tests and attestations.

[ServiceNow · Control tests](https://www.servicenow.com/docs/r/governance-risk-compliance/audit-management/c_AuditTesting.html) · [ServiceNow · Engagements](https://www.servicenow.com/docs/r/zurich/governance-risk-compliance/audit-management/c_Engagements.html) · [shared/guides.ts](../../shared/guides.ts)

### G03 · Assess a third party and approve an exception

Wave 2 · Partial · Vendor risk lead

- **Today** Vendor assessment records hold questionnaire text and a score.
- **Test** Send and reissue a restricted questionnaire, validate evidence, expire an exception and block renewal pending review.
- **Agent** Summarize outstanding questions and recommend an accountable owner.
- **Carry over** Supplier hierarchy, engagement scope, responses, evidence and expiry.

[ServiceNow · Third parties](https://www.servicenow.com/docs/r/governance-risk-compliance/third-party-risk-management/tprm-assessing-tpr.html) · [shared/catalog.ts](../../shared/catalog.ts)

### G04 · Exercise and recover a business service

Wave 2 · Partial · Continuity manager

- **Today** Local exercises compare entered results with recovery targets.
- **Test** Rehearse loss of a dependency, recover on a separate host, evidence recovery time and data loss, then retest missed targets.
- **Agent** Prepare the exercise timeline and flag missing proof.
- **Carry over** Dependencies, plan versions, target revisions, measured results and actions.

[ServiceNow · Exercises](https://www.servicenow.com/docs/r/governance-risk-compliance/performing-tasks-to-manage-exercise-events.html) · [tests/response.test.ts](../../tests/response.test.ts)

### G05 · Coordinate a restricted security response

Wave 2 · Partial · Incident coordinator

- **Today** Restricted incident and response task stages exist.
- **Test** Run a synthetic escalation through independent teams, preserve evidence custody and test approval, timeout and cancellation during handoff.
- **Agent** Summarize verified events for authorized reviewers and route decisions.
- **Carry over** Restricted participants, event times, evidence references and custody log.

[ServiceNow · Response workflows](https://www.servicenow.com/docs/r/security-management/security-incident-response/view-wf-templates.html) · [shared/catalog.ts](../../shared/catalog.ts)

### G06 · Negotiate and sign a contract

Wave 3 · Partial · Legal operations

- **Today** Private matters and gated contracts include a signing state.
- **Test** Compare redlines, approve a clause exception, void a superseded envelope and store signer evidence tied to the exact approved version.
- **Agent** Flag changed obligations against approved language and draft review tasks.
- **Carry over** Clause versions, redlines, parties, decisions, envelopes and obligations.

[ServiceNow · Legal signature](https://www.servicenow.com/docs/r/xanadu/employee-service-management/legal-service-delivery/snlc-lsd-signature-workflow.html?contentId=n4~6aCz6zIyAIUHirOV68g) · [Workday · Customer contracts](https://doc.workday.com/admin-guide/en-us/financial-management/revenue/customer-contracts/dan1370797700631.html) · [shared/catalog.ts](../../shared/catalog.ts)

### G07 · Plan and resolve a sprint

Wave 3 · Partial · Delivery lead

- **Today** Stories have points, sprint labels and acceptance text.
- **Test** Change scope mid-sprint, carry unfinished stories forward and reproduce committed versus completed scope at each close.
- **Agent** Identify blocked stories and suggest a capacity-aware scope change.
- **Carry over** Backlog order, dependencies, sprint membership, estimates and changes.

[Atlassian · Sprints](https://support.atlassian.com/jira-software-cloud/docs/enable-sprints/) · [shared/catalog.ts](../../shared/catalog.ts)

### G08 · Promote a release through protected environments

Wave 3 · Partial · Release manager

- **Today** Guided promotion records checks and a rollback reference.
- **Test** Bind approval to an artifact digest, wait for the deployment receipt and reverse a failed release while retaining the decision history.
- **Agent** Collect evidence and explain why promotion is blocked.
- **Carry over** Repositories, artifacts, approvals, environments, deployment IDs and outcomes.

[GitHub · Deployments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/review-deployments) · [ServiceNow · Rollback](https://www.servicenow.com/docs/r/yokohama/platform-administration/rollback-scoped-applications.html?contentId=W0QRaLi30sQZU6nriJUHlg) · [shared/guides.ts](../../shared/guides.ts)

## Other suites and industry workflows

### B01 · Move mail, shared calendars and documents

Wave 5 · Partial · Workspace administrator

- **Today** Internal shared workspaces import mail, weekly series with exceptions and versioned documents. Renames preserve codes, delegates and verified downloads. Native provider synchronization, sharing URLs and enforceable preservation remain open.
- **Test** Migrate a shared mailbox, recurring meeting exceptions and a shared folder. Compare delegates, links, history, search and holds after a rename.
- **Agent** Identify broken sharing links and propose repairs to the owner.
- **Carry over** Messages, threads, calendars, file versions, ownership and grants.

[Google · Workspace migration](https://support.google.com/workspacemigrate/answer/9991155?hl=en) · [tests/company-collaboration.test.ts](../../tests/company-collaboration.test.ts)

### B02 · Collaborate in persistent team channels

Wave 5 · Partial · Team lead

- **Today** Channel archive imports preserve revisions and attachments. Internal guests only see current shared content. Visibility windows, holds and revocation gate search and downloads. External federation, live messaging and physical retention remain open.
- **Test** Move a channel with guests, message edits and files. Enforce different retention policies without leaking removed content to search or agents.
- **Agent** Summarize authorized decisions and offer follow-up tasks.
- **Carry over** Channels, guests, threads, files, edits and retention schedules.

[Microsoft · Teams retention](https://learn.microsoft.com/microsoftteams/retention-policies) · [tests/company-collaboration.test.ts](../../tests/company-collaboration.test.ts)

### B03 · Reserve, pick, pack and deliver stock

Wave 5 · Partial · Warehouse manager

- **Today** Stockroom movements can reconcile a single balance.
- **Test** Race two orders against the last lot, short-pick one, move the remainder and trace a returned serial across sites.
- **Agent** Propose allocations by promise date and flag shortages.
- **Carry over** Warehouses, bins, lots, units, reservations and movements.

[Microsoft · Inventory](https://learn.microsoft.com/en-us/dynamics365/guidance/business-processes/inventory-to-deliver-overview) · [tests/runtime.test.ts](../../tests/runtime.test.ts)

### B04 · Plan and execute a manufacturing order

Wave 5 · Partial · Production planner

- **Today** A single-level component plan tracks shortages, FIFO lot consumption, scrap, finished lots and quarantine tracing. Multi-level planning, capacity, inventory journals and supplier integration remain open.
- **Test** Explode a bill of materials, account for shortages and scrap, record output and trace a defective component to finished lots.
- **Agent** Explain capacity bottlenecks and propose a revised schedule.
- **Carry over** Product revisions, bills, routings, calendars, lots and actual costs.

[Microsoft · Manufacturing](https://learn.microsoft.com/en-us/dynamics365/guidance/business-processes/plan-to-produce-overview) · [tests/company-programs.test.ts](../../tests/company-programs.test.ts)

### B05 · Manage restricted award spending

Wave 5 · Partial · Grants manager

- **Today** Posted expense shares are checked across sponsor budgets, dates and exact purposes. A separate controller reviews increases and payment precedes closeout. Indirect costs, sponsor-specific terms and compliance reports remain open.
- **Test** Split an award, reject an ineligible expense, handle a budget amendment and reconcile sponsor billing and closeout.
- **Agent** Show unspent balances and cite applicable award conditions.
- **Carry over** Sponsors, awards, restrictions, amendments, eligible expenses and billing.

[Workday · Grants](https://www.workday.com/en-us/products/financial-management/grants-management.html/) · [tests/company-programs.test.ts](../../tests/company-programs.test.ts)

### B06 · Manage applications and enrollment offers

Wave 5 · Partial · Admissions officer

- **Today** Internal applicants supply a material reference. Human review, capacity, waitlist promotion and deferral share one program revision. External admissions, transcript verification and later-term enrollment remain open.
- **Test** Handle duplicate applications, missing materials, a deferred offer and waitlist release. Reconcile places accepted by program.
- **Agent** List missing materials and schedule follow-ups without deciding admissions.
- **Carry over** Applicants, program requirements, applications, decisions and deposits.

[Workday · Admissions](https://www.workday.com/en-us/products/student/admissions.html) · [tests/company-programs.test.ts](../../tests/company-programs.test.ts)

### B07 · Coordinate a restricted care-team handoff

Wave 5 · Partial · Care coordinator

- **Today** A participant authorizes each fictional administrative coordinator. The former coordinator loses access on transfer or revocation. Consent and receipt references remain visible to the participant and owner. Clinical use and regulated system integrations remain outside this exercise.
- **Test** Transfer an authorized administrative follow-up, revoke former team access and retain evidence of consent and receipt.
- **Agent** Summarize permitted administrative next steps for human confirmation.
- **Carry over** Team relationships, consent, referrals, tasks and acknowledgment history.

[Salesforce · Care teams](https://trailhead.salesforce.com/content/learn/modules/health-cloud-for-providers/work-with-health-cloud-for-providers) · [tests/company-programs.test.ts](../../tests/company-programs.test.ts)
