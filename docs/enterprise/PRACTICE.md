# Run Harbor operations

Open [Galactique.html](../../Galactique.html) in Chrome or Edge. As Alex Morgan, choose **Practice company → Open practice company**. The [direct practice link](../../Galactique.html?practice=company#practice) also works in a browser. The portable app creates a separate local database with fictional people, an open deal, a pending transfer, an incident and a journal. It stores your decisions in that browser. **Return to main workspace** switches back to the original database and original demo user. For another fresh run, open the portable file in a separate browser profile.

Use **Practice company** in the sidebar between steps. Clicking a person's action switches to their demo identity. In production, each actor would need their own authorized session. This walkthrough and the portable demo are for synthetic data.

## 1. Change teams without losing the sale

1. As Maya Chen, approve Jordan Cole's outgoing move. As Owen Reed, approve the incoming move. Both see positions, the effective date and the number of open items. Only an administrator sees the proposed work list in the transfer.
2. As Alex Morgan, apply the move. The application rereads the seller's open tasks and opportunities and checks every ID and version. An edit, addition, closure or invalid successor stops the transaction. Cancel a stale proposal, prepare a new one and ask both managers to review it again.
3. As Owen, decide the pending leave request. As Jordan, open **People & leave**. The assignment history shows when the change took effect and when it was recorded. The annual balance distinguishes pending and approved days. A future approved request can be withdrawn.
4. As June Patel, open **Sales pipeline → Forecast**. Select **Before handoff**. The 48,500.00 opportunity moved from Jordan to June. At 60 percent probability, the team still has 29,100.00 weighted pipeline. Each seller has a 75,000.00 monthly target. The target is compared with won amounts.

**Boundary.** A dated transfer requires manual application by an administrator on or after its UTC effective date. It moves all open tasks and opportunities to one eligible successor, preserving closed work. It updates the staffing assignment and pending leave routing. Directory roles, team grants and external accounts require separate administration. The rehearsal does not remove the former owner's sales permissions. A worker has one active position. There is no retroactive correction after application.

## 2. Convert a qualified lead

As June, open **Sales pipeline → Leads**, choose **Review conversion** on the warehouse rollout and select **Harbor Supply**. Leave the opportunity option checked, enter 10,000.00 at 50 percent and choose a close date in the same month as the renewal. Convert once. Check **Contacts** for two people at the same company. Compare the saved forecast again. Weighted pipeline is now 34,100.00 if the original deal has not changed.

A new company can also be created and activated. A matching email needs explicit confirmation before linkage. The same normalized email cannot represent two different people. A conversion retries by lead and exact input. It rejects changed input once the lead has converted. Sales snapshots use one reporting currency, a monthly close date and per-deal rounding. Undated deals, invalid amounts and missing open probabilities are listed for review. Seller targets are assigned by an administrator. Territory hierarchies, splits, fiscal calendars and conversion rates remain open.

## 3. Rehearse a queue

Use **Platform studio → Migration** for a [local preflight](INCIDENT-REVIEW.md). That screen only needs counts. **Platform studio → Staging** saves a separate `galactique-history-1` package that includes journal text and attachment bytes. On a server, staging sends the package to the workspace. Only administrators can read it. All saved runs are retained. Do not upload production data.

- Select **Stage synthetic example** in a blank workspace. Harbor already has a verified example. Inspect an incident, follow its parent, check author and audience labels, and export its history.
- Compare a verified run with **Use for comparison**. A later switch can restore the previous comparison. This changes one pointer per source and writes a switch receipt. It never routes live work.
- Download **Example package** for the typed format. The manifest uses the same source and calendar rules as the preflight. Each page adds one history object per incident. Each note and file carries a unique ID, source author, timestamp and audience. Files include Base64 data and a SHA-256 digest. Use up to 20 pages of 100 records, 1 MB of compact JSON per page and 21 MB per input file.
- Reopen the same file after an interruption. Its manifest and page digests identify the same run. An altered page needs a new run. Missing links, unknown authors, checksum differences, audience mismatches, inconsistent balances, changed author mappings and reused or regressed revisions block verification. The first 100 issues are displayed. A corrected snapshot must include every previously verified source incident. Changes to source data need a higher source revision. The writer rehearsal below can exercise incremental changes on two isolated copies. It leaves these full snapshot rules in place.

### Switch the simulated writer and return it

1. In **Staging**, select a verified run and choose **Start writer rehearsal**. Both copies start from the saved pages and stable identities. Each page digest connects its incidents to the original files and notes. Only administrators can inspect the copies.
2. Change an incident title on Source. Use **Save event as JSON** for an example of the batch format or **Record change** to apply it. Reload the page before delivery. The receiving copy is still behind and the switch button remains disabled.
3. Deliver through the last outstanding event, compare the two SHA-256 digests and switch to Target. Create an incident with a mapped caller. Reassign a parent, merge two keys or mark an unreferenced row deleted. A merge retains the alias and a deletion reserves the old key and incident number.
4. Deliver the new events to Source, switch back and choose **Export rehearsal**. Compare the writer epochs, event sequence, before and after digests and delivery receipts. The current view shows the latest 50 events and 50 writer changes. The report includes the full event log. Both copies share one database and remain independent of the live queue and the comparison selector.

Each `galactique-deltas-1` file carries a run ID and up to 100 ordered events within 1 MB. A gap, changed token, old epoch, revision conflict or invalid relationship rejects the batch. Recover the missing event, then retry. Identical event retries are safe even across a writer change. Deliveries process at most 100 events per step. The simulation covers identity, title, caller and hierarchy data. It does not copy live state changes, deadlines, attachments or new comments between vendors. The verified base package preserves the original evidence.

The [recorded rehearsal](writer-rehearsal.json) ran on 2,000 synthetic incidents across 20 pages. It changed each title on Source, switched, changed each title on Target and returned to Source. The script retried all 4,000 events and deliveries. The database contained exactly 4,000 receipts, matching copies and zero operational events. Run the [same exercise](../../scripts/rehearse-writers.ts) with 1–2,000 incidents. Each run has fresh local IDs, so compare the two digests within the same report. This measures one sequential in-memory PGlite process. It cannot establish throughput, isolation or failover on separate hosts.

```sh
npm run --silent rehearse:writers -- 2000
```

### Rehearse a queue

The command below creates and destroys its own in-memory database. It loads the history as local version 1, checks caller, analyst and unrelated-reader paths, retrieves and hashes files, reconciles service minutes and asserts zero stream entries, jobs, deliveries and application runs. It never accepts a database URL. The operators are simulated roles. Directory reconciliation and customer acceptance are still required.

```sh
npm run --silent rehearse:incidents -- --example
npm run --silent rehearse:incidents -- /path/to/exported-history.json
```

A successful report says `cutoverApproved: false`. In Harbor, the working printer incident is a separate live example. Open it as James Wilson, place it on hold with a reason, resume and resolve. **Platform studio → Service hours** lets Alex publish one weekday shift and holiday exclusions in a selected time zone. A new incident pins its policy version. Existing tickets retain their own policy. Resolution stops the clock while waiting for closure. Reopening resumes the remaining commitment.

## 4. Review a journal and reverse it

As Zoe Brooks, review AP-101 in **General ledger**. Inspect the debit to equipment and the credit to accounts payable, enter a decision reason and post. Both totals become 820.00 USD. Closing a month requires a clean pending queue and confirmation of the month. It is permanent in this prototype. As Alex, select that closed month, enter a new reference and reason, and submit a reversal in the open month. As Zoe, check the opposite lines and post. Export the closed and current periods to compare the preserved balance, linked reversal and new closing balance.

Only the creator of a book prepares entries. Only its designated controller decides and closes. The chart is fixed, each book has one reporting currency and the practice runs exclude bank settlement, payroll calculation and multi-entity consolidation. The purchase and incident in the story are illustrative. A service update cannot create or post a journal.

## 5. Hire a colleague

- As Maya, approve CX-01 and publish the posting. Apply as Sam Taylor. As Maya, advance Sam to screening and schedule an interview for today.
- As Taylor Singh, issue an $89,000 offer starting today. Change it to $90,000 and replace the prior offer. As Sam, inspect both versions and accept the second. Superseded offers cannot be accepted.
- As Taylor, start the hire on or after the agreed date. Open the resulting private journey and inspect its three tasks. Check the position in **People & leave → Positions**. Repeating the hire does not create another worker or journey.

The applicant must have an internal account and no current position. The hiring manager and People Ops can inspect all applications for the roles they manage. Applicants see their own statements and offers. The cost estimate prorates whole annual USD by calendar days in the selected year, using planned starts for vacancies and agreed starts for accepted offers. External sourcing, rehire and actual payroll remain outside this workflow.

## 6. Cover a shift and correct a time entry

Jordan has a 09:00–17:00 UTC training entry from yesterday with a 30-minute unpaid break. As the current manager, approve 450 minutes with a reason. As Taylor, select yesterday's work month and create a batch. As Jordan, correct the break to 45 minutes. Have the current manager approve again. The next export for the original month should contain −15 minutes. Both JSON files remain available. A declined correction preserves the original approval.

After hiring Sam, have Taylor attest the skill **customer support** for Sam and publish a future shift for Jordan with that skill. Jordan can offer it to Sam. Sam can accept or pass. Acceptance rechecks skills, overlapping shifts and reserved leave. The assigned worker can submit actual time after the shift. A submitted block can cross midnight, runs up to 24 hours, and belongs to its UTC start month. The exports contain changes to approved minutes only.

## 7. Record expenses

Download the synthetic rail receipt on the practice page. As Jordan, choose **People & leave → Expenses**. Match RAIL-01, enter €20 as personal, add a business purpose such as “Travel to Harbor Supply” and attach the file. Of the $111.11 statement total, $88.89 is business travel and $22.22 is due from Jordan. The manager can return the claim for correction or approve. Alex prepares the card journal and Zoe independently posts it. The claim then shows **Posted**. The receipt is retained with its digest. Downloads use a generic binary extension.

Alex can enable personal claims for another worker or enter a statement charge. The worker supplies the purchase amount and converted statement amount. A personal claim needs a reference for an already completed reimbursement before posting. The application records evidence, with no bank access or payment execution. Identical receipt bytes and payment references cannot be assigned to a different claim in the same book. Different images of the same purchase still need human review.

## 8. Collect, recognize and renew

1. As Alex, choose **General ledger → Customer billing** and invoice Harbor Supply for $300 over three months starting in the open period. Give every document its own reference and evidence. As Zoe, review and post each proposal before preparing its dependent entry.
2. Record a $300 receipt, then allocate the cash to the posted invoice. The customer balance becomes zero. Recognize the first $100 against the service schedule. The remaining $200 stays deferred.
3. In **Subscriptions**, enter a separate agreement for ten seats at $10 per month over three months. A two-seat reduction in the first month credits $60 against this unpaid line. A 12-month renewal at the same rate charges $960 for eight seats. Each step goes to Zoe for approval. Adding seats instead creates a separately billed line ending in the same month as the original.
4. Return to **Customer billing** for collections and revenue recognition. An allocation can split a receipt across invoices belonging to one customer. To reverse a deposit, reverse its allocations first. A linked reversal affects the open period and preserves the earlier close.

These examples use manually entered agreement references, fixed prices, whole service months and a single currency per book. Reductions require enough unpaid and unearned balance. Usage billing, tax, refunds, entitlement delivery and automatic document matching remain open.

## 9. Ask the general agent

In **Agent**, expand **More local commands** in a new general conversation. Choose a draft, edit any dates and identifiers, then send. These commands run locally, even with a provider configured. A proposal runs inside a rolled-back transaction before confirmation. Approvals, effective changes and financial posting remain human decisions. Use the actual record numbers from the workspace.

| Prompt | Result |
| --- | --- |
| Review incident cutover | The latest verified rehearsal, current simulated writer and next missing delivery |
| Show hiring pipeline | Headcount and pending hires in the current scope |
| Show my applications | The caller’s own application statuses |
| Show my shifts | Assigned shifts and coverage requests |
| Review time approvals | Current manager decisions including corrections |
| Submit time 2027-03-30 09:00 to 17:00 UTC break 30 Training | A proposal for 450 minutes. Substitute a completed, unreported date since hire. |
| Show my expenses | Claims, returned items, card matches and pending decisions |
| Show receivables for WEST | Open amounts, unapplied cash, deferred and eligible revenue |
| Show subscriptions for WEST | Renewable lines and the earliest next term |
| Review incident staging | The latest verification status and a link to the saved runs for administrators |
| Explain service clock for INC1010001 | The visible record's remaining time and pinned schedule |
| Review my transfer approvals | Count of moves requiring the current manager's decision |
| Show my leave balance | Available, reserved and approved days for the current worker |
| Request leave from 2027-05-03 to 2027-05-04 | A dated proposal when the worker has a matching allowance. Substitute future dates in an eligible year. |
| Convert LEAD1010005 to ACC1010003 | A preview of account linkage, new contact and lead closure |
| Show sales forecast 2027-05 | The selected month's weighted forecast, exclusions and sample records |
| Show trial balance for WEST | Posted debits, credits and undecided journals for an assigned book |

## 10. Run company workflows

Choose **Receive missing clips** as Ada. Open Agent and ask “Company receive DOCK-1 CLIP CLIP-2 4”. Review and confirm, then record five finished kits and one scrap under RUN-1. Switch to Alex with **Trace affected kits** and quarantine CLIP-1. All five finished units should move to quarantine. The [Company workspace guide](COMPANY.md) covers the other practice cases, CSV mapping, inbox, payment reconciliation and access checks.

## Engineering checks

Run `npm test`, `npm run portable`, then `npm run test:browser` with Chrome installed. The browser tests use isolated profiles and synthetic data. Run `npm run enterprise` after editing [the workflow register](WORKFLOWS.md).

See the [staging](../../tests/staging.test.ts), [disposable replay](../../tests/queue-rehearsal.test.ts), [service hours](../../tests/service-calendar.test.ts), [transfer and leave](../../tests/staffing.test.ts), [conversion and targets](../../tests/revenue.test.ts), [ledger](../../tests/ledger.test.ts), [local agent](../../tests/business-agent.test.ts) and [cross-role walkthrough](../../tests/practice-browser.ts) checks. Additional checks cover [writer handback](../../tests/handoff.test.ts), [hiring](../../tests/hiring.test.ts), [time](../../tests/timekeeping.test.ts), [expenses](../../tests/expenses.test.ts), [billing and renewals](../../tests/receivables.test.ts) and [the browser workflow](../../tests/operations-browser.ts). The [Company browser checks](../../tests/company-browser.ts) cover uploads, controlled downloads, admissions, handoffs and manufacturing. The new schema is `managed-5`. Review the [upgrade notes](../DEPLOYMENT.md) before testing a managed installation. The [hosted beta](../BETA.md) also runs the new workflows. Sign in with separate authorized accounts there. The practice records and role switcher stay in the portable file.

The December 14 release passed 387 Node tests. [Assignment routing](../../tests/enterprise-routing.test.ts) covers receipt access and stale time proposals after a manager change. [Upgrade tests](../../tests/enterprise-upgrade.test.ts) check append-only permissions for the runtime role. The [portable database](../../server/browser.ts) waits for browser storage synchronization after commit. An [immediate reload check](../../tests/enterprise-browser.ts) reads a saved position after page replacement with no intervening query. Browser data can still be lost if storage is cleared or evicted. Keep independent backups of anything you need to retain.

These are bounded prototypes. The sales workspace caps the active account and open lead list at 5,000 combined and contacts at 5,000. Forecasts cover up to 10,000 non-canceled opportunities. A transfer covers up to 100 assignments. A book contains up to 5,000 journals. No performance or production acceptance is implied by those limits.
