# Galactique workflow guide

[Feature guide](FEATURES.md) · [Start the demo](../README.md) · [Product participants](PARTICIPATION.md) · [Coverage ledger](COVERAGE.md) · [Verification](STATUS.md)

Choose [Try the live demo](https://beta.galactique.org/) to start as admin with fictional data. No sign-in or key is needed. Keep one tab open for each walkthrough. Switching roles preserves edits in that tab. Reloading resets them. For saved work, [request a dedicated company instance](HOSTING.md).

The sample accounts below work in the local demo and portable HTML. Customer installations start empty. Use [directory provisioning](DEPLOYMENT.md#product-duties-and-external-participants) for real assignments. Each duty grants staff access to a set of record types. Specialized workflows check all required grants again on the server. A named agent specialist adds no permissions.

## Choose a workflow

Use [the feature guide](FEATURES.md#find-a-use-case) for the full menu. The [workflow register](enterprise/WORKFLOWS.md) pairs each business outcome with a proposed acceptance test. Search by the ID below in the [offline explorer](enterprise/index.html). The [Workflow library](#follow-a-guided-workflow) in the app covers staged record forms. Team space has its own views.

| What you want to do | Where to start | What to check |
| --- | --- | --- |
| P10 · Switch roles | [Public demo](BETA-DEMO.md#open-two-roles) → **Impersonate user** | Try a request as demo.sam and the response as demo.james. Use **Return to admin** between roles. Reload to reset. |
| T01 · Check a guest’s view | [Dock rollout](enterprise/TEAM.md#check-the-same-work-as-a-guest) → **Discussion** | Post a team-only message. As demo.sam, check that the shared pickup hours appear and the internal thread stays private. |
| X06 · Turn a delay into a decision | [Discussion → Create task](#from-a-message-to-a-decision) | The desk sees the task title. A team editor reviews and publishes the decision. |
| G07 · Plan a sprint | [Board](enterprise/TEAM.md#from-a-delivery-delay-to-a-monthly-report) → **Start sprint** | Complete one of two committed tasks. Close the sprint and check that the remaining open task carries forward. |
| T02 · Bring in open issues | [Board → Import backlog](enterprise/TEAM.md#import-an-open-backlog) | Import the sample CSV. Review it again for two matches and no new tasks. Check the prerequisite and download the issue map. |
| T03 · Restore a shared page | [Pages](enterprise/TEAM.md#access-and-collaboration) → **Shift handoff checklist** | Format a heading, publish and restore an older revision as a new one. Try a Word draft or review an edit from a second account on a managed installation. |
| T09 · Build a shared worksheet | [Sheets](enterprise/TEAM.md#work-with-a-grid) → A1 | Paste three rows and fill a formula down. Confirm the total is 38 before saving. |
| T04 · Check a budget | [Budget](enterprise/TEAM.md#what-comes-out-of-the-workspace) | Multiply 8 by 12.25 and save. Reload the Excel or JSON export to check the formula. The CSV shows 98.00. |
| T10 · Use a personal mailbox | [Mail](MAIL.md) → Inbox → Morning dispatch notes | Star it and reply with a pickup time. In practice mode check Sent and confirm no message leaves the tab. |
| T05 · Acknowledge shared mail | [Mail & calendar → Inbox](enterprise/TEAM.md#shared-mail-and-calendar) | Confirm receipt, load a plain email draft and move the internal message to Archive. No external delivery occurs. |
| T06 · Change a weekly meeting | [Calendar](enterprise/TEAM.md#shared-mail-and-calendar) | Choose a time in Week, edit the series and move or cancel one occurrence. Verify the remaining dates in the calendar file. |
| T07 · Review a month | [Reports](enterprise/TEAM.md#what-comes-out-of-the-workspace) | Sign off a UTC result, compare saved and current tasks and check the JSON. PowerPoint shows the current board and saved budget. |
| T08 · Take a review copy | [Team space → Export](enterprise/TEAM.md#what-comes-out-of-the-workspace) | Inspect the ZIP for visible files and revisions. Use a database backup for recovery. |
| P11 · Request a company instance | [Hosting guide](HOSTING.md) | The owner signs in with an email and passkey, verifies the request and queues a separate installation. The first company administrator invites team members to sign in at their company address. The demo remains anonymous. |
| P12 · Estimate costs | [Agent studio → Monthly costs](#try-ai-and-check-monthly-costs) | Download an estimate with hosting, storage and reported AI usage. Check the missing counts. |
| P13 · Run recurring work | [Automations → Build](AUTOMATIONS.md) | Revise a rule, check which examples run, get administrator review and open the resulting work in Activity. |

Press **Command K** or **Ctrl K** in the workspace to open search. Try “Calendar”, “Sheets”, “Pages”, “Team inbox” or the name of a guided workflow. Choose the matching destination. Internal accounts see Team space shortcuts. Guided forms depend on your model permissions.

## From a message to a decision

1. Start in [Dock rollout](https://beta.galactique.org/#team?kind=channels&code=DOCK) as admin. In **Discussion**, choose **New message**. Post “Delayed arrival” with “The next truck arrives at 11” and keep **Team only**. Choose **Reply in thread** and suggest a pickup time.
2. Choose **Create task** on the post. Enter “Confirm delivery date”. A task may reach someone outside this space. Leave private details in the thread.
3. Open **Board → Start sprint**, enter a name and choose **Begin sprint**. Add the task to the sprint, then **Start work → Complete task**. Check the progress against committed tasks.
4. Choose **Write decision → Draft from task**. Enter “Delivery policy” as the page title, edit the draft and choose **Publish decision**. Find the page under **Pages** and the completion under **Reports**. This path works with local commands.
5. Return to **Discussion**. Impersonate **demo.sam** and reopen **Team space**. This guest can see “Dock 4 pickup hours”. The team-only message, its replies and the board stay private. Return to admin to continue.

The [Team space walkthrough](enterprise/TEAM.md) covers two-editor conflicts, imports, revisions, exports and reporting limits. For [Company workspace](enterprise/COMPANY.md), try the review queue, map a CSV or follow a manufacturing order across roles. The [portable practice company](enterprise/PRACTICE.md) also covers hiring, time, expenses, forecasts, payments and ledger corrections.

## Try AI and check monthly costs

- **P05 · Watch a recorded example.** As public demo admin, open [Watch AI demos](https://beta.galactique.org/#agent?replay=1) → **Licenses** → **Show answer** or wait for playback. Check for 18 unassigned seats and a separate shortage of four. **Customer reply** shows a draft you cannot send. Use **Replay** to start over. Press **Escape** to return to local commands with your draft intact. If you switched roles, **Return to admin** first. [Playback](BETA-DEMO.md#watch-an-ai-example) uses a fixed fictional snapshot, makes no provider calls and appears only in the public demo. The portable app uses local commands.

- The public demo and impersonated sessions use local commands. [Request an instance](https://beta.galactique.org/request) for a company address and separate database. After a private handoff, the company administrator opens **Users → Add user**. Follow [P11](HOSTING.md) for approval, retry and verification.
- Hosted company instances start with local commands and can use a separate AI provider configuration. The [internal testing accounts](BETA.md#agent-on-the-beta) alone share **25 turns and 75 provider requests per UTC month**, with **five AI turns total** per account. Failed attempts can count.
- As demo admin, open [Agent studio](https://beta.galactique.org/#specialists) → **Monthly costs**. Enter 7.50 for hosting and 0.03 for storage. Choose **Download estimate** and check for $7.53 with zero provider usage. On a managed installation, review [model rates and missing counts](enterprise/CHECKS.md#estimate-an-installations-cost) before comparing the estimate with an invoice.

## Start with the work that needs you

In the [Agent](https://beta.galactique.org/#agent), ask “what are my top priority work to do today”. If a saved answer still suggests connecting OpenAI, select **Try this question again**. A saved answer records the earlier conversation. Retrying reads current records without modifying them.

The personal list includes assigned tasks, eligible approvals and requests waiting for your reply. Critical work, overdue work and work due today rise to the top. Paused tasks and items waiting on other approvers come last. Optional feedback and equipment confirmations appear separately. An empty personal queue can coexist with unassigned work. Staff can ask “What are my team's top 3 priorities?” to check their group. “What's due today?” narrows deadlines to the browser’s calendar day.

Other local questions include “How many open incidents by group in the last 7 days?”, “What can we automate?”, “Show alert spikes” and “How do I connect a screen?” These use targeted lookups. For an unfamiliar question, use the record number, the relevant queue or **Talk to a person**. Provider access is optional.

## Follow a guided workflow

1. In the [Workflow library](https://beta.galactique.org/#guides), search for “Minimum Mbps” and open **Service tests**. The [data catalog](https://beta.galactique.org/#guides/all) also lists visible fields and links for models without a guide.
2. Choose **New service test** and enter a short description and test location. In **Fill details from text**, paste the four lines below. Review the matching values and line numbers, then choose **Apply 4 matches**. Only the selected form values are saved when the record is created. Duplicate labels, filled fields and reference lookups are skipped.

   ```text
   Minimum Mbps: 100
   Maximum latency (ms): 45
   Measured Mbps: 80
   Latency (ms): 20
   ```

3. Enter the circuit identifier and review the failing throughput check. Follow the displayed stages and enter an escalation reference before completing the failed test. Measurements come from the operator. The workflow never probes a network.

The [guided workflows](COVERAGE.md#guided-workflows) include release promotions, audit evidence, price and agreement review, partner deals and site readiness. Stages enforce the same checks for API clients. Managed deployments require a separate eligible reviewer for gated records. For multi-step apps, administrators can open **Playbook launch policy** and record a reason to pause or resume starts. A pause applies across revisions. Existing runs continue. Replaying a successful launch with the same token returns the original run.

## Verify business outcomes

Use the [workflow library](https://beta.galactique.org/#guides) to find each guide. After creating a record, enter the fields required by the next stage and check the explanation when an action is blocked. In a managed workspace a reviewer needs access to the record and approval authority. A requester, creator or contributor cannot independently approve their own work.

| Workflow | What to try | Limit |
| --- | --- | --- |
| Financial disputes and appeals | Use fictional references, claim 80 of an original 100 and award a partial credit of 60. After review and closure, link an appeal. An additional 21 must fail. An additional 20 fits the balance. | No payment, bank lookup or card network. Use the Finance group and the disputes duty. |
| AI use case reviews | Enter a target of 95 and an observed result of 90. An unrestricted release fails. Record the control and a future review date. | Results and evidence are supplied by the operator. |
| Regulatory changes | Link the responsible person, policy, control and implementation evidence. Explain delays beyond the effective date. | No automatic regulatory feed. |
| Healthcare operations | Assign a facility service. Try an overlapping visit in the same room and then an adjacent time. | Nonclinical synthetic work only. Use the Operations group and facility services duty. |
| Dealer warranty claims | Check the purchase and failure dates and the inspected serial. Submit another claim for the same failure to verify duplicate handling. | The warranty duty covers local claims. |
| Operational technology | Test overlapping windows for a shared equipment record and for separate assets on the same line. Verify the return to service. | Requires access to referenced equipment. No machine connection. |
| Retail store operations | Report fewer passes than planned. Supply remediation, recheck date and passes for missed checks. | One checklist per store record. |
| Vulnerability response | Link an item and advisory, review a bounded exception, then verify resolution. Duplicate active reports fail. | Requires access to the linked configuration item. No live scanner. |
| Telecom service orders | Link an account and check site capacity. An interrupted activation requires a restored outage. | Requires access to the referenced records. No carrier provisioning. |

The [decision tests](../tests/guides.test.ts) and [lifecycle tests](../tests/lifecycle.test.ts) use synthetic records. A permission to work on a guide does not automatically grant access to every referenced model.

## Transfer tasks and complete field work

* Ask the local Agent to “Delegate TASK1000001” using an actual open task number. Review the proposed teammate. The recommendation uses outstanding task counts for eligible agents in the assignment group. Choose **Request approval for this transfer**. Alternatively, expand **Delegate tasks with approval** under Workflow library to specify up to ten task numbers and an exact account name.
* A task approver other than the proposer or proposed recipient reviews the affected records. The proposer has one hour from proposal creation to run the transfer. Refresh before running. A changed task prevents the entire batch. The author or an eligible reviewer can restore prior owners while versions still match and the former owners remain eligible. History stays intact.
* Ask “Add VIS1000001 to my calendar” using the ID of an accessible scheduled record. Review the current time range and download the private calendar file. Import it manually in your calendar. The file contains a fresh event ID, record number and time. Repeated imports can create duplicate events.
* Open an assigned visit as its technician before going offline. Confirm travel, arrival or completion. The tab retains one unsent action per visit in memory. If you close the record, the unsent updates list lets you reopen the draft or discard it. Reconnect and choose **Check and send**. Review changed details before using a newer revision. Discard an obsolete action. Refreshing the page or signing out clears drafts. Keep the tab open.
* In **Settings**, choose **Language and dates**. Changing the browser preference reloads the page. Spanish navigation and shared timestamps are available. Product-specific terminology, account content, forms and Agent text may remain in English.

## Recover access and protect a note

On hosted workspaces, verify the recipient and enter their email in **Users → Add user**. Select a role and deliver the private invitation. The recipient chooses **Create passkey** on the correct company address, then uses **Continue with passkey** on subsequent visits. If access is lost, verify their identity before using **Reset passkey**. This revokes their old sign-in and sessions. See [company access and owner recovery](HOSTING.md).

On legacy key-based installations only, eligible locally managed team members can open **My account → Set up a recovery code**, confirm the current workspace key and store the single-use code privately. Use **Use a recovery code** on the sign-in page with the account name. Store the new key, sign in and generate a fresh code. Recovery invalidates earlier sessions. The code expires after 90 days and is replaced on enrollment or invalidated by an administrative change. Server-roster accounts, administrators, portal accounts and company sign-in users retain their existing recovery paths. The [saved-code guidance](https://pages.nist.gov/800-63-4/sp800-63b.html) informed this design. Independent review and external notifications remain outstanding.

Open **Protected** on a staff record. Enter a sample note and optionally attach one file of up to 512 KiB. Save the two new keys separately before confirming the upload. Reopen the note as the same user with either key. Rotating creates a fresh encrypted revision and replaces both keys for the current copy. No server operation can recover a lost pair. Account recovery does not recover these keys. Ordinary fields, regular attachments and earlier backups remain outside this feature. The beta remains for synthetic data.

## Build in an isolated sandbox

1. From a local checkout with dependencies installed run `npm run build`, then `npm run sandbox`. Open the loopback address printed in the terminal and use its temporary key. Use a separate browser profile if another loopback workspace is open.
2. For a representative workload, an administrator can download a sample template in Platform studio. Run `npm run sandbox -- /path/to/sample.json`. The template contains only counts of open tasks and incidents for each priority, capped at 25 per cell. These counts can themselves be sensitive. No source titles, content, identities or credentials travel with the template.
3. Test the application in the temporary workspace. Export its application definition. Review the imported JSON in the destination designer, test the steps and publish only after review. No records or accounts are promoted. The sandbox has no write-back connection and ends after one hour or on shutdown.

To partition portfolio work, use a distinct managed deployment and database per unit. The [isolation checks](../tests/isolation.test.ts) exercise identities, queries, reporting, plans and project references across two database bindings. A group inside one tenant does not create a separate portfolio partition.


## Test a workflow before publishing

In **All applications → New application**, open **Draft a workflow from text**. Enter “Build a workflow called Office move: Pack equipment alongside Prepare the space [workplace], then Confirm arrival”. Select **Generate draft**. Review the two parallel steps and verify that Confirm arrival depends on both. Select **Test launch**. The server checks the proposed version, dependencies and permissions, attempts the first steps, then rolls back the trial. The check does not simulate later approvals or business decisions. Database number sequences can advance. Publish only after reviewing the result.

The Agent accepts the same structured English and can propose publication to administrators and developers. It uses a separate confirmation. Previewing a proposal checks publication, and applying it publishes the app without starting a run. Use the designer to test a launch.

## Compare an inventory feed

In **Platform studio → Data & API → Compare inventory snapshot**, paste a JSON snapshot containing a feed name, source and devices. See the [API example](API.md#inventory-snapshots). Select **Preview snapshot** to review changed values, matches by serial number and fields protected by higher-priority data. Select **Apply reviewed snapshot** only after reviewing the complete feed. The next comparison lists devices absent from that feed. Missing devices retain their records. A changed record or a different submission requires a new preview.

## Find evidence and follow up

- **Connections** on a staff record shows accessible links up to two steps away, with at most 50 per step. Incidents and cases may include similar closed examples and a suggested team. The suggestion needs at least two supporting examples and 60% agreement among the selected matches. It never reassigns work.
- [Work insights](https://beta.galactique.org/#analysis) surfaces repeated tasks, alert spikes and submitted exposure reports. Review the evidence and open a draft to follow up. Repeated titles and elapsed time are signals for review. Elapsed time includes waiting. **Alert patterns** compares the last 24 hours with the prior seven days using a restricted set of operational terms. Values outside the vocabulary are masked. Opening a source record shows its actual content to authorized operators.
- [Learning and updates](https://beta.galactique.org/#learn) searches up to 1,000 visible, recently updated publications and suggests relevant services. Authors can publish a lesson or announcement. **Feature for team** orders equal matches. **Audience** controls visibility. Acknowledgments are per revision and repeat submissions count once. Staff see aggregate totals. Administrators can use **Search vocabulary** to add words to a synonym group, compare a test query before and after the edit, then publish. The preview reflects administrator visibility. Employees keep their own publication access.
- **Sales operations** lists opportunities by close date. On a phone, check **Accounts**, then **Accepted** to open a buyer-approved quote. Choose **Sales order** and verify the locked buyer and amount before creating the order.
- [MCP tools](https://beta.galactique.org/#tools) previews read-only searches under your own permissions. Expand **Live reporting API** for a dashboard URL and a preview of scoped aggregate counts. See the [API guide](API.md#read-only-work-tools) to use a dedicated account with a local client.

## Get help and follow a conversation

1. As **Jules Rivera**, open **Agent** and choose **Show open cases**. Select **Talk to a person**. Review both fields. The message starts with your last prompt. You can include the last answer explicitly. Sending creates a personal case with the reviewed text. Prior conversation history stays in the agent thread.
2. As **Nina Park**, open **Support chat**. Take the conversation directly from **Waiting** or open **Team workload**, choose a capacity, go available and use **Route next**. Open **My queue**, select the case and reply.
3. Return as Jules. Read the reply, end the chat and rate the support once. The case remains open for follow-up. See [the mobile transcript](chat.png).
4. As **Sam Taylor**, start a direct chat instead. It creates an incident for IT. An employee can also ask for help while working in a staff role. The IT queue requires incident access. The customer queue requires case access. Suppliers retain their existing purchasing portal.

Each support worker can opt into one to ten active conversations per queue for an hour. Zero pauses routing. A staff member triggers each assignment. The server considers the oldest waiting conversation and chooses an eligible person with the lowest fraction of their capacity in use. A requester cannot pick up their own chat. Direct pickup can bypass the capacity preference. The transcript and staff queue poll about every four seconds. Open conversations and those on records updated in the last 30 days feed the workload view. First response measures elapsed time until a staff message. Counts group by current assignee, so handoffs can change attribution.

Chat messages are public record activity. A named account contact's company support administrators can see activity for that account. The dedicated chat view is restricted to the original requester and eligible staff. It displays the latest 100 messages. Use the record for earlier activity. Never put credentials in a support message.

This implementation has no external messaging adapter, shift forecast or speech channel.

## Confirm equipment and investigate a discrepancy

1. As an administrator or hardware agent, open **My equipment → Equipment audit → Add hardware**. Set a serial number and select the device holder's internal account. The record owner is responsible for managing the work. Move the device through **In stock** to **In use**.
2. Find it in **Equipment audit** and choose **Request confirmation**. As the holder, open **My equipment**, compare the serial number, select an answer and choose **Send response**. The holder sees a device summary without the internal journal. **Report an issue with this device** starts a separate incident.
3. If the holder answered no, filter for **Missing** in the audit. Investigate, enter the outcome and choose **Complete review**. Correct the record separately if needed. A change of model, serial number or holder, or leaving **In use**, clears the previous confirmation. A reviewed or confirmed device can be checked again.

For a regulatory audit, open the separate [asset evidence guide](https://beta.galactique.org/#guides/evidence). Link the audit, compare the verified and expected population, document exceptions and send the evidence for review.

## Rate a completed service

1. As an internal requester, open **Service feedback** after your request has closed. Invitations are available for 90 days for [eligible services](API.md#equipment-and-service-feedback).
2. Choose a rating from 1 to 5, optionally pick a topic, then submit. To dismiss the invitation permanently, choose **Skip** and confirm. Responses are tied to the account and cannot be edited. Skipped surveys do not affect scores.
3. As a staff member, open **Service feedback** to see average scores, low ratings (1 or 2) and topic counts for services you can work on. Results include the last 90 days of responses. Small groups can make individual answers easy to infer.

The question and eligibility rules are fixed. For administrator event history, see [account exports](BETA.md#everyday-workflows). These downloads cover account activity only. There is no continuous log export service.

## Respond to an interruption

**Reese Patel** holds operations, service desk and customer support duties. Open [Service response](response.png). Only sections with the required grants appear.

| Section | Required models | Try it |
| --- | --- | --- |
| Service health | service, outage | Open Customer sign-in. Change the window. Review actual and allowed downtime. The local command “Check service health” returns up to 20 active services. |
| On call | rotation, incident | Review coverage for the next 24 hours. Assign an unowned incident to the current primary or choose the named escalation contact. If yesterday's demo shifts have elapsed, create a current shift with an incident-eligible owner. |
| Customer impact | case, problem | Select open cases and create or select a problem. Write an update, check the selected recipients and publish. Each requester sees the public comment on their case. The internal investigation and other accounts' case IDs stay private. |
| Recovery exercises | continuity, risk | Switch to **Chris Baker** on the Security team. Choose the approved plan. Record three hours of recovery and zero hours of data loss. This exceeds the sample two-hour target and opens a risk. Record a second failed exercise and check the existing open risk. |

The availability calculation clips logged intervals to 7, 30 or 90 elapsed days. It merges overlaps and counts ongoing interruptions through the observation time. Restoring an outage with a valid past start fills in a missing end. Incomplete records are flagged. A result depends on accurate outage entry. There is no external uptime measurement, calendar exclusion or alert delivery. Enter shift and outage times in UTC. Gaps, overlaps and stale shift versions prevent dispatch. Coverage is computed from dated shifts without recurrence or paging. An exercise records supplied measurements. It never initiates a failover or restoration.

The service page covers up to 250 active services. More than 5,000 matching outages requires a shorter window. Up to 100 outage rows are available for detail across services. The roster accepts up to 1,000 matching shifts. Other lists show up to 250 candidates. A case update covers at most 50 versioned cases per transaction.

Check the [service calendar tests](../tests/service-calendar.test.ts) for pauses and deadline changes, and the [response tests](../tests/response.test.ts) for coordination across teams.

## Compare investments

As **Alexis Grant**, open **Operational reports → Applications**. Annual costs are grouped by the recorded Invest, Tolerate, Migrate or Eliminate disposition. Select **Plan demand** on Warehouse scheduler. Enter an implementation budget and business case. This creates a linked draft and preserves the source cost and version. The agent accepts “Draft demand for APP123 budget $500 because support is ending” with an actual application ID. Check the preview and apply it. An open demand or a changed application blocks a repeated or stale proposal.

Then open [Portfolio planning](planning.png). The demo has approved demands ready for comparison. Choose a goal, year and budget. Save one combination, then save another. The expected benefit is an estimate. Over-budget scenarios can be compared. Only an in-budget scenario can be funded. The agent can compare the 12 most recent scenarios with “Compare portfolio scenarios”.

Use **Alex Morgan** to review funding. The server rechecks the active goal, demand approval and versions, project links, eligibility, budget and uniqueness. It creates the linked projects, completes their demands and records one funded scenario for the goal and year in one transaction. This action changes workflow records only. No money moves. There is no uncommit or accounting integration. In customer mode the reviewer needs demand approval authority and independence from the proposal and its source demands.

Select a scenario and choose **Export PowerPoint** to download editable slides with its status, totals, demand rows and project links where available. Each download is a snapshot. Export it again after funding.

Scenario inputs use USD. The API stores line totals in integer cents. Supply the budget limit in dollars. Up to 50 approved demands fit a scenario. The page loads up to 250 active goals, 250 eligible demands and 100 recent scenarios.

Verify the scenario against the [planning checks](../tests/response.test.ts) before using its totals.

## Review costs, equipment and reporting

**Operational reports** and the agent use the same scoped server calculation. Each report includes up to 250 of the latest matching records. The page indicates when totals are partial and when data is excluded. Narrow the search before acting. The agent can show ten source records and the local command lists up to five examples.

| Account and local command | What to check |
| --- | --- |
| **Morgan Ellis** · Review hardware warranties | Expired warranties and those due today or within 60 days for open assets. Missing dates are flagged. |
| **Morgan Ellis** · Review software licenses | Seat shortfalls, unassigned seats and approaching or overdue renewals on active licenses. Seats in one product never offset a shortage in another. |
| **Reese Patel** · Review cloud budgets | Open budget records, spend and sum of overruns in USD. Check for overlapping reporting periods. |
| **Casey Wong** · Compare verified emissions | Energy and reported emissions across two calendar years. Only approved, verified readings qualify. Duplicate site and date pairs are excluded for correction. A missing or zero baseline produces no percentage. Compare site and period coverage before interpreting changes. |
| **Alexis Grant** · Review business applications | Annual cost by disposition and migration and retirement candidates. Implementation cost needs an explicit estimate. |

These reports use manually entered or imported values. Device discovery, vendor statements, automated reclamation, emissions factor libraries and external attestation remain outside the implementation.

## Govern the agent and explain decisions

1. As **Alex Morgan**, open [Agent studio](studio.png). Give the default Service Desk specialist a name. Leave Find and Record enabled and the proposals empty. Publish it.
2. Switch to **James Wilson**, open **Agent**, select the specialist and run **Show open incidents**. Read the sources. A read-only specialist cannot save a proposed change. A revision or disable action invalidates outstanding proposals for the previous version. The general agent remains a separate choice. The restrictions apply only to conversations with that specialist.
3. In **Activity**, review saved turns and proposal outcomes grouped by specialist revision. **Token costs** uses rates you enter per million tokens. Input includes cached tokens, so those are subtracted before the uncached rate is applied. The 30-day totals include only retained, completed turns with reported usage. Missing counts, failed turns, deleted threads and other fees can make the result differ from the provider invoice. Rates stay in the page.
4. In **Access analyzer**, enter another person's exact account name and record ID. Compare Jules with Cameron on a personal support case. This uses current record policy and logs the inspection. It reports eligible field names, participant actions and approval access. Individual values can still be hidden by reference rules. The analyzer leaves your session unchanged. On the hosted beta, administrators can also [impersonate a user](BETA.md#impersonate-a-user) to try an entire workflow.
5. Open an eligible pending approval. Check the recipient, outcome, warnings, independence and recent outcomes for similar records. The comparison counts approved and rejected records updated in the last 90 days, filtered by product or catalog item where present. “Summarize approval” followed by the record ID invokes the same checks. A human decides on the record.

The portable build uses built-in commands. Free-form guidance requires a configured server provider. Provider requests can include the specialist name, guidance and allowed tools in addition to conversation data. Review the [agent data flow](../README.md#try-the-different-roles) before connecting a provider.

See the [Agent tests](../tests/agent.test.ts) for permission checks and the [cost walkthrough](enterprise/CHECKS.md#estimate-an-installations-cost) for usage reporting.

## API quick reference

Use the [customer authentication rules](API.md#customer-mode). Prefix these routes with `/api`. A record reference below contains a current `id` and integer `version`. After a conflict retrieve the source and review the changes again.

| Method and path | Inputs and effect |
| --- | --- |
| GET /support | Query `mode` is personal, waiting, mine, team or ended. Optional offset. Up to 30 conversations. |
| POST /support | Send title, message and optional fromAgent. The origin label is informational. The request never fetches an agent thread. |
| GET /support/:id | Summary and recent messages for the requester or support staff. |
| POST /support/:id | Send version and action. Use claim, leave, end, send with message, or rate with integer score 1–5. |
| GET /support/workload and /support/capacity | Queue totals or opted-in people and active counts, restricted by model. |
| POST /support/capacity and /support/route | Both take table case or incident. Capacity also takes an integer capacity 0–10. Route assigns one conversation. |
| GET /response/services, /response/shifts, /response/problems and /response/drills | Query with days, group or q as appropriate. |
| POST /response | Action route takes incident and shift references with optional backup. Link takes cases and either problem or title. Update takes cases, problem and message. Exercise takes plan, hours, loss and notes. Use lowercase action names. |
| GET /reviews/:table | Use asset, license, cloud, energy or application. Optional q and calendar year. |
| POST /reviews/application | Send id, version, budget as a decimal string and reason. Creates one linked draft demand. |
| GET /planning | Eligible goals and demands, recent saved scenarios and the reviewer's authority. |
| POST /planning | Save with action save, title, year, goal reference, numeric limit in USD and items as demand references. Fund with action fund and the saved scenario UUID in id. |
| POST /access-review | Administrators send name and record id. |
| GET /approval/:id | Pending decision summary for eligible reviewers. |
| GET /specialists | Administrator catalog, activity by version and retained usage by model. |
| POST /specialists | Send version 0 for a new profile or id and current version to update. Include name, group, instructions, starter, tools, actions and enabled. See the [allowed values](../shared/specialists.ts). |
| POST /agent | On the first prompt, optionally include specialist as a reference to a published revision from GET /agent. The server binds that revision to the conversation. |

See the [database scenarios](../tests/response.test.ts), [provider adapter checks](../tests/agent.test.ts) and [browser walkthroughs](../tests/response-browser.ts) for runnable examples.
