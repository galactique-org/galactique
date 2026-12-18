# One workspace for everyday work

Galactique Org wants a team to be able to run a company on software it can inspect, host and leave with all its data. A small team should be able to start with one workflow, keep its existing tools during the transition and retire a subscription when the workflow works end to end.

## Automation across apps

**Planned start · Week of December 21, 2026** · [Current P13 walkthrough](../AUTOMATIONS.md) · [Coverage ledger](../COVERAGE.md)

A process owner should be able to describe a procedure once, check the expected work, and approve a version that runs whenever the event occurs. People should hear from the system when a decision is due or something needs attention. Routine steps should keep running with AI switched off.

**Starting point.** The [inventory](../../shared/capabilities.ts) describes 106 built-in record types. The [recurring rule builder](../../shared/automations.ts) handles six events across incidents, employee journeys, purchase orders and invoices. It can route incidents, create tasks and post internal notices. The [playbook engine](../../server/apps.ts) separately supports dependencies, parallel steps, versioned runs, timers and retries.

### First milestone · Launch a playbook from an event

Use a critical incident to connect the two systems. A process owner describes the response, reviews the steps and tests a critical and a moderate example. An administrator activates the tested version. On the next critical incident, start [Service recovery](../../shared/apps.ts) with the existing incident as its first step. Creating another incident here could start a loop.

- Start one run and one Customer Care task. Link both to the source. A moderate incident should start neither. Leave external communication with the assigned person.
- Close the app, restart a worker and deliver the event twice. Check that the run resumes on its original version without duplicate work. Change a permission while it waits and verify that a blocked step reaches a named reviewer.
- Show the trigger, steps, owner, waiting reason and saved outputs in Activity. Let an operator pause, repair and retry the affected step. Verify the result with the model disconnected.

### Build order after the first milestone

| Work | What to build and verify |
| --- | --- |
| Common API for every app | Have each app declare its events, actions, inputs, outputs, required permissions, preview and recovery behavior. Use the same definitions and checks from forms, Agent, automation, CLI and MCP. Mark unsupported operations explicitly. |
| Work that spans days and teams | Add schedules, branching, field mapping, deadlines, escalations and waits for a person or another event. Define who authorizes each step, when authority expires and how to stop pending work. Recheck permissions and preserve independent approvals. |
| Agent drafting and review | Accept a pasted procedure, retrieve only relevant authorized context, flag missing requirements and ask focused questions. Show changed steps, recipients, sample outputs and exceptions. Let the owner revise and replay examples before publishing. Test different model providers and keep manual editing available. |
| Coverage beyond records | Extend onboarding and purchase-to-payment first. Then connect personal and shared mail, calendar, chat, documents, sheets and reports. Include the Company workspace, other packaged apps and custom apps. Test each connection across roles, including revoked access and private data. |
| Volume and recovery | Index rules by event, queue slow work durably, prevent loops and reconcile uncertain external deliveries before retrying. Measure queue delay, completion time, failure rate and cost under bursts and concurrent writes. Rehearse outages and recovery. |

### How to count coverage

Track each [business outcome](WORKFLOWS.md) by app and role. Record separate evidence for discovery, drafting, preview, authorized execution, exception handling and recovery. Show what still needs a person and link the last passing test. Count an outcome as ready to replace an existing tool only after a process owner verifies the usual case, a denial, a correction and a failed run against expected records and side effects.

## Available in Team space

[Try the workflow](https://beta.galactique.org/#team?kind=channels&code=DOCK) · [Read the walkthrough and export limits](TEAM.md) · [See the acceptance register](WORKFLOWS.md)

A teammate flags a delivery delay in a private channel. A coordinator creates a task with a title that is safe for the service desk. The desk resolves it. A team lead reviews a draft and publishes a decision on a shared page. The report counts one completion and lets authorized viewers open the task. This entire flow works with AI switched off.

The [permission tests](../../tests/team.test.ts) exercise guest visibility, duplicate requests, removed sources, stale proposals, sprint carryover and historical report access. The [browser test](../../tests/team-shared.ts) uses two authenticated sessions to test concurrent edits, a connection loss, conflict resolution and revocation.

## What remains before a customer can switch

Each area has a working path for fictional data. Full migrations and production acceptance remain open.

| Work a team wants to move | Available now | Next acceptance test |
| --- | --- | --- |
| Project tasks and knowledge sharing | Reviewed CSV of open tasks, prerequisite links, pages, sprint scope, carryover and decisions | Compare a real export against the [small backlog rehearsal](TEAM.md#import-an-open-backlog). Reproduce historical permissions, scope changes and cross-project dependencies. |
| Team conversations | Channel messages, reactions, threaded replies, unread counts, mute, search, attachment checks, updates across sessions and [tested conflict retries](CHECKS.md) | Test delivery at sustained volume, including interruptions, mobile background notifications and large channels. Add secure external guest identities. |
| Shared files and documents | Versioned rich text, manual conflict resolution, restore, Word paragraph import, Word export and ZIP with visible files | Test simultaneous rich-text coediting, offline persistence, large files, exact formatting and restore into a fresh installation. |
| Spreadsheets and presentations | Shared worksheet, multi-cell paste, formula fill, USD budget, JSON and CSV, single-sheet Excel import and export, PowerPoint charts | Reconcile a customer workbook and presentation after native import, editing and export. Track unsupported formulas, styles and layouts. |
| [Recurring work](../AUTOMATIONS.md) | Six events, assisted drafting, administrator review, rollback tests, version history, pause and activity links | Rehearse site procedures, conflicting policies, burst traffic and safe retries. Add more events and timed steps as their permissions and outcomes become testable. |
| [Personal mail](../MAIL.md) | A client for a company-run IMAP and SMTP server, Microsoft 365 or Gmail. Practice mode has no outside delivery. | Migrate a pilot domain, reconcile folders and aliases, verify outbound delivery, restore a backup and rehearse reverting the change. Directory federation and mailbox provisioning are separate work. |
| Shared mail and calendars | Internal inbox with a reading pane, plain text email files, receipts and folders. Month, week and agenda views, all-day and timed UTC events, recurrence, exceptions, responses and calendar export | Validate incoming mail, delegated send rights, delivery retries, bounces, duplicate events and abuse controls in an isolated mail test environment before external delivery. |
| Reports and analytics | Completed tasks by UTC month, owner sign-off, comparison with current tasks, scoped drill-through, checksums and automatic catch-up for missed months on managed installations | Reproduce multiple customer-defined metrics from independent sources. Test history after revocation, worker outages, backfill and reconciliation against signed reports. |

## How to decide when to switch

- Start with one real queue and a named process owner. Measure completion time, exceptions, hosting, storage and AI usage alongside the old system.
- Keep one system responsible for writes during each step of the [migration](MIGRATION.md). Reconcile identifiers, counts, revisions, permissions and attachments. Rehearse rollback and restore on a separate installation.
- Give the customer an export of the records, relationships, files and policy history. Have a second operator reproduce the result. Keep unresolved differences visible to the process owner before they decide whether to switch.
- Keep the core workflows available under MIT for self-hosting. [Monthly costs](CHECKS.md#estimate-an-installations-cost) aggregates provider attempts and reported tokens independently of saved chats. Owners can enter their infrastructure expenses and provider rates to download a no-markup estimate. Automatic expense collection, invoice reconciliation, customer budgets and hosted billing remain open.
