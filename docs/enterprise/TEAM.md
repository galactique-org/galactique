# Team space

[Try Dock rollout](https://beta.galactique.org/#team?kind=channels&code=DOCK) · [Open the shared mailbox](https://beta.galactique.org/#team?kind=mail&code=OPS) · [Roadmap](ROADMAP.md)

The public demo starts as Harbor’s admin. It runs entirely in the browser. Keep this tab open while switching roles. Reloading creates a new copy of the fictional company. Two people working together need accounts in the same managed installation.

## From a delivery delay to a monthly report

1. **Discussion** — In Dock rollout, choose **New message**. Enter “Delayed arrival” as the subject, write “The next truck is due at 11” and leave visibility on **Team only**. Post it. Reply with a proposed pickup time. Mute the thread to suppress its unread count.
2. **Create task** — Give the task a title that makes sense on the service desk, such as “Confirm delivery date”. Only the entered title goes into the new task. The message and its files stay in the channel. Open the task number to assign it. Create a second task from another visible item if you want to test carryover.
3. **Board** — Start a sprint, add both tasks, then start and complete just the delivery task. **Sprint only** filters the board. The card on the Discussion tab tracks work in the current sprint. Closing the sprint saves the result. The next sprint picks up the unfinished tasks that are still open and visible.
4. **Write decision** — On the completed task choose **Draft from task**. Review and edit the wording, enter a page title and publish. The page is visible to the team. Opening the task still requires task permissions. If live AI is enabled, **Draft with AI** sends task context to the configured provider, creates a private Agent conversation and uses a turn. It leaves publication to you.
5. **Pages** — Edit the page, publish and pick the first revision. **Restore as new revision** keeps the history. Try the same exercise on “Shift handoff checklist” to see an attachment restored. Another team member can leave a comment or suggest a revision.
6. **Budget** — Name the first line “Shipping”. Set A1 to 8 units, B1 to 12.25 and C1 to `=A1*B1`. The total is $98. Save the sheet. Try a second row with a different rate and compare the chart.
7. **Reports** — Open the completed task from this month’s total. As owner, choose **Sign off result**. Expand the entry to verify and download the task IDs, timestamp, reviewer and checksum. **Export PowerPoint** creates a dated summary of the current board and charts the saved budget.

![Dock rollout with two new tasks, two in progress and four completed](team-board.png)

The illustration shows a sample sprint after creating eight tasks. A fresh demo starts with an empty board.

## Access and collaboration

Use **People** to grant or revoke access for an existing internal account. In the public demo, try **demo.ada** as a delegate or **demo.sam** as a guest. Return to admin before switching. Use **Access & imports** for retention, file history, account delegation and [archive import](COMPANY.md).

| Role in a space | What the role can do |
| --- | --- |
| Owner | Manage membership and settings, edit content and review receipts. With task permissions, configure and sign off monthly results. |
| Delegate | Post and revise items, review suggestions, move mail, manage meetings and update the budget. With task permissions, plan work and publish decisions. |
| Reader | Read team items, reply internally, propose edits, acknowledge mail and respond to meetings. Task permissions are checked separately. |
| Guest | Read the latest version of items explicitly shared with guests and download their currently visible attachments. Internal replies, suggestions, task links, reports and the budget stay private. |

A visible tab checks for updates every six seconds. The server checks permissions on each read and command. A stale revision cannot overwrite another editor’s work. If a page changes while you are editing, compare your draft with the published text and explicitly merge before you save. An offline draft lives in the open editor. Leaving the page or closing the tab can discard it. A removed member loses future access. Copies already downloaded remain with the recipient.

The board and reports require permission to work with the Tasks model. A removed or expired source item drops out of the board. Its independent task remains subject to the task’s own rules. Historical results are hidden if a contributing task falls outside the current view.

## Shared mail and calendar

Choose **Mail & calendar** in the same tab. Use **Compose** for an internal mailbox entry. Team members can acknowledge receipt explicitly. Editors see the acknowledgments and can move a message between Inbox, Follow up and Archive. Schedule a weekly series, accept or decline it, move one date and cancel another. The calendar file contains the remaining individual all-day occurrences. It sends no invitations.

Mail, guest access and replies are internal to this installation. External delivery, bounce handling, identity federation and synchronization with other providers remain open.

## What comes out of the workspace

| Export | Preserved | Limit |
| --- | --- | --- |
| Workspace ZIP | Current authorized view, readable text, visible revisions, SHA-256 checked files, calendar dates and saved budget | 25 MB total attachment limit. It is a review copy. Use a database backup for a full restore. |
| Word | Page title, visible revision, author and date | Plain paragraphs. Attachments, comments and history remain in the ZIP. |
| Excel | Numeric cells in columns A–C, labels in D, editable formulas and a total | Export only. Use budget JSON to bring formulas back. |
| Budget JSON | Exact input rows with formulas and labels | Import loads a draft. Inspect the result and save to replace the current sheet. |
| Budget CSV | Item, Units, Rate and Amount in that order | Formula results become values. Spreadsheet-sensitive labels are prefixed with an apostrophe. CSV import trims surrounding spaces. |
| PowerPoint | Current task summary, up to four open tasks and editable budget charts | A dated copy. Later edits do not update the file. |
| Report JSON | Month, metric name, actor, time, list of included task IDs and SHA-256 checksum | A checksum detects changed content. It does not authenticate a signer independently of the installation. |

The budget supports up to 40 lines, with a shared 8,000-character limit on the saved JSON field. SUM and AVERAGE accept one contiguous column range. Arithmetic supports parentheses and cell references. Each numeric cell rounds to two decimals. This planning sheet uses USD. Use the ledger for accounting.

A snapshot counts visible linked tasks in Completed state with completion timestamps in the selected UTC month. A current-month sign-off is a result as of that time. On a managed server the hourly worker can take a snapshot for the previous month after rollover. It resolves the owner’s current access and records the worker as the actor. Disabled accounts cannot generate new snapshots. The portable and public demos have no scheduled worker.

## Verification

Run `npm test` for [permissions and formulas](../../tests/team.test.ts) and [scheduled report access](../../tests/customer.test.ts). After `npm run portable` and `npm run demo`, run `node tests/harbor.mjs` for the [sandbox walkthrough](../../tests/team-browser.mjs). Run `npm run test:browser` for the [two-session conflict and revocation exercise](../../tests/team-shared.ts). These browser checks use Chrome.
