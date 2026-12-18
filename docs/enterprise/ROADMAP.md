# One workspace for everyday work

Galactique Org wants a team to be able to run a company on software it can inspect, host and leave with all its data. A small team should be able to start with one workflow, keep its existing tools during the transition and retire a subscription when the workflow works end to end.

**Available in the beta** · [Create a task from a message, document, email or meeting](COMPANY.md#turn-a-conversation-into-a-task). The person creating the task writes its title. Source files and discussion stay in the original workspace.

## First milestone

A teammate flags a delivery delay in a private channel. A coordinator turns it into a task with a title that is safe for the service desk. The desk resolves it. A team lead records the decision in a shared page. The dashboard counts one resolved delay and lets authorized viewers open the task. An assistant can draft the update from material the viewer can read. The same work is possible with AI turned off.

For the first test, give a guest access to the announcement and a specialist access to the task. Neither should learn the contents of the private discussion. Replay the request, edit the message, revoke access and repeat the checks from search, exports, reports and the agent. Verify that a retry creates no duplicate task.

## Build sequence

These are proposed milestones. The [workflow register](WORKFLOWS.md) and [company walkthrough](COMPANY.md) describe the current implementation. Product names below identify workflows that customers may want to move.

| Work a team wants to move | Starting point in Galactique | What a pilot must demonstrate |
| --- | --- | --- |
| 1. Issues and team knowledge from Jira and Confluence | Tasks, stories, sprint labels, knowledge and approvals | Turn a conversation into work. Plan a sprint, carry unfinished work forward, publish the decision as a versioned page and trace changes back to the issue. |
| 2. Conversations from Slack, Teams and Lark | Internal channels, guest visibility, document revisions and attachments | Follow a live thread on two devices, recover missed messages, mute notifications and remove access immediately. Keep sensitive source text out of tasks and notifications. |
| 3. Files and documents from Drive, Google Docs and Microsoft Office | Shared folders, file checksums and document history | Coedit a page, comment, suggest changes, resolve an offline conflict, restore an earlier version and export a readable copy with its attachments. |
| 4. Spreadsheets and presentations from Google Workspace and Microsoft Office | Structured records, CSV import previews and operational reports | Recalculate a budget with formulas, connect a chart to permitted rows, present a dated review deck and round-trip representative files with a list of any losses. |
| 5. Mail and calendars from Gmail and Outlook | Imported mail, delegation and recurring meetings with exceptions | Move a shared mailbox and calendar, reconcile folders and invitations, prove delivery and handle bounces and duplicate events. Test send permissions and abuse controls before allowing external mail. |
| 6. Analytics from Tableau and Looker | Scoped queries and reports | Define a shared metric with a named owner, reproduce a signed monthly total and drill into only authorized rows. Recheck permissions when a scheduled report runs. |

## How to decide when to switch

- Start with one real queue and a named process owner. Measure completion time, exceptions, hosting, storage and AI usage alongside the old system.
- Keep one system responsible for writes during each step of the [migration](MIGRATION.md). Reconcile identifiers, counts, revisions, permissions and attachments. Rehearse rollback and restore on a separate installation.
- Give the customer an export of the records, relationships, files and policy history. Have a second operator reproduce the result. Keep unresolved differences visible to the process owner before they decide whether to switch.
- Keep the core workflows available under MIT for self-hosting. For the proposed hosted service, show metered costs and let the customer set limits or turn off AI. The hosted service and billing model are still planned.
