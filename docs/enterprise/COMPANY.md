# Run the Company workspace

[Open the local app](../../Galactique.html#company) · [Practice walkthrough](PRACTICE.md) · [Workflow register](WORKFLOWS.md) · [API](../API.md)

Open [Company workspace in the public demo](https://beta.galactique.org/#company) as admin without signing in. Changes reset on reload. For persistent work, sign in at your [company address](../HOSTING.md). The walkthrough below uses the separate portable practice company for fictional records and role switching. Use synthetic data in both environments. The [coverage ledger](../COVERAGE.md#business-scope) lists the tracked outcomes. The register includes the remaining work for each outcome. The examples provide no basis for retiring a system, issuing payroll, transmitting payments or storing regulated data.

## Follow one order across roles

1. Open **Practice company → Open practice company** in the portable file. Choose **Receive missing clips** to switch to Ada Young. DOCK-1 has six cartons and eight clips for five kits. One kit uses one carton and two clips.
2. In the general Agent, enter **Company receive DOCK-1 CLIP CLIP-2 4**. The preview uses the real inventory of this order inside a rolled-back transaction. Confirm once. The order now has twelve clips. The equivalent form is **Receive material**. Use one path per receipt.
3. Record **RUN-1** with five good units and one scrap. All six cartons and twelve clips are consumed. Return to Practice company and choose **Trace affected kits** as Alex Morgan.
4. Quarantine CLIP-1 with a reason. Five kits enter quarantine and available output falls to zero. The output row retains the source lots and counts. This exercise uses a single-level bill of materials and order-local lots.

Two other prepared cases use the same role switcher. For **COHORT-1**, have Sam Taylor and June Patel each submit a material reference. Mark both eligible as Alex. Defer the first offer and accept the next. One place is occupied. For **CALL-1**, Sam authorizes Ada, Ada acknowledges and proposes Maya Chen, then Sam authorizes Maya. Ada loses the case immediately. Sam can revoke the assignment and still review both receipt references. Use only fictional administrative follow-ups.

## Move a first batch

As Alex, open **Company workspace → Manufacturing orders → Import CSV**. Use the [two-order sample](orders-example.csv) and source code **WAREHOUSE**. Map **Legacy order** to **Record code**. The other three required columns match automatically. The region column appears as excluded. Review the first values and select **Preview import**. Expect two new orders in a fresh workspace. Confirm, then preview the same file again. Both rows should match.

The administrator can download a header for each workflow they can start. Supply a UTF-8 CSV under 375 KB with up to 100 records, unique headers and one source column per field. The record code accepts one to 48 letters, digits, underscores or hyphens beginning with a letter or digit. Codes are uppercased. Dates use YYYY-MM-DD. Months use YYYY-MM. Account names must already resolve in the directory. Create prerequisite records such as workers, purchase orders, customers and books before mapping their references.

- Each preview runs the creation handler and rolls back all rows and unique reservations. A single blocked row prevents confirmation.
- Confirmation recalculates the proof of the original commands and resulting records. A changed mapping, role, record or dependency can require another preview. The source code, workflow and record code identify an import. Repeat the original input under the same administrator for a safe retry. A match leaves later decisions untouched.
- This path creates initial records only. It cannot import past approvals, manufacture historical evidence or execute a live cutover. Mail and channels have separate archive support. Use the [incident rehearsal](MIGRATION.md) for source history, event ordering and writer handback.

## Find the next decision

**Show my company work** in the general Agent reports an action count and links to the workspace. **Reviews and follow-ups** evaluates live role checks for each page of 40 recent candidate records. Select an item to open the relevant form. Screens are still subject to revision checks. **Show company workflows** lists available workflow names. **Review company pay** and **Review company projects** return counts within the caller's scope. The Agent stores no case bodies in these answers. Commands and proposal data are part of the user's conversation, so keep confidential information out of prompts.

Two additional local commands can propose changes. **Company apply COHORT-1** starts the caller's own application. **Company receive DOCK-1 CLIP CLIP-2 4** proposes a material receipt. Neither runs without confirmation. A change to the record or permissions requires a fresh review. Financial decisions and personnel reviews stay in the authorized workspaces.

## Exercise the other workflows

The key in the second column is accepted by the API and the general Agent after “Review company”. Follow each linked test for concrete inputs.

| Workflow | Key | Procedure and expected boundary |
| --- | --- | --- |
| [Contractor conversion](../../tests/company-people.test.ts) | conversion | People Ops selects a vacant seat and existing internal identity. A manager approves. An administrator records an access receipt after checking directory duties. People Ops starts employment and creates a journey. Cancel before recording the access receipt to release a reservation. Vendor systems are separate. |
| Benefit elections | benefits | Set individual and family amounts. Submit a qualifying event dated within 30 days, with a dependent reference for family coverage. People Ops records the carrier response or reverses the last confirmation. These are simulated inputs. |
| Merit and bonuses | awards | Enter a dated USD budget and threshold. Merit uses active days. Route exceptions to an independent reviewer before publishing individual amounts. The one-time bonus enters pay for the cycle end month. |
| Calibration and succession | talent | A current manager assesses a worker. People Ops can calibrate and maintain a private slate. The worker sees only the released rating and its note. |
| [Pay reconciliation](../../tests/company-people.test.ts) | pay | A USD book owner links a worker, effective rate and approved time. Compare full wages, bonus, deductions and net against supplied totals. Resolve holds, post through the controller and record a unique settlement proof. Later changes use the remaining difference. Reverse a posted journal before recording reversal proof. Statutory calculations and filing are absent. |
| [Partial receiving](../../tests/company-finance.test.ts) | receiving | Start with a purchase in Ordered and a matching stockroom. Inspect delivery, record rejected units, return unbilled quantities and match exact-price invoices to available units. Post each through the ledger. The order remains reserved for this path through close. |
| [Sales order subscriptions](../../tests/company-finance.test.ts) | contracts | Link an order derived from an accepted quote. The order total covers all seats over the full term. Enter a signed agreement reference, first month, term and due date. A monthly seat price must divide evenly into cents. Post, apply cash, expand or reduce seats in the ledger. The order view tracks balances and eligible recognition across period closes. |
| Payment reconciliation | payments | Add an approved invoice or a matched partial receipt invoice, submit, then switch to the independent controller for simulated release. A timeout requires an inquiry using the same ID. Only a confirmed rejection permits another release. Prepare the clearing entry after settlement. The legacy invoice label Paid means review completed. |
| Group consolidation | group | Close two entity books for the same month with the same owner and controller. Supply a translation factor in millionths, with 1000000 for USD. Eliminate matched opposing balances, submit and lock. Reopening creates a new group revision and preserves prior snapshots. Source books remain closed. |
| Fixed assets | equipment | Link a hardware record with cost. Capitalize, transfer cost centers, depreciate from the service month down to residual, then dispose. The ledger decides proposals. A linked reversal permits corrected retirement. |
| Project billing | projects | Set dated rates, planned hours and a fee cap. Copy an approved time card ID from People & leave. Assign it once. Reconcile the fee against posted invoices. A correction may produce a credit against unpaid deferred amounts. |
| [Campaign influence](../../tests/company-programs.test.ts) | campaigns | Enroll open sales leads and log responses. Every Nth enrollee is held out. Conversion stops new touches. A live opportunity value splits across distinct campaigns with deterministic cent allocation. This is an attribution model with no outbound delivery. |
| Restricted awards | grants | Allocate posted expense IDs within eligibility dates, matching purpose and remaining business shares. Independent review controls budget increases. Use customer billing to apply sponsor cash before closeout. |
| [Mailbox, calendar and files](../../tests/company-collaboration.test.ts) | mail | Create a shared workspace with a long visibility period such as 3650 days. As an administrator import the [example archive](mail-example.json). Inspect the revision, moved meeting, cancellation and attachment. Delegate access and rename the workspace. |
| Team channels | channels | Post messages or documents. Grant an internal test account the Guest role and mark selected items Guests. Change a message with an attachment. Verify the old bytes, removed content and team-only rows are unavailable to the guest. |

## Turn a conversation into a task

For daily work, choose **Open in Team space** on a selected mailbox or channel. The [Team space walkthrough](TEAM.md) covers chat, shared mail, meetings, pages and spreadsheets. The forms below also let owners manage imports and access. A suggested code can be replaced before creation.

1. As the public demo admin, open [Team channels](https://beta.galactique.org/#company?kind=channels). Create a channel with code `DELIVERY`, post a message with code `LATE` and choose **Team** visibility. Use fictional details.
2. Choose **Create follow-up task**, select the message and enter “Confirm delivery date”. Anyone with access to the task may see this title. The original conversation and files stay in the channel.
3. Choose **Open task** on the message to assign the work. The same action works for documents, mail and meeting series in a [shared folder](https://beta.galactique.org/#company?kind=mail).

An owner or delegate with task permissions can create one task per visible item. The latest visible revision shows the link to non-guest members with task permissions. Removing the source or expiring its visibility hides the link. The task remains in the work queue under its own permissions.

## Evidence and recovery

Run `npm run rehearse:company` to repeat the [local restore drill](company-rehearsal.json). The script imports 1,000 orders across ten batches with a restricted runtime role, changes one order and imports the sample mailbox. It takes a compressed in-memory database snapshot, opens a fresh instance, checks content and permissions, then retries every import. All 1,001 cases and 1,005 action receipts matched. The digest includes generated IDs and times so compare the three stages within a run. This exercise leaves network failover and concurrent PostgreSQL recovery untested.

Commands use a UUID and expected revision. A successful write records actor, action, time, input fingerprint and resulting state fingerprint in the same transaction. The runtime cannot rewrite these receipts. File downloads recheck the caller's current visible rows and verify SHA-256 in the browser. Files use a generic binary name. Search covers the visible rows of the selected case. Lists return the first 100 results and support a code filter.

Archive imports accept JSON arrays of up to 250 items under the upload limit. Use Mail, Meeting or Document for a mailbox and Message or Document for a channel. A matching item code and identical source archive entry skip a duplicate. A changed source under the same code blocks the whole import. A visibility window hides entries from normal review. A workspace owner can inspect historical revisions and use a hold to view expired or removed entries. Physical erasure, external guest identity, provider synchronization and enforceable legal holds remain open.

Each case has a 2 MB JSON ceiling. The current implementation uses a single revision per case. Test contention, recovery, access revocation and reconciliation at the intended volume before any production decision. See the [managed upgrade tests](../../tests/enterprise-upgrade.test.ts), [import tests](../../tests/company-import.test.ts) and [browser walkthrough](../../tests/company-browser.ts).
