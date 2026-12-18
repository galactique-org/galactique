# Galactique 0.5 verification

**December 17, 2026** · Explore 31 roles in the [public demo](https://beta.galactique.org/). Each tab starts with a fresh, fictional company. The owner and invited testers use a separate persistent database for [internal testing](BETA.md). Use fictional data only. Production sign-off remains open.

[Try the new workflows](WORKFLOWS.md) · [Product responsibilities](PARTICIPATION.md) · [Coverage ledger](COVERAGE.md)

## December 18 personal email client

[Mail](MAIL.md) now has a practice inbox and optional dedicated-server connections. [Browser checks](../tests/mail-browser.ts) use test responses. [Local protocol checks](../tests/mail-loopback.ts) exchange fictional mail only on the loopback interface. No live provider or domain cutover has been verified.

## December 18 local workflow review

The [review](enterprise/REVIEW.md) separates completed browser tasks from navigation and business-rule checks. Follow the [Team space exercises](enterprise/TEAM.md) to try chat, formatted documents, worksheet and budget grids, internal mail and the calendar. The [coverage ledger](COVERAGE.md#what-each-workflow-cites) links the 98 registered outcomes to local checks. This entry describes the development checkout.

## December 18 company hosting

[Request an instance](HOSTING.md) replaces public enrollment in shared AI trials. The owner console queues operations for a private worker. [Local tests](../tests/hosting.test.ts) cover approval and lifecycle transitions. A real company deployment, paid AI use and billing reconciliation still require an approved pilot.

## December 17 workflow documentation checks

The [workflow guide](WORKFLOWS.md#choose-a-workflow) now connects the [Team space walkthrough](enterprise/TEAM.md), role switching, AI access and monthly estimates to the [searchable catalog](product/index.html) and [register](enterprise/WORKFLOWS.md). All 408 automated tests passed in the public checkout. Chrome checked the local evidence links, area filters, pilot CSV and feature searches on the generated pages. The sandbox walkthrough also verified that a guest could see the shared pickup hours while a new internal discussion and the task board stayed private. These checks used fictional data and no live AI.

## December 17 collaboration and operating checks

The public checkout passed 405 automated tests. The [verification guide](enterprise/CHECKS.md) separates the 762 browser navigation checks from transaction walkthroughs, restore tests and known gaps. [Team space](enterprise/TEAM.md) adds open backlog import, linked pages and prerequisite checks, local Office and plain mail drafts, and monthly report catch-up. Agent studio includes an installation-level cost estimate. The service does not collect payments.

## December 17 public demo and AI trials

The [project site](https://galactique.org) linked to the [MIT source](https://github.com/galactique-org/galactique) and the public demo. The original trial enrollment flow was retired on December 18. [Beta limits](BETA.md#agent-on-the-beta) still apply to existing beta accounts.

The public checkout built both demos and passed 392 tests, including [trial limits with a simulated provider](../tests/trials.test.ts) and [follow-up task permissions](../tests/company-collaboration.test.ts). An isolated Chrome session switched through all 31 demo roles. No paid requests were needed for these checks.

## December 16 local rename

Galactique is the new name of the open-source product. The planned public address is `https://galactique.org`. The [beta](BETA.md) moved to beta.galactique.org on December 16, 2026. The local build and 389 Node tests passed. In an offline Chrome profile, the renamed demo reopened a sample incident from each of the previous build’s two workspaces. No live deployment, DNS change or data migration was part of this check.

## December 15 hosted beta release

Release `e583c54bc64e` added a tab-specific user picker, a persistent return control and account activity with both identities. The feature is enabled only for the synthetic beta. The managed schema adds a session-linked table and an optional administrator field on audit receipts. Existing sessions and account keys remain valid.

The build, 389 Node tests, Chrome suite, PostgreSQL checks, backup restore drills, HTTPS checks and provider audit passed. Live Chrome verification switched to demo.sam, refreshed the employee workspace, returned to admin and found the matching activity entry. The post-release data check found 460 records across 106 types and 20 cases in 18 Company workflows.

## December 14 hosted beta release

Release `8a9e77414047` upgraded the same PostgreSQL cluster from `managed-2` to `managed-5`. The deployment restored both the pre-upgrade and post-upgrade dumps into scratch databases. The first candidate stopped in isolated verification because the runtime could not traverse the nested Company code directory. The corrected image grants directory traversal on the packaged code and checks both server imports under the application user during the build.

- The local build, 387 Node tests and full Chrome suite passed. The [disposable PostgreSQL checks](../deploy/verify) covered a new import, identical retry, migration, preserved workflow receipt, sign-in, application replacement and restore.
- Live Chrome verification covered sign-in, all 18 Company workflow screens, inbox, hiring, time, expenses, monthly forecast, ledger, migration assessment, staging and incident service hours. A synthetic CSV preview showed a new channel and a follow-up search found no saved row. No import was confirmed on the beta.
- The HTTPS checks passed, including the www redirect and anonymous workspace denial. The beta supports built-in Agent commands and OpenAI. A synthetic prompt sent through the signed-in browser returned an answer from `gpt-5.4-mini` with two provider calls, one lookup and zero proposed actions. The test saved an Agent conversation. The beta uses separate authenticated sessions. The [hosted demo](BETA-DEMO.md) was populated after release and retains its own data.
- The [local walkthrough](enterprise/PRACTICE.md#engineering-checks), [migration exercise](enterprise/writer-rehearsal.json) and [workflow register](enterprise/index.html) describe broader checks and limits. Opening a screen on the hosted site does not certify every role and transaction.

## Earlier 0.5 release

| Check | Observed result |
| --- | --- |
| Build | TypeScript, Vite and the portable bundle built locally using Node 26. |
| Automated tests | The Node suite covers 328 tests, including [equipment, feedback, support, portfolio and specialist checks](../tests/response.test.ts), [participant scenarios](../tests/participants.test.ts) and 106 model lifecycles across standalone and linked paths. [Agent cases](../tests/agent.test.ts) cover role prompts, OpenAI tool calls with a simulated provider, stale records, workflow changes, transactional rollback, rejected actions and proposal replay. |
| Agent and analytics | [Priorities](../tests/priorities.test.ts) cover the exact reported prompt, empty queues, an older critical task, separate scopes and daylight saving boundaries. [Analysis](../tests/analysis.test.ts) checks restricted links, similarity, aggregate counts and masked alert patterns. [Search](../tests/answers.test.ts) exercises visibility, vocabulary revisions, content retirement and acknowledgment. [Tools](../tests/tools.test.ts) check the bridge and role changes. |
| Guided work | [Decision tests](../tests/guides.test.ts) include failure cases. [Lifecycle checks](../tests/lifecycle.test.ts) exercise the bundled definitions. [Runtime tests](../tests/runtime.test.ts) check pause, replay, stale changes and resumption. [Platform tests](../tests/platform.test.ts) cover missing inventory, competing sources and stale confirmations. |
| Customer HTTP handler | [Customer tests](../tests/customer.test.ts) exercise the actual request handler under the restricted database role without TCP. They cover explicit sign-out, account history filters and pagination, identity binding, issuer and audience checks, credential revocation, session cookies, field visibility, independent approval, replay keys, workers, agent controls and access changes. An additional authenticated employee-to-desk test covers capacity routing, reporting back, ending a chat, team specialist scope and denial of studio access. |
| Roles in Chromium | The portable build passed 39 browser scenarios in sequence, covering [14 platform paths](../tests/scenarios.ts), [9 product paths](../tests/product-browser.ts) and [16 cross-team workflows](../tests/response-browser.ts). They include quote decisions, order conversion and buyer tracking, service handoffs, supplier changes, AP intake, delegated HR, technician agent confirmation and window resizing. Tested widths span 320–1440 pixels. The incident test holds back a refresh to prevent a stale second write. A separate [saved-answer test](../tests/agent-retry.ts) retries the daily priority question inside the same conversation. It also switched navigation into Spanish and back. |
| New scenarios | [Agent tests](../tests/agent.test.ts) verify recommendations and calendar handoff without automatic changes. [Platform tests](../tests/platform.test.ts) cover source withdrawals, audience changes, encrypted recovery and rotation, task approvals, expiry and rollback. [Isolation checks](../tests/isolation.test.ts) cover the sandbox, calendar export and separate portfolio databases. Mobile-width Chrome queued an arrival offline, reopened the draft and required explicit review after another user updated the visit. The [additional browser checks](../tests/workspace-browser.ts) exercise a protected note and file, recovery and rotation with a delayed refresh, article review, Agent transfer proposal and calendar download. A loopback sandbox served the compiled UI, denied anonymous requests and verified 16 synthetic records with model access off. |
| Directory | The managed migration, directory join, access change, departure, return, organization binding, revocation of an authenticated account administrator session, separation of duties and stale proposal checks passed locally. A disposable CLI directory exercised external memberships, purchasing authority, duties, approval scope, delegation and suspension. |
| Compiled customer UI | The [customer handler fixture](../tests/managed-browser.ts) connects Playwright directly to a disposable workspace. It tests requester handoff, record links, withdrawal, search, session controls, queue filters, admin activity, the person picker and the user lifecycle on desktop and mobile. It also checks group restrictions, stale selections, access previews and transfer of a suspended account’s open work. A browser-managed user enrolled a code, signed out, exchanged it for a replacement key and signed in again. New scenarios check the downloaded history, saved board and requester filters, equipment handoff, missing device review and service ratings. |
| Portable upgrade | Created an incident and posted a comment in 0.4, then reopened the same browser storage in 0.5. Search returned the same ID and title, the comment was preserved and the new service examples loaded. |
| Recovery | [Runtime and recovery test](../tests/recovery.test.ts) exercises restricted grants using SET LOCAL ROLE in PGlite, takes a database image, restores it to another instance and verifies records, identity, audit history, conversations and duplicate confirmation rejection. |
| Packaging | Parsed Compose and workflow YAML, checked shell syntax and compiled the Mac helper. Checked a disposable directory with the new duties and suspension. Validated the Caddy configuration and ran the Docker build on Ubuntu 24.04 in Lightsail. |
| Lightsail beta | Verified TLS on the new server, the www redirect, database readiness, unauthenticated denial and Chrome sign-in, reload and sign-out. Release `9a687e1e9bb8` passed live checks of the Agent prompt button and live priority query, ten new or expanded workflow definitions, recovery eligibility, task transfer list, external article library, sample template, workflow library, alert patterns, reporting controls, vocabulary, learning, role administration, equipment, feedback and queues. Isolated PostgreSQL 17 tests accepted one response from each concurrent pair of recovery code redemptions, article replacements, equipment confirmations and service ratings. Two incidents, an asset and a workplace request survived migration and app replacement with identical contents. The live deployment retained the cluster identifier and admin access. Both live dumps passed scratch restores. Live Chrome checks pinned the expected server address. Separate DNS lookups on the Mac, Cloudflare and Google returned the correct apex IP. Ordinary HTTPS requests returned 200 for readiness and 301 for the www redirect. |

The earlier [beta](BETA.md) ran on one Lightsail instance with local commands and an independent directory. The [container verification job](../deploy/verify) uses a disposable Compose project. No existing customer data was imported. Replacement-host recovery, automatic certificate renewal and the scheduled backup cycle still require observation.

## Staging acceptance checklist

- [ ] Run the build and test suites on a clean Linux runner and verify locked dependency installation, Node 24, the Docker build, client/server tests and PostgreSQL concurrency.
- [ ] Install an isolated staging tenant from the [runbook](DEPLOYMENT.md). Verify TLS renewal, public port exposure, host restart, readiness, account issuance, role revocation and tenant isolation with independent operators.
- [ ] Configure a staging OpenAI project. Check read-only retrieval, one reviewed change, usage accounting, billing limits, unavailable credentials, data policy and the administrator pause switch. Evaluate redaction and adversarial content handling for each approved workflow.
- [ ] Test corporate authentication through the intended provider and gateway. Establish who controls roles, audit export, exceptions and emergency access. Verify the approval separation policy against actual business requirements.
- [ ] Replay representative customer workloads. Agree on response-time, concurrency and job-lag targets. Measure service loss after database and host failure. Restore encrypted off-host backups onto a replacement host and reconcile pending integrations.
- [ ] Complete the product-specific, security and operational reviews below before opening real customer traffic.

## Earlier 0.2 baseline

[Application directory](applications.png) · [Employee help center](employee.png) · [Operator overview](overview.png) · [Workflow coverage and open checks](COVERAGE.md) · [API](API.md)

### Prior scope and evidence

| Pass | Evidence |
| --- | --- |
| Storage and queries | Typed indexes, database-side selection and aggregation, keyset pagination, scoped relationships and optimistic updates. The [benchmark](measurements.json) checks that the measured commands load at most 20 record documents each. |
| Application composition | [Runtime tests](../tests/runtime.test.ts) publish apps with zero new models, reject cyclic dependencies, verify fan-in, preserve an active run through an upgrade, deduplicate launch requests and recover blocked work. |
| Workspaces | [Request handler tests](../tests/http.test.ts) cover grants, login, logout, role overrides and two workspaces with the same incident number and distinct data and configurations. |
| Business lifecycle | [Lifecycle tests](../tests/lifecycle.test.ts) exercise one successful path through 73 individual models, cover the three request models through all nine catalog items and republish all 12 bundled apps. Nine playbooks run to completion. Three apps contain views only. |
| Operations | [Connector tests](../tests/connect.test.ts) cover atomic ingestion, duplicate keys, leases, recovery, retries, exact revision snapshots and latency events. Review tests cover stock purchase, receipt, movements and cross-team visibility. |
| User experience | [Browser scenarios](../tests/scenarios.ts) exercise an incident, catalog approval, persistence, search, custom model and flow, revised application, inventory, monitoring, employee feedback, role switching and responsive views. The layout tests include 390, 768, 1120 and 1440 px on the overview. |
| Failure handling | Stale versions, restricted references, conflicting schedules, rejected approvals, five failed delayed starts, duplicate movement IDs and expired delivery leases have dedicated checks. |
| Upgrade | An incident and comment were saved in the original 0.1 portable build. On the same browser origin the new build found the original number, comment and two revisions. A transition appended revision three. This was a separate manual Playwright check. |

The 0.2 release check ran TypeScript, Vite and the portable bundler, followed by 138 passing Node tests. The 10 browser scenarios used the portable HTML in Chromium via local route fulfillment. The environment did not allow a listening socket. The HTTP tests invoke the request handler directly. Neither the external PostgreSQL adapter under concurrent clients nor a deployed web server was load-tested. No real integrations, secrets or customer records were used.

## Scale exercise

Run `npm run scale` to regenerate [the raw measurements](measurements.json). The [test driver](../scripts/scale.ts) inserts synthetic open incidents into a single in-memory PGlite process. It times 20 sequential dispatches per operation at each of 1,000 and 50,000 rows. Times include database work and command dispatch and exclude HTTP, browser rendering and setup. Document counts measure records returned into the application process by record queries. PostgreSQL may inspect many more rows internally. The workspace query requests 16 recent records and reads a seventeenth to detect another page.

| 50,000 incidents | Median ms | p95 ms | Maximum record documents read |
| --- | ---: | ---: | ---: |
| Workspace | 14.0 | 17.2 | 17 |
| First 15-row queue page | 6.5 | 8.9 | 16 |
| Last 15-row queue page | 15.6 | 16.6 | 15 |
| ID search | 9.9 | 10.1 | 1 |
| Dashboard aggregate | 75.6 | 77.3 | 0 |
| Edit one incident | 0.7 | 0.9 | 1 |

The original trend query compared every record with each sample point. Grouping by the times records enter and leave the chart window reduced the measured median from 292 ms to 75.6 ms here. A reference calculation compares all 18 points for three windows. These measurements give a local baseline only. No throughput, multi-user latency or capacity target has been established.

## Open acceptance work

The [coverage ledger](COVERAGE.md#business-scope) lists each workflow, its reviewer and the closest local implementation or test. [Open acceptance work](COVERAGE.md#open-acceptance-work) identifies the next checks for selected workflows. The [migration guide](enterprise/MIGRATION.md) describes how to collect customer evidence.

The browser test of the exact priority question ran in a disposable workspace. Live verification opened the Agent, inspected its suggested question and fetched the read-only priorities response. It left existing conversations unchanged. The beta database contained no work records during the deployment checks.

| Scope still open | Evidence needed to close it |
| --- | --- |
| Product and industry depth | Map buyer and operator journeys to current feature documentation and patch changes. Record success, exceptions, reversals, delegation, policy variants, reporting and data migration for each journey. Include domain-owner acceptance. |
| New workflow limits | Exercise concurrency and handoff failures with multiple teams, confirm queue sizing and retention, validate the impact of reporting limits, and define how to reverse a funding decision. Service availability depends on entered outages. Agent cost estimates exclude unavailable usage. |
| Identity and privacy | Real directory and lifecycle provisioning, SSO, granular field and action policies, separation of duties, cross-workspace isolation review and independent testing. The demo permits self-approval. The customer build enforces independent review on gated records. Local named namespaces share a database role. |
| Reliability | Multi-process PostgreSQL contention tests, rolling migrations, worker failover, tenant quotas, backup and restore exercises, downtime objectives and a tested retention policy. The portable database and sessions each depend on one runtime. |
| Connectors | Real provider contracts, scoped service accounts, delivery reconciliation, secrets management and integration sandbox checks. Feed subscriptions are admin-only. They retain historical snapshots. Monitor input is supplied by a client. |
| Product constraints | Calendar and timezone policy, multi-line purchasing, partial receipts, multiple currencies, returns and exception reconciliation. Posted movements are a local ledger. Billing and payments record workflow state only. |
| User experience | Independent accessibility and keyboard audits, localization, native mobile and offline synchronization, large graph and long-history testing. Current reports cap groups and drill-down samples. |
| AI and regulated work | Evaluated model performance, independent review of authorization and audit controls, privacy testing and appropriate review before any regulated deployment. The optional local summary endpoint was not exercised. |

Scores on the automated suite apply to the tests expressible in this repository. Release readiness must also account for the open areas above and the intended deployment.
