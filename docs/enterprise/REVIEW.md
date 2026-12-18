# Workflow review · December 18, 2026

**Follow-up.** [Personal Mail](../MAIL.md) adds a separate client for company-operated IMAP and SMTP or cloud accounts. T10 brings the register to 99 outcomes. Counts below describe the initial collaboration review.

**Local result.** Team space now supports an end-to-end handoff from a chat message to a task, a formatted decision and a report. Teams can paste an existing table into Sheets, work through a shared inbox and schedule a timed meeting. These are the five areas reviewed in depth. The broader product has much stronger evidence for individual business rules than for the experience of doing a whole job.

[Try the exercises](TEAM.md) · [Find a workflow and its test](../COVERAGE.md#what-each-workflow-cites) · [Reproduce the checks](CHECKS.md)

## What changed and how to check it

Use fictional data in one demo tab. Start in **Team space** as Harbor’s admin. Pick **Channels → Dock rollout** for Discussion, Pages and Sheets. Switch to **Mail & calendar** for Inbox and Calendar. The [browser walkthrough](../../tests/team-browser.mjs) exercises these paths. The [two-account test](../../tests/team-shared.ts) checks what happens when a second editor saves or loses access.

| Workflow | Friction found | Result to check | Remaining limit |
| --- | --- | --- | --- |
| T01 · Discussion | A subject and post form slowed down a quick message. Replies competed with the conversation. | Type “Truck due at 11”, press Enter, react, reply in the thread and create a task. The reply stays private when switching to a guest. | Updates arrive by polling. There is no presence indicator or direct messaging. |
| T03 · Pages | Plain text could not represent the structure or emphasis of a decision. | Apply a heading and bold text, publish and restore an earlier revision. The published page and Word export retain supported styling. A stale edit waits for a manual merge. | Pages hold up to 8,000 text characters. Word import reads plain paragraphs. Editors publish separate revisions. |
| T04, T09 · Budget and Sheets | Adding a single cost line at a time made ordinary tables impractical. | Paste the [three-row sample](TEAM.md#work-with-a-grid), fill down and total it. Verify 38. Undo a circular reference and save. A competing save leaves the draft available to download. | One 100 × 12 worksheet per space and a separate 40-line USD budget. Excel files use the budget layout. No shared live cursor or automatic merge. |
| T05 · Shared inbox | Repeated posts obscured the sender, subject and current conversation. | Open a message in the reading pane, confirm receipt, minimize and resume a draft, deliver internally and archive it. On a phone, return from the message to the list. | Mail goes to the shared internal mailbox. No external mail service is connected. Folder moves affect everyone. |
| T06 · Calendar | A sequence of entries hid open time and the effect of moving one occurrence. | Pick a week slot, schedule three meetings, move one, change the time, then cancel and restore a date. Inspect the exported calendar for the new times. | Timed meetings use UTC within one day. Weekly repeats and all-day dates are supported. External invitations and two-way sync remain open. |

**Draft recovery needs care.** Chat, mail, replies, page and grid drafts can survive a switch between tools in one open room. Publish, send, save or download before leaving. A reload resets the public demo, including saved changes. A portable file or signed-in workspace keeps saved work. Test draft recovery after a browser restart before relying on these tools for long editing sessions.

## How far the checks reach

- **Navigation.** The [public demo sweep](../../tests/demo-coverage.mjs) visited 1,060 screen, account and width combinations. It included the administrator, 31 demo accounts, 106 record types and 18 Company workflows. The administrator opened all 130 distinct public catalog destinations on desktop and at 375 pixels. The sweep detects failed reads, blank pages, some access errors and horizontal page overflow. It cannot judge the usefulness of a screen or catch every clipped label.
- **Business rules.** The [lifecycle suite](../../tests/lifecycle.test.ts) exercises a completion path for each built-in model and the playbooks in 16 application packages. [Guide tests](../../tests/guides.test.ts) check invalid decisions across 37 guided workflows. The [full browser suite](../../tests/browser.ts) also runs selected journeys across service, sales, HR, approvals, finance, operations and account management.
- **Evidence quality.** All 98 registered outcomes remain **Partial**. Nine cite a browser test as their primary evidence and 89 cite a rule or storage test. Multiple outcomes share files and some have additional tests. These counts describe documentation links. They do not measure a pass rate, production readiness or user satisfaction.

## Where the evidence was weakest

Nine outcomes previously cited implementation files alone. Six now have additional tests. The other three had relevant checks that the register now links directly. Each row below separates observed behavior from a more demanding exercise that still needs work.

| Outcome | Evidence now linked | Next exercise |
| --- | --- | --- |
| C07, C08 | [Partner and outreach tests](../../tests/guides.test.ts) reject an expired registration, denied permission and a follow-up after a stop request. | Resolve two claims on one deal. Withdraw consent while several campaigns are queued. |
| H12 | [Lesson completion](../../tests/response-browser.ts) records a reader’s acknowledgment. | Expire a certification and assign a refresher to the correct cohort. |
| F02, G03 | [Sourcing and assessment tests](../../tests/platform.test.ts) preserve related purchases, contracts, questionnaire text and scores. | Exercise confidential bids, split awards and expiring supplier exceptions. |
| G02, G05, G06 | [Platform tests](../../tests/platform.test.ts) check a failed control opening an issue, restricted access to a response task, and approval before the signing stage. | Check independent retesting, evidence custody and a signature tied to the approved document. A signing state alone supplies no signature. |
| G08 | [Promotion checks](../../tests/guides.test.ts) block review when checks fail. | Match a deployment receipt to the approved package and rehearse rollback. |

For the next review, start with work that can lose a draft or expose another person’s information. Give the reviewer named in the [register](WORKFLOWS.md) a fresh account and fictional input. Observe a first attempt without the walkthrough, then repeat after a rejected change, an interrupted connection and a role change. Record where help was needed, confirm the saved result from a second session and repeat with keyboard-only navigation and a screen reader. This review used Chrome and synthetic data. Independent usability, assistive technology, real-device and production-scale checks remain open.
