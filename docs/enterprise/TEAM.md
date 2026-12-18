# Team space

[Try Dock rollout](https://beta.galactique.org/#team?kind=channels&code=DOCK) · [Open the shared mailbox](https://beta.galactique.org/#team?kind=mail&code=OPS) · [Roadmap](ROADMAP.md)

The public demo starts as Harbor’s admin. It runs entirely in the browser. Keep this tab open while switching roles. Reloading creates a new copy of the fictional company. Two people working together need accounts in the same managed installation.

The [product tour](https://galactique.org/#tour) links straight to the [board](https://beta.galactique.org/#team?kind=channels&code=DOCK&view=board), [pages](https://beta.galactique.org/#team?kind=channels&code=DOCK&view=pages), [budget](https://beta.galactique.org/#team?kind=channels&code=DOCK&view=sheet) and [reports](https://beta.galactique.org/#team?kind=channels&code=DOCK&view=reports). Each link opens the requested view only when the current account can see it. An unavailable view falls back to Discussion or Inbox. Use the tabs in the same demo to keep your edits.

In the portable app or a new company workspace, open **Team space → Channels**. Enter “Dock rollout” as the channel name. Keep the suggested code and visibility period, then choose **Create**. For a separate calendar, switch to **Mail & calendar** and create a mailbox named “Seattle operations”. Owners can add internal accounts in **People**. Save or publish before leaving a space. The portable file retains saved work locally in one browser. A company installation shares saved work with authorized accounts.

Use **Focus mode** beside Export for extra space. Escape returns to the normal layout. On a phone, scroll the tab strip sideways for more tools. From another workspace, use **Command K** or **Ctrl K** and search for “Pages”, “Sheets”, “Team inbox” or “Calendar”. The shortcut opens the first available channel or mailbox. Select a different one from the picker.

## From a delivery delay to a monthly report

1. **Discussion** — Type in the composer at the bottom of Dock rollout. Enter sends and Shift + Enter starts another line. For a subject, choose **New message**. Enter “Delayed arrival”, write “The next truck is due at 11” and keep **Team only**. Post it. Choose **Reply in thread** and suggest a time. Use **Add reaction** to add a check mark. Click the same reaction to remove it. Search for “truck” or a teammate’s name. Mute the thread to suppress unread replies.
2. **Create task** — Give the task a title that makes sense on the service desk, such as “Confirm delivery date”. Only the entered title goes into the new task. The message and its files stay in the channel. Open the task number to assign it. Create a second task from another visible item if you want to test carryover.
3. **Board** — Start a sprint, add both tasks, then start and complete just the delivery task. **Sprint only** filters the board. The card on the Discussion tab tracks work in the current sprint. Closing the sprint saves the result. The next sprint picks up the unfinished tasks that are still open and visible.
4. **Write decision** — On the completed task choose **Draft from task**. Review and edit the wording, enter a page title and publish. The page is visible to the team. Opening the task still requires task permissions. If live AI is enabled, **Draft with AI** sends task context to the configured provider, creates a private Agent conversation and uses a turn. It leaves publication to you.
5. **Pages** — Choose **Edit page** and set the first paragraph to **Heading 2**. Press Enter, type “Check labels”, select that text and choose **Bold**. Try a numbered list, undo and redo. **Publish revision** should leave the heading and bold text on the page. Pick the first revision and choose **Restore as new revision** to keep both versions. Readers can leave comments or suggest changes. Only editors can publish or accept them. If a suggestion is stale, merge the wording manually. Each page supports 8,000 characters of text and up to 128,000 characters of formatting data.
6. **Budget** — Name the first line “Shipping”. Set A1 to 8 units, B1 to 12.25 and C1 to `=A1*B1`. The total is $98. Save the sheet. Try a second row with a different rate and compare the chart.
7. **Reports** — Open the completed task from this month’s total. As owner, choose **Sign off result**. Expand the entry to verify and download the task IDs, timestamp, reviewer and checksum. **Export PowerPoint** creates a dated summary of the current board and charts the saved budget.

![Dock rollout with two new tasks, two in progress and four completed](team-board.png)

The illustration shows a sample sprint after creating eight tasks. A fresh demo starts with an empty board.

## Work with a grid

As admin in Dock rollout, choose **[Sheets](https://beta.galactique.org/#team?kind=channels&code=DOCK&view=grid)**. Click A1 and paste these tab-separated cells. Each space has one general worksheet and a separate budget.

```text
Item	Rate	Count
Pens	2	4
Bags	5	6
```

1. Type “Total” in D1 and `=B2*C2` in D2. Press Enter to see 8. Select D2 and hold Shift while pressing Down to include D3. Choose **Fill down**. The second result should be 30.
2. Enter `=SUM(D2:D3)` in D4. Press Enter and verify 38. Try `=D5` in D5. A circular reference blocks saving. Choose **Undo**, then **Save sheet**. Open another tab within the channel, return to Sheets and check D4 in the formula bar.
3. Use arrows, Enter or Tab to move. Drag across cells or use Shift + click to select a range. Copy keeps raw inputs, including formulas. Delete clears the range. Paste a rectangular block that fits the available rows and columns. A paste that is too large leaves the original cells in place.
4. Switch to **Budget** and paste just the two data rows into **Item 1** on a blank sheet. Each new line gets its own multiplication formula. Verify $38.00 and save. Keep budget lines together starting at row 1. An unnamed gap blocks saving.

Sheets has 100 rows, columns A–L, 250 characters per cell and a 64,000-character limit on the saved cell map. Calculations round each numeric cell to six decimal places. Range functions skip blank and text cells. If someone saves first, use **Download draft** before **Discard edits**, compare the saved values and reapply changes. Undo history ends when you leave the grid. Excel import and export belong to Budget.

## Check the same work as a guest

In the same tab, open **Discussion** and check that “Delayed arrival” still appears. Choose **Impersonate user → demo.sam**, then open **Team space**. The guest sees “Dock 4 pickup hours” and its current text. The private thread, internal replies, Board, Budget and Reports stay hidden. Choose **Return to admin** to continue. Use **People** to review the grants on this space.

## Import an open backlog

On **Dock rollout → Board**, expand **Import backlog** as the channel owner. Download the sample CSV. Choose it under **Review backlog CSV**. The preview shows two new tasks, one page and one dependency. Read both summaries before choosing **Import reviewed tasks**. Task readers outside this space can see the summaries. The normal rules for a newly created task run during import.

The board shows DOCK-1 and DOCK-2 in file order. Open the linked pickup page from DOCK-1. DOCK-2 waits for DOCK-1 on this board. Finish DOCK-1 to make DOCK-2 available. Dependencies guide the board. The general task editor follows the separate task workflow. Download the issue map for the visible source keys, row checksums, current states, task numbers, prerequisites and page codes.

Review the same file again to see two matches. An existing key with changed content or row position conflicts. Matching uses the initial source data, so an identical retry keeps later edits. The server validates your access and file checksum, checks for missing or circular dependencies and commits the batch together. A removed source remains reserved. Reusing that key will fail even if it no longer appears in your preview.

Use up to 25 rows and 8,000 characters per file. Keep the exact header and supply a unique uppercase key and a short, shareable summary. Separate prerequisite keys with spaces. Include all prerequisites in the same file. Supply both page fields or leave both empty. Page text becomes the first revision of a team-only page. Other rows create team-only channel messages. The importer records the current account and date. It does not reconstruct prior authors, permissions, approvals, sprint history or completed work.

## Access and collaboration

Use **People** to grant or revoke access for an existing internal account. In the public demo, try **demo.ada** as a delegate or **demo.sam** as a guest. Return to admin before switching. Use **Access & imports** for retention, file history, account delegation and [archive import](COMPANY.md).

| Role in a space | What the role can do |
| --- | --- |
| Owner | Manage membership and settings, edit content and review receipts. With task permissions, configure and sign off monthly results. |
| Delegate | Post and revise items, review suggestions, move mail, manage meetings and edit both grids. With task permissions, plan work and publish decisions. |
| Reader | Read team items and grids, react, reply internally, propose edits, acknowledge mail and respond to meetings. Task permissions are checked separately. |
| Guest | Read the latest version of items explicitly shared with guests and download their currently visible attachments. Replies, reactions, suggestions, task links, reports and grids stay private. |

A visible tab checks for updates every six seconds, or every 2.5 seconds in a server-backed discussion or inbox. The server checks permissions on each read and command. If a page changes while you are editing, compare the new version, choose **Keep my draft against revision** and merge before publishing. After a network failure reconnect and refresh the space before retrying. Page, grid, composer and reply drafts stay in memory across tabs of the same room. Changing spaces, leaving Team space, reloading or changing access can discard them. A removed member loses future access. Copies already downloaded remain with the recipient.

The board and reports require permission to work with the Tasks model. A removed or expired source item drops out of the board. Its independent task remains subject to the task’s own rules. Historical results are hidden if a contributing task falls outside the current view.

## Shared mail and calendar

For personal email, open **[Mail](../MAIL.md)** from the main navigation. The shared inbox below is for internal team handoffs. Connecting personal mail never grants this team access to it.

Choose **Mail & calendar → Inbox**. Select “Dock 4 pickup hours” in the list. On desktop use Up and Down to move between messages. On a phone use **Back to messages** to return to the list. Choose **Confirm receipt**. Editors can see acknowledgments. Choose **Compose**, enter “Friday handoff” and “Two crates ready”, then **Minimize draft → Resume draft → Deliver internally**. Everyone with team access to this mailbox can read the message. Use the flag to move it to **Follow up**. Search that folder for “crates”, reply and archive the message. Folder moves affect the whole mailbox. Replies stay hidden from guests.

**Compose → Load plain text email** reads a single-part UTF-8 .eml file up to 64 KB into a draft. Review the subject and text before sharing. Addresses and original sender permissions are omitted. The original subject and body identify a repeat import within this mailbox. The same content from different senders counts as one message. HTML, multipart mail and attachments require a separate migration path. **Email text copy** downloads the current subject and body as a new message file with a placeholder sender. This is a text copy for review. Save the original email separately if you need its delivery metadata.

Shared inbox messages, guest access and replies stay within this installation. Use the personal Mail client for external email.

![Seattle operations inbox with five messages and pickup hours in the reading pane](team-inbox.png)

### Schedule and change a meeting

1. Open **Calendar → Month** and select a date. On a phone, colored dots show days with events. **Today** returns to the current UTC date. In **Week**, choose an empty hour to start a draft. In **Agenda**, review the selected month in date order.
2. Choose **New meeting** if the draft is closed. Enter “Dispatch orientation”, select tomorrow, keep 09:00–09:30 UTC and choose **Weekly** with three occurrences. **Schedule** should show a series on the chosen date. Use **All day** to omit times. A timed event must end later on the same UTC day. Correct an invalid end time and try again.
3. Choose **Accepted** for the series. **Edit series** changes the title, agenda or time for every occurrence. Changing the time clears earlier responses. Use **Move or cancel this date** to move one date two days forward. The original date stays available to the editor for **Restore date**. Two occurrences of the same series cannot occupy the same date.
4. Cancel the second occurrence and confirm. Select a remaining meeting and download **Calendar file**. Check for two events with the updated dates. Canceled dates are left out. Reopen the original canceled day and choose **Restore date** to bring it back.

Meetings use UTC or all-day dates. The visibility period runs from the first scheduled date. Calendar files contain individual occurrences. No invitations or calendar updates go to another provider.

![Month grid and the selected Friday’s dispatch meeting with response and export controls](team-calendar.png)

## What comes out of the workspace

| Export | Preserved | Limit |
| --- | --- | --- |
| Workspace ZIP | Current authorized view, readable text, visible revisions, SHA-256 checked files, calendar dates, saved worksheet and budget | 25 MB total attachment limit. It is a review copy. Use a database backup for a full restore. |
| Word | Page title, visible revision, author, date, heading sizes and basic text styling | Lists export with visible markers. Use New page → Load Word paragraphs for a plain-text draft. The title and byline return as body paragraphs. Check the title and formatting before sharing. |
| Sheet JSON and CSV | JSON preserves cell addresses and formulas. CSV contains calculated values. | CSV input needs distinct nonempty headers, at least one data row and consistent widths. Empty rows and surrounding spaces are removed. Use JSON to reopen arbitrary layouts. |
| Excel | Numeric cells in columns A–C, labels in D, editable formulas and a total | Load Excel workbook accepts one visible sheet with values in A–C and labels in D, starting on row 1. Unsupported formulas or extra sheets block import. Styles and number formats do not carry over. |
| Budget JSON | Exact input rows with formulas and labels | Import loads a draft. Inspect the result and save to replace the current sheet. |
| Budget CSV | Item, Units, Rate and Amount in that order | Formula results become values. Spreadsheet-sensitive labels are prefixed with an apostrophe. CSV import trims surrounding spaces. |
| PowerPoint | Current task summary, up to four open tasks and editable budget charts | A dated copy. Later edits do not update the file. |
| Report JSON | Month, metric name, actor, time, list of included task IDs and SHA-256 checksum | A checksum detects changed content. It does not authenticate a signer independently of the installation. |

The two Office readers work locally and limit files to 1 MB with 2 MB of expanded XML across the parts read. They only load a draft. Review the result, especially dates, percentages and currencies that Excel stores as numbers. Unsupported layouts may require a simpler copy. Keep the source document.

The budget supports up to 40 lines, with an 8,000-character limit on the saved JSON field. Both grids support arithmetic, parentheses, cell references and one rectangular range per SUM, AVERAGE, MIN, MAX or COUNT. Each numeric budget cell rounds to two decimals. This planning sheet uses USD. Use the ledger for accounting.

For automatic reviews on a managed installation, the owner opens **Reports → Metric settings**, gives the metric a name, sets **Monthly snapshots** to **On** and chooses **Save settings**. The name labels the completion count. It does not change the calculation. Scheduled results appear under **Scheduled**. No email goes out.

A snapshot counts visible linked tasks in Completed state with completion timestamps in the selected UTC month. A current-month sign-off is a result as of that time. Expand a result to compare its task IDs with the current completion list. The saved result stays unchanged. On a managed server the hourly worker handles one outstanding UTC month per space per run, oldest first. It uses the records visible at run time. A late snapshot cannot recover expired or deleted evidence. It resolves the owner’s current access and records the worker as the actor. Disabled accounts cannot generate new snapshots. The portable and public demos have no scheduled worker.

## Verification

Run `npm test` for [permissions and formulas](../../tests/team.test.ts) and [scheduled report access](../../tests/customer.test.ts). After `npm run portable` and `npm run demo`, run `node tests/harbor.mjs` for the [sandbox walkthrough](../../tests/team-browser.mjs). Run `npm run test:browser` for the [two-session conflict and revocation exercise](../../tests/team-shared.ts). These browser checks use Chrome. See the [verification guide](CHECKS.md) for the separate role sweep, recovery tests and cost estimates.
