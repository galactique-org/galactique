# One workspace for everyday work

Galactique Org wants a team to be able to run a company on software it can inspect, host and leave with all its data. A small team should be able to start with one workflow, keep its existing tools during the transition and retire a subscription when the workflow works end to end.

## Available in Team space

[Try the workflow](https://beta.galactique.org/#team?kind=channels&code=DOCK) · [Read the walkthrough and export limits](TEAM.md) · [See the acceptance register](WORKFLOWS.md)

A teammate flags a delivery delay in a private channel. A coordinator creates a task with a title that is safe for the service desk. The desk resolves it. A team lead reviews a draft and publishes a decision on a shared page. The report counts one completion and lets authorized viewers open the task. This entire flow works with AI switched off.

The [permission tests](../../tests/team.test.ts) exercise guest visibility, duplicate requests, removed sources, stale proposals, sprint carryover and historical report access. The [browser test](../../tests/team-shared.ts) uses two authenticated sessions to test concurrent edits, a connection loss, conflict resolution and revocation.

## What remains before a customer can switch

Each area has a working path for fictional data. Product names identify workflows that teams may want to move. Full migrations and production acceptance remain open.

| Work a team wants to move | Available now | Next acceptance test |
| --- | --- | --- |
| Issues and knowledge from Jira and Confluence | Linked tasks, sprint scope, carryover, decisions, suggestions and page history | Import a representative project with dependencies and page links. Reproduce its backlog order, scope changes and historical permissions. |
| Conversations from Slack, Teams and Lark | Threaded replies, unread counts, mute, search, attachment checks and updates across sessions | Test delivery at sustained volume, including interruptions, mobile background notifications and large channels. Add secure external guest identities. |
| Files and documents from Drive, Google Docs and Microsoft Office | Versioned text, manual conflict resolution, restore, Word export and ZIP with visible files | Test simultaneous rich-text coediting, offline persistence, large files, exact formatting and restore into a fresh installation. |
| Spreadsheets and presentations from Google Workspace and Microsoft Office | Budget formulas, JSON and CSV round trips, Excel export and PowerPoint charts | Reconcile a customer workbook and presentation after native import, editing and export. Track unsupported formulas, styles and layouts. |
| Mail and calendars from Gmail and Outlook | Internal shared mailboxes, acknowledgment receipts, folders, recurring dates, exceptions, responses and calendar export | Validate incoming mail, delegated send rights, delivery retries, bounces, duplicate events and abuse controls in an isolated mail test environment before external delivery. |
| Analytics from Tableau and Looker | Completed tasks by UTC month, owner sign-off, scoped drill-through, a checksum and optional monthly snapshots on the managed server | Reproduce multiple customer-defined metrics from independent sources. Test history after revocation, worker outages, backfill and reconciliation against signed reports. |

## How to decide when to switch

- Start with one real queue and a named process owner. Measure completion time, exceptions, hosting, storage and AI usage alongside the old system.
- Keep one system responsible for writes during each step of the [migration](MIGRATION.md). Reconcile identifiers, counts, revisions, permissions and attachments. Rehearse rollback and restore on a separate installation.
- Give the customer an export of the records, relationships, files and policy history. Have a second operator reproduce the result. Keep unresolved differences visible to the process owner before they decide whether to switch.
- Keep the core workflows available under MIT for self-hosting. For the proposed hosted service, show metered costs and let the customer set limits or turn off AI. The hosted service and billing model are still planned.
