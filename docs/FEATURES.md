# Galactique feature guide

[Search the guide](product/index.html) · [Workflow guide](WORKFLOWS.md) · [Team space](enterprise/TEAM.md) · [Practice company](enterprise/PRACTICE.md) · [Company workspace](enterprise/COMPANY.md)

Galactique is an open-source platform for service requests, approvals and team workflows. Ask Agent what needs attention or turn a discussion into a task, a decision and a report.

**December 17, 2026** · Use fictional data in the beta and portable demo. Each outcome has partial coverage. Customer acceptance requires a separate review.

## Where to try it

- **0.5** · Features in the 0.5 release. The screens you see depend on your role, deployment and configuration.
- **Managed 0.5** · Use a signed-in workspace with the appropriate permissions. Anyone can request an instance. The hosting owner verifies the request before setup. Company administrators manage internal accounts.
- **New in beta** · These workflows are on the hosted beta and in the portable build. In the public demo, choose Impersonate user to switch roles in the same tab. Reloading resets the demo. The portable demo includes one-click role switching.

Menu links open the [public demo](BETA.md) on beta.galactique.org. Managed links open the request form or setup guides. See the [beta role walkthrough](BETA-DEMO.md) for examples. For a separate local practice database with a role switcher, open [the portable demo](../Galactique.html) in Chrome or Edge and choose **Practice company**. Linked task names open that local file, with a separate practice database for new workflows.

**Ask Agent** · Use the prompts below in a general conversation. Substitute dates, book codes and record numbers from your workspace. Agent can preview supported changes. People make approval and posting decisions. [More example prompts](enterprise/PRACTICE.md#9-ask-the-general-agent) · [Integrations and API](API.md#integration-protocol)

## See the work across teams

### [A late truck, a clear decision](enterprise/TEAM.md#from-a-delivery-delay-to-a-monthly-report)

**New in beta** · A coordinator reports a delay in Dock rollout. The service desk gets a task called “Confirm delivery date” while the private thread stays with the team. Once the task is complete, a lead publishes a decision and checks the monthly report.

### [One outage, two customer updates](WORKFLOWS.md#respond-to-an-interruption)

**0.5** · Two customers report a sign-in failure. The service owner checks recorded downtime and assigns a responder. Support links both cases to one investigation and checks the recipients before posting. Each customer sees the update on their own case. The internal diagnosis stays with the team.

### [A new owner for the same deal](enterprise/PRACTICE.md#1-change-teams-without-losing-the-sale)

**New in beta** · Jordan changes teams. Both managers approve the transfer, then an administrator rechecks the open work. June takes over a $48,500 opportunity. At 60% probability, the team still has $29,100 in weighted pipeline. Compare the forecast with the saved snapshot to see where the deal moved.

### [Which kits used that lot?](enterprise/COMPANY.md#follow-one-order-across-roles)

**New in beta** · Five kits need ten clips. The team has eight. Ada receives four more, then records five good kits and one scrapped unit. When a component lot comes under review, Alex traces it to all five finished kits and puts them in quarantine. Available output drops to zero.

### When a customer pays up front

**New in beta** · [Bill Harbor Supply for three months](enterprise/PRACTICE.md#8-collect-recognize-and-renew) and apply its $300 payment. The customer owes nothing. After the first month, $100 has been earned and $200 remains deferred. A second person reviews the entries.

## Find a use case

The Workflow library includes 37 guided processes with staged forms. Of the 16 built-in applications, 10 include a playbook.

- [Team space](#area-team) · Teammates, project leads and mailbox delegates
- [Help desk & employee services](#area-support) · Employees, service agents and approvers
- [IT operations & assets](#area-operations) · Service owners, IT operations and asset managers
- [Customer support & field service](#area-customer) · Customer contacts, support teams, dispatchers and technicians
- [Sales, marketing & forecasting](#area-sales) · Sellers, sales operations and marketing teams
- [Hiring & employee changes](#area-people) · Recruiters, managers and People Ops
- [Time, benefits & pay](#area-workforce) · Workers, managers, benefits administrators and payroll reviewers
- [Purchasing, expenses & inventory](#area-supply) · Procurement, suppliers, stockroom teams and accounts payable
- [Billing, accounting & subscriptions](#area-finance) · Controllers, revenue accountants, project leads and collections teams
- [Portfolio planning & delivery](#area-delivery) · Portfolio managers, product teams and release coordinators
- [Risk, security & legal](#area-governance) · Assurance teams, security responders, service owners and counsel
- [Manufacturing & specialized programs](#area-programs) · Plant teams, grant administrators, admissions staff and coordinators
- [Agent, apps & access](#area-platform) · All users, workflow designers, analysts and administrators
- [Archives & migration](#area-migration) · Team leads, workspace owners and migration administrators
- [Built-in applications](#area-apps) · All applications

<a id="area-team"></a>

## Team space

Follow a delivery problem from a private discussion to a service task, a shared decision and a monthly review. Start in Dock rollout or open Seattle operations inbox.

**Scope** · Use one demo tab for the whole exercise. A managed workspace supports multiple signed-in editors and scheduled reports. Task permissions apply separately. Guests see only the latest content shared with them. Team inbox replies stay internal. The separate Mail demo simulates sending. A dedicated installation can connect a personal mailbox. Calendar files send no invitations.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Follow a thread and manage access](../Galactique.html?practice=company#team?kind=channels)** | Send a message with Enter. Open a thread to reply, react, search or mute. Owners can use People to grant or revoke access. Check that a guest cannot read internal replies. | [Team space → Discussion](https://beta.galactique.org/#team?kind=channels) | New in beta |
| **[Turn a delay into a decision](../Galactique.html?practice=company#team?kind=channels)** | Create a task with a title safe for the desk. The thread and files stay in the channel. Complete the task on the board, draft a decision and review it before publishing. Optional AI drafting uses a turn. | [Team space → Discussion → Create task](https://beta.galactique.org/#team?kind=channels) | New in beta |
| **[Import a backlog with dependencies](../Galactique.html?practice=company#team?kind=channels&view=board)** | As owner, preview up to 25 open issues from CSV. Check linked pages and prerequisites, import, download the issue map and review again to see matches or conflicts. | [Team space → Board → Import backlog](https://beta.galactique.org/#team?kind=channels&view=board) | New in beta |
| **[Run a sprint](../Galactique.html?practice=company#team?kind=channels&view=board)** | Start a sprint, add tasks and check progress against the committed scope. Close the sprint to review completed work. The next sprint picks up eligible unfinished tasks. | [Team space → Board → Start sprint](https://beta.galactique.org/#team?kind=channels&view=board) | New in beta |
| **[Edit a page and recover a revision](../Galactique.html?practice=company#team?kind=channels&view=pages)** | Format headings, lists and highlighted text or load Word paragraphs into a draft. Review suggestions, compare conflicting edits and restore an older version as a new revision. Export a Word copy. | [Team space → Pages](https://beta.galactique.org/#team?kind=channels&view=pages) | New in beta |
| **[Calculate a range in a shared spreadsheet](../Galactique.html?practice=company#team?kind=channels&view=grid)** | Paste a table into Sheets. Fill a formula down, undo a change and save. Use JSON for exact cell inputs or CSV for values. | [Team space → Sheets](https://beta.galactique.org/#team?kind=channels&view=grid) | New in beta |
| **[Check a budget spreadsheet](../Galactique.html?practice=company#team?kind=channels&view=sheet)** | Paste up to 40 lines of quantities and rates. Amounts calculate automatically on new lines. Try a single-sheet Excel workbook or JSON to keep supported formulas. CSV carries values. Review the draft before saving. | [Team space → Budget](https://beta.galactique.org/#team?kind=channels&view=sheet) | New in beta |
| **[Use a personal mailbox](../Galactique.html?practice=company#mail)** | Search, read, reply, attach files and move messages. The demo simulates delivery. A configured company installation can connect to its own IMAP and SMTP server, Gmail or Microsoft 365. | [Mail → Inbox](https://beta.galactique.org/#mail) | New in beta |
| **[Acknowledge and file shared mail](../Galactique.html?practice=company#team?kind=mail)** | Search a folder, open mail in the reading pane and reply to the team. Compose an internal message or load a plain text .eml draft. Confirm receipt, check acknowledgments, move mail to Archive and download a text copy. | [Team space → Mail & calendar → Inbox](https://beta.galactique.org/#team?kind=mail) | New in beta |
| **[Change one weekly meeting](../Galactique.html?practice=company#team?kind=mail&view=calendar)** | Pick an hour in Week or a day in Month. Schedule an all-day or timed UTC series, change a date and check Agenda and the calendar file. | [Team space → Mail & calendar → Calendar](https://beta.galactique.org/#team?kind=mail&view=calendar) | New in beta |
| **[Review a month and present current work](../Galactique.html?practice=company#team?kind=channels&view=reports)** | As owner, sign off completed tasks for a UTC month. Compare the saved task list with current work and verify its JSON checksum. Export a separate PowerPoint of the current board and saved budget. | [Team space → Reports](https://beta.galactique.org/#team?kind=channels&view=reports) | New in beta |
| **[Download a workspace ZIP](../Galactique.html?practice=company#team?kind=channels)** | Review visible revisions, files, dates and saved budget together. The ZIP checks file contents and limits combined attachments to 25 MB. Keep a separate backup for restore. | [Team space → Export](https://beta.galactique.org/#team?kind=channels) | New in beta |

[Back to use cases](#find-a-use-case)

<a id="area-support"></a>

## Help desk & employee services

Give employees one place to ask for help, order equipment and follow a request through delivery.

**Scope** · A delegation applies to the specified service and person. It does not open the recipient’s other requests. An equipment order creates work for a fulfillment team. A supplier still has to deliver the device.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Report an incident](../Galactique.html#requests)** | Describe the problem, follow replies and confirm the fix. Send it back if the issue persists. | [My requests](https://beta.galactique.org/#requests) | 0.5 |
| **[Order a laptop](../Galactique.html#catalog)** | Choose a catalog item for yourself or someone you represent. Withdraw a pending request or follow it through approval and fulfillment. **Ask Agent** · `Request a laptop refresh` | [Service catalog](https://beta.galactique.org/#catalog) | 0.5 |
| **[Hand a conversation to a person](../Galactique.html#agent)** | Choose what to share from an Agent conversation. A support team can route the chat by capacity, claim it and keep the case open after chat ends. | [Agent → Talk to a person](https://beta.galactique.org/#agent) | 0.5 |
| **[Delegate a task batch](../Galactique.html#guides)** | Request independent approval for up to ten task transfers. Run the approved transfer within an hour. If a task changed, review the batch again. | [Workflow library → Delegate tasks with approval](https://beta.galactique.org/#guides) | 0.5 |
| **[Keep answers current](../Galactique.html#knowledge)** | Review an article before publication, replace outdated instructions, collect reader feedback and retire content. | [Knowledge](https://beta.galactique.org/#knowledge) | 0.5 |
| **[Book a workspace](../Galactique.html#table/reservation)** | Reserve a space for yourself or a colleague, check for overlapping bookings and record check-in. | [Model library → Reservations](https://beta.galactique.org/#table/reservation) | 0.5 |
| **[Collect service feedback](../Galactique.html#feedback)** | Invite a rating after eligible work closes. Review response volume and service scores alongside the work. | [Service feedback](https://beta.galactique.org/#feedback) | 0.5 |
| **[Track business-hour deadlines](../Galactique.html?practice=company#studio/hours)** | Set a weekday schedule, time zone and holidays for new incidents. Explain how a hold or a reopened issue changes the remaining time. **Ask Agent** · `Explain service clock for INC1010001` | [Platform studio → Service hours](https://beta.galactique.org/#studio/hours) | New in beta |

### Guided workflows in Help desk & employee services

| 0.5 workflow | What you can do |
| --- | --- |
| [Service intake designs](https://beta.galactique.org/#guides/intake_design) | Define a service, its audience and fulfillment steps, then verify a trial request before launch. |
| [Translation requests](https://beta.galactique.org/#guides/translation) | Translate a source revision, check placeholder preservation and record language review. |

[Back to use cases](#find-a-use-case)

<a id="area-operations"></a>

## IT operations & assets

Connect a service interruption to the people on call, the customers affected and the equipment behind it.

**Scope** · Availability uses recorded outages. Monitoring and inventory checks use supplied readings or snapshots. Live device discovery and automated software reclamation require separate integrations.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Investigate an outage](../Galactique.html#response)** | Compare recorded downtime with the service target. Count overlapping outages once and assign an incident to the on-call responder or escalation contact. **Ask Agent** · `Check service health` | [Service response](https://beta.galactique.org/#response) | 0.5 |
| **[Update affected customers](../Galactique.html#response)** | Link cases from different accounts to one investigation. Review the recipients, then post a customer update on each case while keeping internal notes private. | [Service response → Customer impact](https://beta.galactique.org/#response) | 0.5 |
| **[Group repeated alerts](../Galactique.html#table/monitor)** | Enter monitor readings and group events by source and message key. A repeated critical alert can share one incident until a person resolves it. | [Model library → Service monitors](https://beta.galactique.org/#table/monitor) | 0.5 |
| **[Investigate recurring problems](../Galactique.html#table/problem)** | Record the cause and workaround. Link the proposed fix to a change with an implementation window, backout plan and review. | [Model library → Problems](https://beta.galactique.org/#table/problem) | 0.5 |
| **[Reconcile devices](../Galactique.html#studio/imports)** | Match serial numbers, review which source owns each field and inspect missing devices before accepting a snapshot. Trace dependencies in the service map. | [Platform studio → Data & API → Compare inventory snapshot](https://beta.galactique.org/#studio/imports) | 0.5 |
| **[Confirm equipment custody](../Galactique.html#equipment)** | Ask the holder to confirm possession. A missing-device report gives the asset team a discrepancy to investigate. | [My equipment](https://beta.galactique.org/#equipment) | 0.5 |
| **[Review software and hardware costs](../Galactique.html#reviews)** | Compare purchased and assigned licenses, identify shortfalls, and check hardware approaching warranty expiry. | [Operational reports](https://beta.galactique.org/#reviews) | 0.5 |

### Guided workflows in IT operations & assets

| 0.5 workflow | What you can do |
| --- | --- |
| [Device experience checks](https://beta.galactique.org/#guides/experience) | Compare sign-in time and user feedback with a target and follow degraded experiences through retesting. |
| [Rack allocations](https://beta.galactique.org/#guides/rack) | Plan a rack position for a network device and check unit and power limits before installation. |
| [Cloud migrations](https://beta.galactique.org/#guides/cloud_move) | Compare hosting spend with a target environment and verify the migration or capture rollback. |
| [Subscription pools](https://beta.galactique.org/#guides/allocation_pool) | Compare purchased subscriptions with team allocations and track reclamation before retirement. |

[Back to use cases](#find-a-use-case)

<a id="area-customer"></a>

## Customer support & field service

Keep the customer informed while the support desk and field team work through the issue.

**Scope** · Account-wide case visibility and purchasing authority are separate permissions. Keep the tab open while offline. It holds one unsent action per visit in memory. Reconnect to check and send. Refreshing or signing out clears drafts.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Handle customer cases](../Galactique.html#table/case)** | Let a contact report an issue, attach evidence and accept or challenge a proposed solution. Authorized account contacts can also follow colleagues’ cases. **Ask Agent** · `Show open cases` | [Model library → Customer cases](https://beta.galactique.org/#table/case) | 0.5 |
| **[Verify service coverage](../Galactique.html#table/entitlement)** | When opening a case, check the linked entitlement against the customer account, status and expiry date. | [Model library → Entitlements](https://beta.galactique.org/#table/entitlement) | 0.5 |
| **[Schedule a site visit](../Galactique.html#table/visit)** | Create a work order, select a technician and check for overlapping visits before dispatch. | [Model library → Field visits](https://beta.galactique.org/#table/visit) | 0.5 |
| **[Export a scheduled visit](../Galactique.html#agent)** | Ask Agent to add an accessible visit number to your calendar. Check the dates and download the event file for manual import. | [Agent](https://beta.galactique.org/#agent) | 0.5 |
| **[Finish a visit from the field](../Galactique.html#table/visit)** | Review a travel action, record arrival, hours and parts, and add a completion note. Recheck offline drafts if another person updated the visit. | [My field visits](https://beta.galactique.org/#table/visit) | 0.5 |

### Guided workflows in Customer support & field service

| 0.5 workflow | What you can do |
| --- | --- |
| [Product support investigations](https://beta.galactique.org/#guides/product_issue) | Reproduce a reported product issue, share a workaround and verify the resolution on a target version. |

[Back to use cases](#find-a-use-case)

<a id="area-sales"></a>

## Sales, marketing & forecasting

Follow a prospect from the first response to a buyer-approved quote. See which deals changed the forecast.

**Scope** · Quotes cover a single product. Forecasts use one reporting currency and one owner per deal. Campaign attribution divides pipeline value among recorded touches. No marketing messages are delivered.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Review a partner opportunity](../Galactique.html#guides/partner)** | Check for a channel conflict and accept a registration before opening the linked opportunity. | [Workflow library → Partner registrations](https://beta.galactique.org/#guides/partner) | 0.5 |
| **[Track contact permission](../Galactique.html#guides/outreach)** | Plan a two-step outreach sequence, log responses and block the next contact when a stop request is recorded. | [Workflow library → Engagement sequences](https://beta.galactique.org/#guides/outreach) | 0.5 |
| **[Turn a quote into an order](../Galactique.html#table/quote)** | Submit price, quantity and discount for review. The authorized buyer can accept a valid quote and track the resulting order with its agreed terms. | [Model library → Quotes](https://beta.galactique.org/#table/quote) | 0.5 |
| **[Convert a qualified lead](../Galactique.html?practice=company#revenue)** | Create or reuse an account, connect a contact and optionally open a deal in one step. Review email matches before linking one contact to multiple accounts. | [Sales pipeline → Leads](https://beta.galactique.org/#revenue) | New in beta |
| **[Compare monthly forecasts](../Galactique.html?practice=company#revenue/forecast)** | Save a snapshot of open deals, compare changes in stage, value, owner and expected close, and review weighted pipeline beside won amounts and seller targets. **Ask Agent** · `Show sales forecast 2027-02` | [Sales pipeline → Forecast](https://beta.galactique.org/#revenue/forecast) | New in beta |
| **[Attribute campaign influence](../Galactique.html?practice=company#company?kind=campaigns)** | Hold out every Nth enrollee, branch on interest or opt-out, and stop touches at conversion. Split each opportunity across distinct campaigns without counting the deal twice. | [Company workspace → Campaign influence](https://beta.galactique.org/#company?kind=campaigns) | New in beta |

### Guided workflows in Sales, marketing & forecasting

| 0.5 workflow | What you can do |
| --- | --- |
| [Product offerings](https://beta.galactique.org/#guides/product_offer) | Price a product by SKU, review its margin and use active terms to prepare a quote. |
| [Sales agreements](https://beta.galactique.org/#guides/agreement) | Authorize account-specific product pricing and quantity terms for a defined sales period. |
| [Partner registrations](https://beta.galactique.org/#guides/partner) | Register a partner deal, review channel conflict and open a linked opportunity after acceptance. |
| [Engagement sequences](https://beta.galactique.org/#guides/outreach) | Schedule two account contacts, log responses and respect stop requests before any further outreach. |
| [Connectivity proposals](https://beta.galactique.org/#guides/connectivity) | Qualify a site, calculate recurring bandwidth charges and hand a feasible proposal to provisioning. |

[Back to use cases](#find-a-use-case)

<a id="area-people"></a>

## Hiring & employee changes

Start with an approved position and keep a history of the employee’s assignment as teams change.

**Scope** · Hiring uses internal accounts and fictional applicants. External sourcing, identity provisioning, equipment reservation and vendor access removal still need coordination outside the hiring flow.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Handle a private HR question](../Galactique.html#table/hr_case)** | Record who requested help and whom the request concerns. People Ops can reply to the requester without sharing the case with the subject automatically. | [Model library → HR cases](https://beta.galactique.org/#table/hr_case) | 0.5 |
| **[Coordinate onboarding and departures](../Galactique.html#app/first-day)** | Run document, equipment and workplace tasks in parallel before orientation. Track departure tasks in a separate journey and manage directory access independently. | [Employee onboarding](https://beta.galactique.org/#app/first-day) | 0.5 |
| **[Approve headcount and hire](../Galactique.html?practice=company#staffing/hiring)** | Have a manager review a position, collect internal applications and schedule interviews. Replace an offer when terms change. Only the latest offer can be accepted. **Ask Agent** · `Show hiring pipeline` | [People & leave → Hiring](https://beta.galactique.org/#staffing/hiring) | New in beta |
| **[Start a hire once](../Galactique.html?practice=company#staffing/hiring)** | Start an accepted candidate on the agreed date. Create a single worker assignment and a private onboarding journey with three tasks together. | [People & leave → Hiring](https://beta.galactique.org/#staffing/hiring) | New in beta |
| **[Estimate staffing costs](../Galactique.html?practice=company#staffing/hiring)** | Compare approved salary ceilings and committed pay. Estimate calendar-year costs for filled seats and vacancies using planned starts. | [People & leave → Hiring](https://beta.galactique.org/#staffing/hiring) | New in beta |
| **[Transfer an employee](../Galactique.html?practice=company#staffing/moves)** | Reserve a destination position and collect decisions from both managers. Recheck open tasks and deals before handing them to a successor. Keep dated assignments and reroute leave review. | [People & leave → Transfers](https://beta.galactique.org/#staffing/moves) | New in beta |
| **[Convert a contractor](../Galactique.html?practice=company#company?kind=conversion)** | Reserve a position for the existing identity. Require manager approval and a recorded receipt for vendor access removal before starting employment. | [Company workspace → Contractor conversion](https://beta.galactique.org/#company?kind=conversion) | New in beta |
| **[Track learning](../Galactique.html#learn)** | Publish lessons and announcements to a selected audience. See acknowledgments for the current revision and follow up on skill gaps. | [Learning and updates](https://beta.galactique.org/#learn) | 0.5 |
| **[Review performance](../Galactique.html?practice=company#company?kind=talent)** | Collect the manager’s assessment, calibrate the rating and release it to the worker. Keep potential successors visible only to authorized People Ops reviewers. | [Company workspace → Calibration and succession](https://beta.galactique.org/#company?kind=talent) | New in beta |

### Guided workflows in Hiring & employee changes

| 0.5 workflow | What you can do |
| --- | --- |
| [Team development reviews](https://beta.galactique.org/#guides/growth) | Identify a team skill gap, assign a learning action and compare progress with the agreed target. |

[Back to use cases](#find-a-use-case)

<a id="area-workforce"></a>

## Time, benefits & pay

Give employees a way to report changes and give reviewers a way to trace how those changes affect pay.

**Scope** · The hourly USD pay example uses fictional inputs and supplied comparison results. It excludes statutory tax calculations, filings, bank delivery and carrier exchange. Leave uses fixed allowances and whole weekdays.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Request leave](../Galactique.html?practice=company#staffing)** | Check an annual allowance, exclude configured holidays and reserve days during manager review. Withdraw future leave when plans change. | [People & leave](https://beta.galactique.org/#staffing) | New in beta |
| **[Cover a shift](../Galactique.html?practice=company#staffing/time)** | Schedule a qualified worker. On a proposed swap, recheck skills, overlapping shifts and reserved leave before accepting a replacement. | [People & leave → Shifts & time](https://beta.galactique.org/#staffing/time) | New in beta |
| **[Correct approved time](../Galactique.html?practice=company#staffing/time)** | Submit completed intervals and breaks in UTC. A manager reviews corrections separately. A later monthly export includes the change and preserves earlier batches. **Ask Agent** · `Review time approvals` | [People & leave → Shifts & time](https://beta.galactique.org/#staffing/time) | New in beta |
| **[Change benefit elections](../Galactique.html?practice=company#company?kind=benefits)** | Record an eligibility event and dependent reference, then review a simulated carrier response. Reverse an incorrect deduction input while keeping its history. | [Company workspace → Benefit elections](https://beta.galactique.org/#company?kind=benefits) | New in beta |
| **[Allocate merit and bonuses](../Galactique.html?practice=company#company?kind=awards)** | Prorate merit by days of service, enforce a USD budget, send exceptions to an independent reviewer and publish individual statements. | [Company workspace → Merit and bonuses](https://beta.galactique.org/#company?kind=awards) | New in beta |
| **[Compare payroll results](../Galactique.html?practice=company#company?kind=pay)** | Check wages, bonus, deductions and net pay separately against a supplied result. Hold a mismatch before it reaches the ledger. Record settlement evidence after controller review. | [Company workspace → Pay reconciliation](https://beta.galactique.org/#company?kind=pay) | New in beta |
| **[Correct a prior payment](../Galactique.html?practice=company#company?kind=pay)** | Identify affected months after a rate change, calculate the remaining difference and reconcile a linked reversal against the year’s total. | [Company workspace → Pay reconciliation](https://beta.galactique.org/#company?kind=pay) | New in beta |

[Back to use cases](#find-a-use-case)

<a id="area-supply"></a>

## Purchasing, expenses & inventory

Take a request from supplier selection through purchasing, then check what arrived against what was billed.

**Scope** · The purchasing example covers one product and one stock balance. It excludes competitive bidding, warehouse pick and pack, price tolerances and returns after payment. Payment reviews never send funds. Card and bank feeds are separate.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Maintain supplier records](../Galactique.html#table/supplier)** | Record a supplier profile. Review proposed contact changes against the version the supplier saw before accepting an update. | [Model library → Suppliers](https://beta.galactique.org/#table/supplier) | 0.5 |
| **[Source a purchase](../Galactique.html#table/sourcing)** | Record the budget and proposed supplier. Move a sourcing request into a purchase or contract for review. | [Model library → Sourcing requests](https://beta.galactique.org/#table/sourcing) | 0.5 |
| **[Review a requisition](../Galactique.html#attention)** | Check the requested product and cost before approval. Follow the order to receipt and a stock update. | [Needs attention](https://beta.galactique.org/#attention) | 0.5 |
| **[Check a supplier invoice](../Galactique.html#table/invoice)** | Check the supplier and total against the received order. A second invoice cannot be marked Paid for the same order. Paid records a completed review. It does not transfer money. | [Model library → Invoices](https://beta.galactique.org/#table/invoice) | 0.5 |
| **[Trace stock changes](../Galactique.html#table/stock)** | Compare the current balance with receipts and adjustments. Review the reason for each movement. | [Model library → Stockrooms](https://beta.galactique.org/#table/stock) | 0.5 |
| **[Match deliveries to invoices](../Galactique.html?practice=company#company?kind=receiving)** | Inspect partial deliveries and record rejected serial numbers. Return unbilled units. Match several exact-price invoices against the accepted quantity still available. | [Company workspace → Partial receiving](https://beta.galactique.org/#company?kind=receiving) | New in beta |
| **[Reconcile a supplier payment](../Galactique.html?practice=company#company?kind=payments)** | Separate batch preparation from release. Check the status after a simulated timeout, retry a rejection and link the settlement reference to a clearing entry. | [Company workspace → Payment reconciliation](https://beta.galactique.org/#company?kind=payments) | New in beta |
| **[Submit a split expense](../Galactique.html?practice=company#staffing/expenses)** | Split a card charge or out-of-pocket purchase into personal and business amounts. Correct returned claims and check for duplicate evidence before posting. **Ask Agent** · `Show my expenses` | [People & leave → Expenses](https://beta.galactique.org/#staffing/expenses) | New in beta |

[Back to use cases](#find-a-use-case)

<a id="area-finance"></a>

## Billing, accounting & subscriptions

Distinguish what a customer agreed to buy, what they owe, what they paid and how much service has been delivered.

**Scope** · Local books have a fixed chart and one supported currency each. Agreement references and exchange rates are entered manually. Tax, paid refunds, daily proration, entitlement provisioning and statutory reporting are outside these examples.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Manage a subscription sale](../Galactique.html?practice=company#company?kind=contracts)** | Link an accepted quote and order to a full-month service schedule. Review added seats, eligible future reductions and renewals against the agreed rate. **Ask Agent** · `Show subscriptions for WEST` | [Company workspace → Sales order subscriptions](https://beta.galactique.org/#company?kind=contracts) | New in beta |
| **[Bill a customer and apply cash](../Galactique.html?practice=company#ledger)** | Post invoices and credits. Split receipts across one customer’s open invoices. Compare month-end aging and unapplied cash with the ledger. **Ask Agent** · `Show receivables for WEST` | [General ledger](https://beta.galactique.org/#ledger) | New in beta |
| **[Recognize monthly revenue](../Galactique.html?practice=company#ledger)** | Calculate the earned share of a service schedule and the remaining deferred balance. Carry rounding across months and submit the entry for independent review. | [General ledger](https://beta.galactique.org/#ledger) | New in beta |
| **[Close a set of books](../Galactique.html?practice=company#ledger)** | Balance debits and credits, require a second person to post and compare the trial balance before locking a period. Correct a mistake with a linked reversal. **Ask Agent** · `Show trial balance for WEST` | [General ledger](https://beta.galactique.org/#ledger) | New in beta |
| **[Consolidate closed books](../Galactique.html?practice=company#company?kind=group)** | Translate balances into USD at supplied rates. Review paired eliminations, lock the group and retain prior snapshots if the group is reopened. | [Company workspace → Group consolidation](https://beta.galactique.org/#company?kind=group) | New in beta |
| **[Track equipment value](../Galactique.html?practice=company#company?kind=equipment)** | Capitalize hardware in a USD book, post monthly straight-line depreciation, move costs between centers and record disposal or a reversal. | [Company workspace → Fixed assets](https://beta.galactique.org/#company?kind=equipment) | New in beta |
| **[Bill project time](../Galactique.html?practice=company#company?kind=projects)** | Apply dated rates and a fee cap to approved time. Review utilization and margin. Turn corrections into invoice or credit proposals for unpaid, unearned work. | [Company workspace → Project billing](https://beta.galactique.org/#company?kind=projects) | New in beta |

### Guided workflows in Billing, accounting & subscriptions

| 0.5 workflow | What you can do |
| --- | --- |
| [Financial disputes](https://beta.galactique.org/#guides/dispute) | Match a claim against an authorized transaction, capture evidence and reconcile the reviewed amount. Use synthetic references only. |
| [Dispute appeals](https://beta.galactique.org/#guides/dispute_appeal) | Reopen an investigation by linking the prior closed decision. Keep its outcome intact and review any additional credit. |

[Back to use cases](#find-a-use-case)

<a id="area-delivery"></a>

## Portfolio planning & delivery

Compare investment choices, fund projects and record what needs to happen before a release.

**Scope** · Planning compares annual USD scenarios. Sprint labels and promotion records support coordination. Teams still run their own deployment pipelines and rollback procedures.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Choose a portfolio](../Galactique.html#planning)** | Compare demand against an annual budget. Recheck proposals when inputs change. Create linked projects from funding decisions and export an editable slide deck. | [Portfolio planning](https://beta.galactique.org/#planning) | 0.5 |
| **[Review operating costs](../Galactique.html#reviews)** | Group applications by proposed disposition and annual cost. Review cloud spend and compare verified emissions readings across years. | [Operational reports](https://beta.galactique.org/#reviews) | 0.5 |
| **[Estimate a story](../Galactique.html#table/story)** | Give a story a point estimate and a sprint label. Record acceptance criteria for the people reviewing the work. | [Model library → Stories](https://beta.galactique.org/#table/story) | 0.5 |
| **[Review a release](../Galactique.html#guides/promotion)** | Record the checks and rollback reference for a promotion. Keep the operator’s handoff with the release record. | [Workflow library → Release promotions](https://beta.galactique.org/#guides/promotion) | 0.5 |

### Guided workflows in Portfolio planning & delivery

| 0.5 workflow | What you can do |
| --- | --- |
| [Release promotions](https://beta.galactique.org/#guides/promotion) | Move a versioned package from testing to a reviewed production handoff with rollback evidence. |
| [Pipeline changes](https://beta.galactique.org/#guides/pipeline) | Evaluate delivery evidence, stop failed builds and hand successful versions to change management. |
| [Automation investments](https://beta.galactique.org/#guides/automation) | Estimate effort saved on a recurring process and compare observed results with the original estimate. |

[Back to use cases](#find-a-use-case)

<a id="area-governance"></a>

## Risk, security & legal

Give each reviewer the evidence for a decision and keep sensitive work with the people responsible for it.

**Scope** · Teams supply assessments, exercise results and findings. These workflows do not run scanners, certify compliance, perform disaster recovery or execute electronic signatures.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Follow up a failed control](../Galactique.html#table/control)** | Open an issue from a failed check and request supporting evidence for an asset. Record the review alongside the evidence. | [Model library → Controls](https://beta.galactique.org/#table/control) | 0.5 |
| **[Review a third party](../Galactique.html#table/vendor)** | Capture the vendor questionnaire and score for the reviewer handling the assessment. | [Model library → Third-party assessments](https://beta.galactique.org/#table/vendor) | 0.5 |
| **[Test a recovery plan](../Galactique.html#response)** | Compare recorded exercise results with the service’s recovery targets. Raise a risk for a missed target. | [Service response → Recovery exercises](https://beta.galactique.org/#response) | 0.5 |
| **[Coordinate a restricted response](../Galactique.html#table/security)** | Record an incident in a restricted queue and assign investigation and response tasks to authorized staff. | [Model library → Security incidents](https://beta.galactique.org/#table/security) | 0.5 |
| **[Manage a legal review](../Galactique.html#app/contracts)** | Keep a matter private, route a contract through review and record its signing status. | [Contract review](https://beta.galactique.org/#app/contracts) | 0.5 |

### Guided workflows in Risk, security & legal

| 0.5 workflow | What you can do |
| --- | --- |
| [AI use case reviews](https://beta.galactique.org/#guides/ai_review) | Evaluate a model revision against an acceptance target. Document controls and require a dated reassessment. |
| [Regulatory changes](https://beta.galactique.org/#guides/regulation) | Trace an obligation to the responsible person, affected policy and control. Review implementation evidence and account for late changes. |
| [Vulnerability response](https://beta.galactique.org/#guides/exposure) | Identify duplicate reports against the same configuration item, set a time limit on exceptions and verify closure evidence. |
| [Asset evidence requests](https://beta.galactique.org/#guides/evidence) | Request evidence for a regulatory audit, check the response against the asset population and record acceptance. |
| [Authorization reviews](https://beta.galactique.org/#guides/authorization) | Evaluate ongoing control coverage and document time-limited exceptions before renewing authorization. |
| [Impact tolerance exercises](https://beta.galactique.org/#guides/disruption) | Compare a critical business service interruption against its time and customer impact limits. |
| [Weighted assessments](https://beta.galactique.org/#guides/assessment) | Score a questionnaire across two weighted dimensions and require corrective action below the pass mark. |
| [Personal data inventories](https://beta.galactique.org/#guides/classification) | Register data use, trace access and retention, and verify disposal or document a hold. |
| [Network rule reviews](https://beta.galactique.org/#guides/perimeter) | Review existing firewall policy ownership and expiry, then verify a disposition for each reviewed rule. |
| [Container image findings](https://beta.galactique.org/#guides/image_finding) | Track a reported finding on a specific image through replacement and verification. |
| [Threat advisories](https://beta.galactique.org/#guides/intelligence) | Qualify incoming defensive intelligence and decide whether it warrants a linked response. |

[Back to use cases](#find-a-use-case)

<a id="area-programs"></a>

## Manufacturing & specialized programs

Practice decisions where the history of a material, budget, offer or authorization matters.

**Scope** · The examples use a single-level bill of materials, internal applicants and fictional program records. They exclude capacity planning, sponsor reporting, transcript checks and clinical use. Never enter patient information.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Trace a batch of finished goods](../Galactique.html?practice=company#company?kind=production)** | Check component shortages, receive lots and consume older stock first. Record scrap and trace a suspect component to the finished kits that need quarantine. **Ask Agent** · `Company receive DOCK-1 CLIP CLIP-2 4` | [Company workspace → Manufacturing orders](https://beta.galactique.org/#company?kind=production) | New in beta |
| **[Manage a restricted award](../Galactique.html?practice=company#company?kind=grants)** | Allocate eligible posted expenses across sponsors. Check dates, purpose and remaining budget. Have another controller review increases and reconcile receipts before closeout. | [Company workspace → Restricted awards](https://beta.galactique.org/#company?kind=grants) | New in beta |
| **[Offer a limited place](../Galactique.html?practice=company#company?kind=admissions)** | Record application materials by reference. Let a person decide eligibility, promote a waiting applicant when a place opens and record deferrals. | [Company workspace → Admissions and offers](https://beta.galactique.org/#company?kind=admissions) | New in beta |
| **[Transfer a follow-up](../Galactique.html?practice=company#company?kind=handoff)** | Have the participant authorize each coordinator. Retain receipt references and remove the former coordinator’s access on transfer or revocation. | [Company workspace → Administrative handoffs](https://beta.galactique.org/#company?kind=handoff) | New in beta |

### Guided workflows in Manufacturing & specialized programs

| 0.5 workflow | What you can do |
| --- | --- |
| [Healthcare operations](https://beta.galactique.org/#guides/care) | Assign a nonclinical facility service, schedule the room and document delays. Omit patient information. |
| [Dealer warranty claims](https://beta.galactique.org/#guides/manufacturing) | Check coverage for a serial number, track the failed component, verify repairs and prevent duplicate claims. |
| [Operational technology](https://beta.galactique.org/#guides/ot) | Reserve a maintenance window for a production line and asset, reject schedule conflicts and record the return to service. |
| [Retail store operations](https://beta.galactique.org/#guides/retail) | Assign a dated checklist to a store and require remediation and recheck evidence for missed checks. |
| [Telecom service orders](https://beta.galactique.org/#guides/telecom) | Check site capacity and activation results for a customer circuit. Require restoration details when activation is interrupted. |
| [Industrial sites](https://beta.galactique.org/#guides/plant) | Establish the plant, production area, line hierarchy and accountable site team before commissioning. |
| [Service tests](https://beta.galactique.org/#guides/circuit_test) | Test a circuit against its contracted throughput and latency, then document exceptions or a passing result. |
| [Retail investment plans](https://beta.galactique.org/#guides/store_plan) | Compare a proposed rollout across stores with available funds, then review the expected benefit. |

[Back to use cases](#find-a-use-case)

<a id="area-platform"></a>

## Agent, apps & access

Start with a question, inspect a proposed change and keep the decision with someone authorized to make it.

**Scope** · The public and portable demos use local commands. Public demo admins can also watch four recorded AI examples without sending any data to a provider. Company installations start with local commands. Live AI uses a separate provider configuration. OpenAI requests can include conversation and record context. Clear the OpenAI checkbox for local commands. An Agent specialist inherits the user’s access limits. Access rules and independent review apply to specific records and actions.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Switch roles in the public demo](../Galactique.html?practice=company#work)** | Start as admin, impersonate a requester, return to admin and try a service agent in the same tab. Reload to reset the fictional company. In the portable app use the profile menu. | [All work → Impersonate user](https://beta.galactique.org/#work) | New in beta |
| **Request a company instance** | Submit your company name, preferred address, work email and purpose for personal review. After approval your team signs in with passkeys at its own company address. The public demo opens without an account. | [Request an instance](https://beta.galactique.org/request) | Managed 0.5 |
| **Review company hosting requests** | The hosting owner signs in with an email and passkey, verifies the requester and costs, approves or declines, and tracks deployment, handoff, backups and monthly expenses. Customer administrators only manage their own installation. | [Hosting guide](https://github.com/galactique-org/galactique/blob/main/docs/HOSTING.md) | Managed 0.5 |
| **[Estimate monthly installation costs](../Galactique.html?practice=company#specialists)** | Choose a UTC month, enter hosting, storage and model rates and download the JSON estimate. Check missing usage before reconciling costs. Deleting a conversation leaves the monthly totals intact. | [Agent studio → Monthly costs](https://beta.galactique.org/#specialists) | New in beta |
| **[Run a rule when work changes](../Galactique.html?practice=company#automations)** | Describe a rule or use a form. Compare examples, then have an administrator test and activate it. Incidents, onboarding, purchase orders and invoices can start follow-up work without another prompt. | [Automations → Build](https://beta.galactique.org/#automations) | New in beta |
| **[Find today’s work](../Galactique.html#agent)** | See assignments, decisions and requests waiting for your reply. Staff can also check team priorities. **Ask Agent** · `What should I work on today?` | [Agent](https://beta.galactique.org/#agent) | 0.5 |
| **[Check an Agent proposal](../Galactique.html#agent)** | In the public demo, choose Watch AI demos to see a workflow proposal or an unsent reply. Playback changes nothing. For your own proposals, Galactique rechecks permissions and record versions at confirmation. Required approvals stay with a person. | [Agent](https://beta.galactique.org/#agent) | 0.5 |
| **[Set up a specialist](../Galactique.html#specialists)** | Select a team’s subject area and read-only tools. Disable or revise a specialist to invalidate its outstanding proposals. | [Agent studio](https://beta.galactique.org/#specialists) | 0.5 |
| **[Review Agent activity](../Galactique.html#specialists)** | Check conversation and proposal outcomes by specialist version. Estimate token costs using the rates you supply. | [Agent studio → Activity](https://beta.galactique.org/#specialists) | 0.5 |
| **[Automate a follow-up](../Galactique.html#studio/flows)** | Start a flow when a record changes or passes a service deadline. Check a field value, apply a decision table or create a related task. | [Platform studio → Flows](https://beta.galactique.org/#studio/flows) | 0.5 |
| **[Build an application](../Galactique.html#apps)** | Combine existing models and views, or define a new model in Platform studio. Arrange parallel and dependent tasks, test a run and publish a version. Existing runs keep their original steps. | [All applications](https://beta.galactique.org/#apps) | 0.5 |
| **[Test an application before launch](../Galactique.html#apps)** | Test launch checks the first steps, then rolls them back. Later decisions still need review. Pause a published run or retry a blocked step. | [All applications](https://beta.galactique.org/#apps) | 0.5 |
| **[Move a configuration](../Galactique.html#studio)** | Export custom models and flows as JSON. Check definitions for conflicts before installing them in another workspace. Records, accounts and files stay behind. | [Platform studio → Export configuration](https://beta.galactique.org/#studio) | 0.5 |
| **[Protect a staff note](../Galactique.html#library)** | Save a protected note with an optional file up to 512 KiB. Keep the two keys separately. Losing both prevents recovery. Ordinary attachments are outside this feature. | [Staff record → Protected](https://beta.galactique.org/#library) | 0.5 |
| **[Trace a related issue](../Galactique.html#library)** | Follow visible records up to two links away. Review similar closed incidents and cases before choosing the team to handle a new issue. | [Staff record → Connections](https://beta.galactique.org/#library) | 0.5 |
| **[Connect a reporting client](../Galactique.html#tools)** | Preview a read-only search or inspect the reporting API. MCP clients can discover permitted record types, list supported events and preview a rule without activating it. | [MCP tools](https://beta.galactique.org/#tools) | 0.5 |
| **[Review work patterns](../Galactique.html#analysis)** | Check reports and analyze visible records for patterns in volume and transitions. Use the permitted read-only tools to inspect underlying work. | [Work insights](https://beta.galactique.org/#analysis) | 0.5 |
| **Manage directory access** | At your company address, invite team members, assign duties, reset passkeys or suspend access. Try different roles in the anonymous demo with Impersonate user. Reload to start fresh. | [Users](https://github.com/galactique-org/galactique/blob/main/docs/DEPLOYMENT.md#people-and-permissions) | Managed 0.5 |
| **Pause external AI requests** | An administrator can pause new OpenAI requests and block confirmation of pending OpenAI proposals. Existing requests may finish. Built-in Agent commands remain available. | [Platform studio → Server & AI](https://github.com/galactique-org/galactique/blob/main/docs/DEPLOYMENT.md#people-and-permissions) | Managed 0.5 |
| **[Explain who can see a record](../Galactique.html#access-review)** | Look up a person and a record. Inspect eligible fields, actions and approval access. The inspection is logged. | [Access analyzer](https://beta.galactique.org/#access-review) | 0.5 |
| **Require an independent review** | Limit a decision to a designated reviewer or delegate. Supported approval gates exclude requesters, creators and contributors. | [Approvals](https://github.com/galactique-org/galactique/blob/main/docs/DEPLOYMENT.md#people-and-permissions) | Managed 0.5 |
| **[Find company follow-ups](../Galactique.html?practice=company#company)** | Review the decisions waiting for you. Preview a material receipt or an internal application in Agent, then confirm or use the equivalent form. **Ask Agent** · `Show my company work` | [Company workspace → Reviews and follow-ups](https://beta.galactique.org/#company) | New in beta |

[Back to use cases](#find-a-use-case)

<a id="area-migration"></a>

## Archives & migration

Bring a sample of existing work into an isolated workspace and verify who can still see it, what changed and what a retry would do.

**Scope** · Review imported archives in Company workspace and continue the discussion in Team space. Mail stays internal. External federation and enforceable retention remain open. Incident rehearsal changes isolated copies only. Live synchronization and production cutover are unverified.

| Task | What you can do | Where to start | Availability |
| --- | --- | --- | --- |
| **[Rebuild a shared workspace](../Galactique.html?practice=company#company?kind=mail)** | Import mail, weekly meetings with exceptions and document versions. Check delegated access after a rename. Create a task with a separate title while keeping the source files in the folder. | [Company workspace → Mailbox, calendar and files](https://beta.galactique.org/#company?kind=mail) | New in beta |
| **[Review a channel archive](../Galactique.html?practice=company#company?kind=channels)** | Preserve message revisions and attachments. Turn a message into a follow-up task without copying its contents. Restrict internal guests to currently shared content. Check access again on search and download after expiry or revocation. | [Company workspace → Team channels](https://beta.galactique.org/#company?kind=channels) | New in beta |
| **[Share a knowledge collection](../Galactique.html#learn)** | Preview a snapshot of up to 50 articles and review the intended audience. An administrator publishes the collection and replaces it when content or permissions change. | [Learning and updates → Sync external articles](https://beta.galactique.org/#learn) | 0.5 |
| **[Follow record changes](../Galactique.html#studio/deliveries)** | Subscribe to future revisions of selected records. A separate client retrieves and acknowledges batches through the API. Review failed deliveries and replay them. Clients must handle duplicates. | [Platform studio → Integrations](https://beta.galactique.org/#studio/deliveries) | 0.5 |
| **[Map a first CSV import](../Galactique.html?practice=company#company)** | Download a template for an eligible workflow. Map columns and preview up to 100 rows. Confirm the batch together and recognize identical rows on retry. Imports create starting records only. | [Company workspace → Import CSV](https://beta.galactique.org/#company) | New in beta |
| **[Rehearse an incident import](../Galactique.html?practice=company#studio/migration)** | Check field mappings, source versions, authors and attachment bytes. Resume staging at a verified page and compare what different roles can read. | [Platform studio → Migration and Staging](https://beta.galactique.org/#studio/migration) | New in beta |
| **[Practice switching back](../Galactique.html?practice=company#studio/staging)** | Replay ordered incident changes between two copies. Check merged identities, deletions and duplicate deliveries before switching the active writer back. **Ask Agent** · `Review incident cutover` | [Platform studio → Staging](https://beta.galactique.org/#studio/staging) | New in beta |

[Back to use cases](#find-a-use-case)

<a id="area-apps"></a>

## Built-in applications

Open an application to see related work together. Some include a playbook that starts and coordinates tasks.

**Scope** · Application access depends on your role and the records you can use. A view lists work. Only applications with a playbook start a sequence of tasks.

| Task | What you can do | Included steps or views | Availability |
| --- | --- | --- | --- |
| **[Service recovery](../Galactique.html#app/restore)** | Coordinate responders, keep customers informed and follow through on the underlying cause. | [Playbook · Restore service → Notify affected customers → Review the underlying cause → Publish the recovery summary](https://beta.galactique.org/#app/restore) | 0.5 |
| **[Employee onboarding](../Galactique.html#app/first-day)** | Bring people, access, facilities and equipment together before the first day. | [Playbook · Collect employment documents → Prepare equipment → Set up the workspace → Arrange orientation](https://beta.galactique.org/#app/first-day) | 0.5 |
| **[Customer launch](../Galactique.html#app/launch)** | Hand off a new customer from sales to delivery and customer care. | [Playbook · Confirm account and entitlements → Schedule activation → Prepare training → Run the customer handoff](https://beta.galactique.org/#app/launch) | 0.5 |
| **[Purchase to payment](../Galactique.html#app/procure)** | Track sourcing, approvals, delivery and exceptions before a payment is recorded. | [Playbook · Confirm the sourcing decision → Order and receive goods → Match invoice and verify receipt](https://beta.galactique.org/#app/procure) | 0.5 |
| **[Product delivery](../Galactique.html#app/release)** | Connect demand, sprint delivery and production readiness. | [Playbook · Evaluate demand → Plan implementation → Prepare acceptance criteria → Validate change window → Deliver the release](https://beta.galactique.org/#app/release) | 0.5 |
| **[Risk and assurance](../Galactique.html#app/assure)** | Assess risk, gather evidence and track control gaps to resolution. | [Playbook · Scope the review → Evaluate exposure → Gather evidence → Confirm remediation status](https://beta.galactique.org/#app/assure) | 0.5 |
| **[Field operations](../Galactique.html#app/dispatch)** | Plan technician visits and follow up on work across sites. | [Playbook · Assess service requirements → Dispatch field work → Verify the result](https://beta.galactique.org/#app/dispatch) | 0.5 |
| **[Security response](../Galactique.html#app/response)** | Coordinate incident handling, review access and follow up on exposure. | [Playbook · Review incident report → Review account access → Document lessons learned](https://beta.galactique.org/#app/response) | 0.5 |
| **[Contract review](../Galactique.html#app/contracts)** | Review agreements, collect sign-off and prepare the renewal plan. | [Playbook · Review legal request → Confirm terms and signatures](https://beta.galactique.org/#app/contracts) | 0.5 |
| **[Industry operations](../Galactique.html#app/operations)** | Manage specialized service work from network delivery to facilities and public services. | [Views · Networks · Facilities · Commerce · Plants](https://beta.galactique.org/#app/operations) | 0.5 |
| **[Front desk](../Galactique.html#app/frontline)** | Route walk-up requests, find answers and keep fulfillment on track. | [Views · Walk-ins · Requests · Self-service · Escalations](https://beta.galactique.org/#app/frontline) | 0.5 |
| **[Technology estate](../Galactique.html#app/estate)** | Review service dependencies, infrastructure cost and license utilization. | [Views · Architecture · Inventory · Subscriptions · Coverage](https://beta.galactique.org/#app/estate) | 0.5 |
| **[Assurance reviews](../Galactique.html#app/assurance)** | Review evidence, operational limits and exceptions before signing off. | [Views · Control monitoring · Impact tolerances · Security decisions · Needs review · Remediation](https://beta.galactique.org/#app/assurance) | 0.5 |
| **[Delivery assurance](../Galactique.html#app/delivery-controls)** | Evaluate improvements, test a release and track the handoff to operations. | [Playbook · Assess the pipeline run → Review the production handoff](https://beta.galactique.org/#app/delivery-controls) | 0.5 |
| **[Commercial operations](../Galactique.html#app/commercial)** | Prepare pricing, qualify deals and resolve product escalations. | [Views · Products and agreements · Channel · Site proposals · Investigations · Commercial review](https://beta.galactique.org/#app/commercial) | 0.5 |
| **[Site operations](../Galactique.html#app/sites)** | Coordinate infrastructure placement, capacity tests and technology investment. | [Views · Installation · Performance checks · Investments · Entitlements · Late work](https://beta.galactique.org/#app/sites) | 0.5 |

[Back to use cases](#find-a-use-case)

## Plan an evaluation

1. Choose one outcome and agree on who should act, what each person should see and the expected result. Use [sample roles](PARTICIPATION.md) and fictional records.
2. Try a correction, a retry and an unauthorized view. For migration, [compare a staged incident package](enterprise/INCIDENT-REVIEW.md) or [map a CSV](enterprise/COMPANY.md#move-a-first-batch). Check amounts, history and attachments independently.
3. Find the remaining acceptance tests in the [outcome register](enterprise/WORKFLOWS.md). Only **Today** describes implemented behavior. See the [release checks](STATUS.md), [local checks](enterprise/PRACTICE.md#engineering-checks) and [migration plan](enterprise/MIGRATION.md) before scoping a pilot.

<!-- Generated by npm run docs from docs/product/catalog.ts, shared/guides.ts and shared/apps.ts. -->
