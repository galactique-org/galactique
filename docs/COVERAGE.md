# Galactique coverage ledger

Run `npm run inventory` to regenerate this guide from the project definitions and workflow register. The beta includes 106 record types, 16 application packages and 37 guided workflows. Each count describes a different part of the product. See [open acceptance work](#open-acceptance-work) and the [verification guide](enterprise/CHECKS.md) before planning a rollout.

## Application packages

Each package composes existing data. The [lifecycle suite](../tests/lifecycle.test.ts) republishes every bundled definition and drives each supplied playbook through its success path.

Application | Views | Work steps
---|---|---
Service recovery | Active disruptions, Urgent response, Follow-up, Service health | Restore service · Notify affected customers · Review the underlying cause · Publish the recovery summary
Employee onboarding | People, Workplace, Equipment, Waiting on a decision | Collect employment documents · Prepare equipment · Set up the workspace · Arrange orientation
Customer launch | Pipeline, Delivery, Customer care, Relationships | Confirm account and entitlements · Schedule activation · Prepare training · Run the customer handoff
Purchase to payment | Sourcing, Purchase orders, Invoice review, Needs approval | Confirm the sourcing decision · Order and receive goods · Match invoice and verify receipt
Product delivery | Discovery, Portfolio, Backlog, Shipping | Evaluate demand · Plan implementation · Prepare acceptance criteria · Validate change window · Deliver the release
Risk and assurance | Assessments, Controls, Exceptions, Resilience | Scope the review · Evaluate exposure · Gather evidence · Confirm remediation status
Field operations | Ready to assign, In the field, Serviceable equipment, Sites | Assess service requirements · Dispatch field work · Verify the result
Security response | Triage, Follow-up work, Access reviews | Review incident report · Review account access · Document lessons learned
Contract review | Matters, Agreements, Due for review | Review legal request · Confirm terms and signatures
Industry operations | Networks, Facilities, Commerce, Plants | Views only
Front desk | Walk-ins, Requests, Self-service, Escalations | Views only
Technology estate | Architecture, Inventory, Subscriptions, Coverage | Views only
Assurance reviews | Control monitoring, Impact tolerances, Security decisions, Needs review, Remediation | Views only
Delivery assurance | Process improvement, Release readiness, Localization, Employee development, Awaiting sign-off | Assess the pipeline run · Review the production handoff
Commercial operations | Products and agreements, Channel, Site proposals, Investigations, Commercial review | Views only
Site operations | Installation, Performance checks, Investments, Entitlements, Late work | Views only

## Built-in models

Each row uses the shared record API, versioned writes, journal, attachments and list UI. Task types also receive a deadline. Each schema has a create, retrieve and update check in [the platform tests](../tests/platform.test.ts). The lifecycle suite also covers one path to completion per model, including all nine catalog offerings. See [the guide](../README.md) for tested paths and limits.

### IT service

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Incidents | incident | New → In progress → On hold → Resolved → Closed | — | problem, change, knowledge, task
Problems | problem | New → Assess → Root cause analysis → Fix in progress → Resolved → Closed | — | change, knowledge, task
Changes | change | New → Assess → Authorize → Scheduled → Implement → Review → Closed | Authorize | task, release
Requests | request | Requested → In fulfillment → Fulfilled | — | request_item
Requested items | request_item | Requested → In fulfillment → Fulfilled | Requested | catalog_task
Catalog tasks | catalog_task | New → In progress → Completed | — | asset
Tasks | task | New → In progress → Completed | — | task
Releases | release | Draft → Build → Test → Deploy → Review → Closed | — | change, task
Walk-up visits | walkup | Waiting → In service → Completed | — | incident

### IT operations

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Configuration items | ci | Planned → Operational → Maintenance → Retired | — | incident, change, asset
Business services | service | Planned → Active → Retired | — | incident, change
Certificates | certificate | Planned → Active → Retired | — | change
Service monitors | monitor | Planned → Active → Retired | — | event
Events & alerts | event | Open → Acknowledged → Cleared → Closed | — | incident
Outages | outage | Detected → Investigating → Restored → Closed | — | incident, problem
Cloud costs | cloud | Reported → Reviewed → Closed | — | task
On-call shifts | rotation | Scheduled → Active → Completed | — | —
Device experience checks | experience | Draft → Measured → Investigated → Closed | — | incident
Rack allocations | rack | Draft → Planned → Installed → Retired | — | change
Cloud migrations | cloud_move | Draft → Assessed → Scheduled → Completed | — | change

### Assets

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Hardware assets | asset | Ordered → In stock → In use → Maintenance → Retired | — | work_order, purchase
Software licenses | license | Planned → Active → Retired | — | purchase, task
Enterprise assets | equipment | Planned → Active → Retired | — | work_order
Stockrooms | stock | Planned → Active → Retired | — | purchase
Subscription pools | allocation_pool | Draft → Allocated → Reconciled → Retired | — | purchase

### Customer service

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Customer cases | case | New → Open → Awaiting customer → Solution proposed → Closed | — | incident, work_order, knowledge, task
Success plans | success | Draft → Active → Review → Closed | — | case, opportunity
Accounts | account | Planned → Active → Retired | — | case, opportunity, entitlement
Entitlements | entitlement | Planned → Active → Retired | — | case
Product support investigations | product_issue | Draft → Reproduced → Mitigated → Closed | — | case, knowledge

### People & workplace

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
HR cases | hr_case | New → Work in progress → Awaiting information → Closed | — | hr_task
Employee journeys | journey | New → In progress → Completed | — | hr_task
HR tasks | hr_task | New → In progress → Completed | — | —
Health & safety | safety | Reported → Investigating → Review → Closed | — | hr_task
Workplace requests | workplace | New → In progress → Completed | — | work_order
Reservations | reservation | Booked → Checked in → Completed | — | —
Team development reviews | growth | Draft → Assessed → Coaching → Completed | — | hr_task

### Risk & compliance

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Risks | risk | Draft → Assess → Respond → Monitor → Closed | — | control, issue, audit
Controls | control | Draft → Attest → Review → Monitor → Retired | Review | issue, audit
Audits | audit | Plan → Fieldwork → Review → Closed | — | issue, control
Remediation issues | issue | New → In progress → Completed | — | control
Policies | policy | Draft → Review → Published → Retired | Review | control
Third-party assessments | vendor | Draft → Review → Approved → Completed | Review | risk, issue
Continuity plans | continuity | Draft → Review → Approved → Completed | Review | risk
Privacy requests | privacy | Received → Validate → Fulfill → Closed | — | —
AI use case reviews | ai_review | Draft → Evaluated → Review → Completed | Review | risk, control
Regulatory changes | regulation | Draft → Review → Approved → Completed | Review | policy, control
Asset evidence requests | evidence | Draft → Requested → Submitted → Review → Closed | Review | issue
Authorization reviews | authorization | Draft → Monitoring → Review → Completed | Review | issue, risk
Impact tolerance exercises | disruption | Draft → Exercise → Analysis → Closed | — | risk, issue
Weighted assessments | assessment | Draft → Issued → Scored → Completed | — | issue
Personal data inventories | classification | Draft → Classified → Review → Completed | Review | issue

### Security

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Security incidents | security | Draft → Analysis → Contain → Recover → Review → Closed | — | security_task, risk
Response tasks | security_task | New → In progress → Completed | — | —
Access reviews | access | Draft → Review → Approved → Completed | Review | security_task
Vulnerability response | exposure | Open → Assess → Remediate → Verify → Closed | — | security_task, risk
Network rule reviews | perimeter | Draft → In review → Decision → Closed | — | security_task
Container image findings | image_finding | Draft → Assessed → Replaced → Closed | — | security_task
Threat advisories | intelligence | Draft → Triaged → Assessed → Closed | — | security, security_task

### Portfolio

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Ideas | idea | Submitted → Review → Accepted → Closed | — | demand
Demands | demand | Draft → Submitted → Screening → Qualified → Approved → Completed | Qualified | project
Projects | project | Pending → Planning → In progress → Review → Closed | — | project_task, epic, allocation
Project tasks | project_task | New → In progress → Completed | — | task
Strategic goals | goal | Draft → Active → Completed | — | project
Epics | epic | Backlog → In progress → Completed | — | story
Stories | story | Backlog → Ready → In progress → Testing → Completed | — | task
Resource plans | allocation | Draft → Review → Approved → Completed | Review | —
Business applications | application | Planned → Active → Retired | — | demand, change

### Sales

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Leads | lead | New → Contacted → Qualified → Closed | — | opportunity, account
Opportunities | opportunity | Prospecting → Qualification → Proposal → Negotiation → Won | — | quote, order
Quotes | quote | Draft → Review → Approved → Sent → Accepted → Closed | Review | order
Sales orders | order | New → Processing → Shipped → Delivered | — | case, work_order
Product offerings | product_offer | Draft → Review → Active → Retired | Review | quote
Sales agreements | agreement | Draft → Review → Active → Expired | Review | quote
Partner registrations | partner | Draft → Submitted → Review → Active → Closed | Review | opportunity
Engagement sequences | outreach | Draft → Scheduled → Contacted → Completed | — | opportunity
Connectivity proposals | connectivity | Draft → Qualified → Priced → Closed | — | quote, telecom

### Field service

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Work orders | work_order | Draft → Ready → Dispatched → In progress → Completed | — | visit
Field visits | visit | Pending → Assigned → Traveling → On site → Completed | — | —
Contractors | contractor | Planned → Active → Retired | — | visit

### Procurement

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Sourcing requests | sourcing | Draft → Review → Approved → Completed | Review | purchase, contract
Purchase orders | purchase | Draft → Review → Ordered → Received → Closed | Review | invoice, asset
Invoices | invoice | Received → Matching → Review → Paid | Review | —
Suppliers | supplier | Proposed → Review → Active → Retired | Review | sourcing, vendor
Supplier profile changes | supplier_update | Review → Applied | Review | —

### Legal

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Legal matters | legal | Submitted → Triage → In progress → Closed | — | contract
Contracts | contract | Draft → Review → Signing → Active → Expired | Review | —

### Industries

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Network inventory | network | Planned → Active → Retired | — | telecom, outage
Public service requests | public | Received → Assigned → Inspection → Closed | — | work_order
Sustainability metrics | energy | Draft → Review → Verified | Review | —
Financial disputes | dispute | Received → Investigate → Review → Closed | Review | dispute_appeal
Dispute appeals | dispute_appeal | Draft → Investigate → Review → Closed | Review | —
Healthcare operations | care | Requested → Assigned → In progress → Completed | — | —
Dealer warranty claims | manufacturing | New → Inspection → Review → Approved → Closed | Review | work_order
Operational technology | ot | Reported → Triaged → Maintenance → Verified | — | work_order
Retail store operations | retail | New → In progress → Completed | — | work_order
Telecom service orders | telecom | Received → Design → Provision → Activate → Closed | — | work_order, incident
Industrial sites | plant | Draft → Configured → Active → Retired | — | ot
Service tests | circuit_test | Draft → Scheduled → Measured → Closed | — | incident, telecom
Retail investment plans | store_plan | Draft → Estimated → Review → Completed | Review | demand, retail

### Platform

Model | Key | Lifecycle | Approval at | Linked follow-up types
---|---|---|---|---
Knowledge | knowledge | Draft → Review → Published → Retired | Review | —
Release promotions | promotion | Draft → Testing → Review → Approved → Closed | Review | task
Pipeline changes | pipeline | Draft → Build → Ready → Closed | — | change, release
Automation investments | automation | Draft → Evaluated → Trial → Completed | — | task
Translation requests | translation | Draft → Assigned → Review → Completed | Review | task
Service intake designs | intake_design | Draft → Designed → Pilot → Completed | — | task

## Guided workflows

Open **Workflow library** to find these guides. Stage requirements apply to the browser and API. The [lifecycle tests](../tests/lifecycle.test.ts) exercise each path and [decision tests](../tests/guides.test.ts) include invalid inputs.

Guide | Responsible group | Business outcome
---|---|---
[Financial disputes](https://beta.galactique.org/#guides/dispute) | Finance | Match a claim against an authorized transaction, capture evidence and reconcile the reviewed amount. Use synthetic references only.
[Dispute appeals](https://beta.galactique.org/#guides/dispute_appeal) | Finance | Reopen an investigation by linking the prior closed decision. Keep its outcome intact and review any additional credit.
[AI use case reviews](https://beta.galactique.org/#guides/ai_review) | Security | Evaluate a model revision against an acceptance target. Document controls and require a dated reassessment.
[Regulatory changes](https://beta.galactique.org/#guides/regulation) | Security | Trace an obligation to the responsible person, affected policy and control. Review implementation evidence and account for late changes.
[Healthcare operations](https://beta.galactique.org/#guides/care) | Operations | Assign a nonclinical facility service, schedule the room and document delays. Omit patient information.
[Dealer warranty claims](https://beta.galactique.org/#guides/manufacturing) | Operations | Check coverage for a serial number, track the failed component, verify repairs and prevent duplicate claims.
[Operational technology](https://beta.galactique.org/#guides/ot) | Operations | Reserve a maintenance window for a production line and asset, reject schedule conflicts and record the return to service.
[Retail store operations](https://beta.galactique.org/#guides/retail) | Operations | Assign a dated checklist to a store and require remediation and recheck evidence for missed checks.
[Vulnerability response](https://beta.galactique.org/#guides/exposure) | Security | Identify duplicate reports against the same configuration item, set a time limit on exceptions and verify closure evidence.
[Telecom service orders](https://beta.galactique.org/#guides/telecom) | Operations | Check site capacity and activation results for a customer circuit. Require restoration details when activation is interrupted.
[Asset evidence requests](https://beta.galactique.org/#guides/evidence) | Security | Request evidence for a regulatory audit, check the response against the asset population and record acceptance.
[Authorization reviews](https://beta.galactique.org/#guides/authorization) | Security | Evaluate ongoing control coverage and document time-limited exceptions before renewing authorization.
[Impact tolerance exercises](https://beta.galactique.org/#guides/disruption) | Security | Compare a critical business service interruption against its time and customer impact limits.
[Weighted assessments](https://beta.galactique.org/#guides/assessment) | Security | Score a questionnaire across two weighted dimensions and require corrective action below the pass mark.
[Personal data inventories](https://beta.galactique.org/#guides/classification) | Security | Register data use, trace access and retention, and verify disposal or document a hold.
[Network rule reviews](https://beta.galactique.org/#guides/perimeter) | Security | Review existing firewall policy ownership and expiry, then verify a disposition for each reviewed rule.
[Container image findings](https://beta.galactique.org/#guides/image_finding) | Security | Track a reported finding on a specific image through replacement and verification.
[Threat advisories](https://beta.galactique.org/#guides/intelligence) | Security | Qualify incoming defensive intelligence and decide whether it warrants a linked response.
[Release promotions](https://beta.galactique.org/#guides/promotion) | Engineering | Move a versioned package from testing to a reviewed production handoff with rollback evidence.
[Pipeline changes](https://beta.galactique.org/#guides/pipeline) | Engineering | Evaluate delivery evidence, stop failed builds and hand successful versions to change management.
[Automation investments](https://beta.galactique.org/#guides/automation) | Engineering | Estimate effort saved on a recurring process and compare observed results with the original estimate.
[Translation requests](https://beta.galactique.org/#guides/translation) | Engineering | Translate a source revision, check placeholder preservation and record language review.
[Service intake designs](https://beta.galactique.org/#guides/intake_design) | Engineering | Define a service, its audience and fulfillment steps, then verify a trial request before launch.
[Device experience checks](https://beta.galactique.org/#guides/experience) | Infrastructure | Compare sign-in time and user feedback with a target and follow degraded experiences through retesting.
[Rack allocations](https://beta.galactique.org/#guides/rack) | Infrastructure | Plan a rack position for a network device and check unit and power limits before installation.
[Cloud migrations](https://beta.galactique.org/#guides/cloud_move) | Infrastructure | Compare hosting spend with a target environment and verify the migration or capture rollback.
[Industrial sites](https://beta.galactique.org/#guides/plant) | Operations | Establish the plant, production area, line hierarchy and accountable site team before commissioning.
[Service tests](https://beta.galactique.org/#guides/circuit_test) | Operations | Test a circuit against its contracted throughput and latency, then document exceptions or a passing result.
[Retail investment plans](https://beta.galactique.org/#guides/store_plan) | Operations | Compare a proposed rollout across stores with available funds, then review the expected benefit.
[Product offerings](https://beta.galactique.org/#guides/product_offer) | Sales | Price a product by SKU, review its margin and use active terms to prepare a quote.
[Sales agreements](https://beta.galactique.org/#guides/agreement) | Sales | Authorize account-specific product pricing and quantity terms for a defined sales period.
[Partner registrations](https://beta.galactique.org/#guides/partner) | Sales | Register a partner deal, review channel conflict and open a linked opportunity after acceptance.
[Engagement sequences](https://beta.galactique.org/#guides/outreach) | Sales | Schedule two account contacts, log responses and respect stop requests before any further outreach.
[Connectivity proposals](https://beta.galactique.org/#guides/connectivity) | Sales | Qualify a site, calculate recurring bandwidth charges and hand a feasible proposal to provisioning.
[Subscription pools](https://beta.galactique.org/#guides/allocation_pool) | Operations | Compare purchased subscriptions with team allocations and track reclamation before retirement.
[Product support investigations](https://beta.galactique.org/#guides/product_issue) | Customer Care | Reproduce a reported product issue, share a workaround and verify the resolution on a target version.
[Team development reviews](https://beta.galactique.org/#guides/growth) | People Ops | Identify a team skill gap, assign a learning action and compare progress with the agreed target.

## Business scope

The [workflow register](enterprise/WORKFLOWS.md) describes 100 outcomes. The [offline explorer](enterprise/index.html) lets a reviewer select a pilot and export its requirements. Each row below points to a local test or implementation. A customer still needs to verify its own variants and exception paths.

## What each workflow cites

The register links one primary source per outcome. A browser scenario exercises selected user actions. A logic test checks rules or stored results. An implementation link identifies code to inspect. None of these counts measures usability or customer sign-off. See the [review](enterprise/REVIEW.md) and [checks](enterprise/CHECKS.md) for observed results and gaps.

Area | Outcomes | Browser scenarios | Logic tests | Implementation only
--- | --- | --- | --- | ---
Cross-company journeys | 6 | — | X01, X02, X03, X04, X05, X06 | —
Platform, agents and migration | 13 | P10 | P01, P02, P03, P04, P05, P06, P07, P08, P09, P11, P12, P13 | —
Service delivery and technology | 12 | — | S01, S02, S03, S04, S05, S06, S07, S08, S09, S10, S11, S12 | —
Customer, sales and marketing | 14 | — | C01, C02, C03, C04, C05, C06, C07, C08, C09, C10, C11, C12, C13, C14 | —
People and workforce | 16 | H12 | H01, H02, H03, H04, H05, H06, H07, H08, H09, H10, H11, H13, H14, H15, H16 | —
Procurement and finance | 14 | — | F01, F02, F03, F04, F05, F06, F07, F08, F09, F10, F11, F12, F13, F14 | —
Governance and delivery | 8 | — | G01, G02, G03, G04, G05, G06, G07, G08 | —
Team collaboration and reporting | 10 | T01, T03, T04, T05, T06, T08, T09, T10 | T02, T07 | —
Other suites and industry workflows | 7 | — | B01, B02, B03, B04, B05, B06, B07 | —

## Evidence by outcome

### Cross-company journeys

ID | Workflow | Reviewer | Coverage | Evidence
--- | --- | --- | --- | ---
X01 | Transfer a seller to a different team | Sales operations | Partial | [tests/staffing.test.ts](../tests/staffing.test.ts)
X02 | Resolve a customer escalation caused by a shared outage | Support lead | Partial | [tests/response.test.ts](../tests/response.test.ts)
X03 | Make a new hire productive on day one | Hiring manager | Partial | [tests/hiring.test.ts](../tests/hiring.test.ts)
X04 | Collect and recognize a subscription sale | Revenue controller | Partial | [tests/company-finance.test.ts](../tests/company-finance.test.ts)
X05 | Replenish stock and settle the supplier | Procurement lead | Partial | [tests/company-finance.test.ts](../tests/company-finance.test.ts)
X06 | Turn a delivery delay into a published decision | Service desk lead | Partial | [tests/team.test.ts](../tests/team.test.ts)

### Platform, agents and migration

ID | Workflow | Reviewer | Coverage | Evidence
--- | --- | --- | --- | ---
P01 | Join, change duties, leave and return | Identity administrator | Partial | [tests/customer.test.ts](../tests/customer.test.ts)
P02 | Enforce policy on every surface | Data steward | Partial | [tests/participants.test.ts](../tests/participants.test.ts)
P03 | Publish a workflow without breaking running work | Application owner | Partial | [tests/runtime.test.ts](../tests/runtime.test.ts)
P04 | Route an independent decision to the right delegate | Approver | Partial | [tests/customer.test.ts](../tests/customer.test.ts)
P05 | Preview and control an agent action | Agent administrator | Partial | [tests/agent.test.ts](../tests/agent.test.ts)
P06 | Land a restartable snapshot with its relationships | Migration engineer | Partial | [tests/staging.test.ts](../tests/staging.test.ts)
P07 | Keep sources in sync through cutover and failback | Integration owner | Partial | [tests/handoff.test.ts](../tests/handoff.test.ts)
P08 | Reconcile metrics across roles and periods | Report owner | Partial | [tests/analysis.test.ts](../tests/analysis.test.ts)
P09 | Hand an agent conversation to a person | Service desk lead | Partial | [tests/response.test.ts](../tests/response.test.ts)
P10 | Explore a disposable company as different roles | Demo facilitator | Partial | [tests/harbor.mjs](../tests/harbor.mjs)
P11 | Request and operate an isolated company instance | Hosting owner | Partial | [tests/hosting.test.ts](../tests/hosting.test.ts)
P12 | Estimate monthly hosting and AI costs | Installation administrator | Partial | [tests/costs.test.ts](../tests/costs.test.ts)
P13 | Run recurring work after an event | Business process owner | Partial | [tests/automations.test.ts](../tests/automations.test.ts)

### Service delivery and technology

ID | Workflow | Reviewer | Coverage | Evidence
--- | --- | --- | --- | ---
S01 | Restore service and verify the fix | Service desk analyst | Partial | [tests/participants.test.ts](../tests/participants.test.ts)
S02 | Order and receive authorized equipment | Employee | Partial | [tests/participants.test.ts](../tests/participants.test.ts)
S03 | Meet a business-hours commitment | Service owner | Partial | [tests/service-calendar.test.ts](../tests/service-calendar.test.ts)
S04 | Publish, correct and retire a trusted answer | Knowledge editor | Partial | [tests/answers.test.ts](../tests/answers.test.ts)
S05 | Prevent repeated incidents | Problem manager | Partial | [tests/platform.test.ts](../tests/platform.test.ts)
S06 | Implement or back out a change | Change manager | Partial | [tests/platform.test.ts](../tests/platform.test.ts)
S07 | Manage a major incident through review | Incident commander | Partial | [tests/response.test.ts](../tests/response.test.ts)
S08 | Identify devices and map dependent services | Configuration manager | Partial | [tests/platform.test.ts](../tests/platform.test.ts)
S09 | Turn monitoring noise into actionable work | Operations engineer | Partial | [tests/connect.test.ts](../tests/connect.test.ts)
S10 | Recover and redeploy equipment | Asset custodian | Partial | [tests/response.test.ts](../tests/response.test.ts)
S11 | Optimize and reconcile software usage | License manager | Partial | [tests/response.test.ts](../tests/response.test.ts)
S12 | Reserve a workspace and recover from a closure | Workplace coordinator | Partial | [tests/participants.test.ts](../tests/participants.test.ts)

### Customer, sales and marketing

ID | Workflow | Reviewer | Coverage | Evidence
--- | --- | --- | --- | ---
C01 | Open a case for the right customer | Customer support representative | Partial | [tests/participants.test.ts](../tests/participants.test.ts)
C02 | Apply the correct coverage and milestones | Support manager | Partial | [tests/platform.test.ts](../tests/platform.test.ts)
C03 | Maintain one customer across teams | Account steward | Partial | [tests/revenue.test.ts](../tests/revenue.test.ts)
C04 | Qualify and convert a lead | Sales representative | Partial | [tests/revenue.test.ts](../tests/revenue.test.ts)
C05 | Manage a deal from qualification to win or loss | Account executive | Partial | [tests/revenue.test.ts](../tests/revenue.test.ts)
C06 | Forecast bookings and manage quotas | Sales leader | Partial | [tests/revenue.test.ts](../tests/revenue.test.ts)
C07 | Register and protect a partner deal | Channel manager | Partial | [tests/guides.test.ts](../tests/guides.test.ts)
C08 | Honor consent across channels | Marketing operations | Partial | [tests/guides.test.ts](../tests/guides.test.ts)
C09 | Run and attribute a multistep campaign | Campaign manager | Partial | [tests/company-programs.test.ts](../tests/company-programs.test.ts)
C10 | Configure and approve a complex quote | Sales operations | Partial | [tests/participants.test.ts](../tests/participants.test.ts)
C11 | Fulfill, cancel and return an order | Order manager | Partial | [tests/participants.test.ts](../tests/participants.test.ts)
C12 | Amend and renew subscriptions | Renewal manager | Partial | [tests/receivables.test.ts](../tests/receivables.test.ts)
C13 | Schedule and reschedule field work | Dispatcher | Partial | [tests/participants.test.ts](../tests/participants.test.ts)
C14 | Complete a visit without connectivity | Field technician | Partial | [tests/participants.test.ts](../tests/participants.test.ts)

### People and workforce

ID | Workflow | Reviewer | Coverage | Evidence
--- | --- | --- | --- | ---
H01 | Resolve a confidential employee inquiry | HR specialist | Partial | [tests/participants.test.ts](../tests/participants.test.ts)
H02 | Maintain worker and position history | HR partner | Partial | [tests/staffing.test.ts](../tests/staffing.test.ts)
H03 | Open and fill an approved position | Recruiter | Partial | [tests/hiring.test.ts](../tests/hiring.test.ts)
H04 | Convert an accepted offer to a hire | Recruiter | Partial | [tests/hiring.test.ts](../tests/hiring.test.ts)
H05 | End employment and support rehire | HR operations | Partial | [tests/customer.test.ts](../tests/customer.test.ts)
H06 | Convert a contractor to an employee | Workforce administrator | Partial | [tests/company-people.test.ts](../tests/company-people.test.ts)
H07 | Request, change and cancel leave | Employee | Partial | [tests/staffing.test.ts](../tests/staffing.test.ts)
H08 | Approve and correct time worked | Time approver | Partial | [tests/timekeeping.test.ts](../tests/timekeeping.test.ts)
H09 | Publish staffing schedules and handle swaps | Shift manager | Partial | [tests/timekeeping.test.ts](../tests/timekeeping.test.ts)
H10 | Manage enrollment and life events | Benefits specialist | Partial | [tests/company-people.test.ts](../tests/company-people.test.ts)
H11 | Allocate and approve merit and bonuses | Compensation manager | Partial | [tests/company-people.test.ts](../tests/company-people.test.ts)
H12 | Certify required training | Learning coordinator | Partial | [tests/response-browser.ts](../tests/response-browser.ts)
H13 | Calibrate performance and plan succession | Talent lead | Partial | [tests/company-people.test.ts](../tests/company-people.test.ts)
H14 | Reconcile headcount and hiring cost to budget | Workforce planner | Partial | [tests/hiring.test.ts](../tests/hiring.test.ts)
H15 | Calculate, approve and settle pay | Payroll processor | Partial | [tests/company-people.test.ts](../tests/company-people.test.ts)
H16 | Correct prior pay and issue an off-cycle result | Payroll controller | Partial | [tests/company-people.test.ts](../tests/company-people.test.ts)

### Procurement and finance

ID | Workflow | Reviewer | Coverage | Evidence
--- | --- | --- | --- | ---
F01 | Onboard a supplier and approve profile changes | Procurement administrator | Partial | [tests/participants.test.ts](../tests/participants.test.ts)
F02 | Run a competitive sourcing event | Sourcing manager | Partial | [tests/platform.test.ts](../tests/platform.test.ts)
F03 | Requisition, approve and amend a purchase | Buyer | Partial | [tests/runtime.test.ts](../tests/runtime.test.ts)
F04 | Partially receive, inspect and return goods | Receiving clerk | Partial | [tests/company-finance.test.ts](../tests/company-finance.test.ts)
F05 | Match supplier bills and resolve exceptions | Accounts payable analyst | Partial | [tests/company-finance.test.ts](../tests/company-finance.test.ts)
F06 | Settle payables and reconcile bank activity | Treasurer | Partial | [tests/company-finance.test.ts](../tests/company-finance.test.ts)
F07 | Submit and correct expenses | Employee | Partial | [tests/expenses.test.ts](../tests/expenses.test.ts)
F08 | Bill a customer and issue credit | Revenue accountant | Partial | [tests/receivables.test.ts](../tests/receivables.test.ts)
F09 | Apply cash and collect overdue invoices | Collections analyst | Partial | [tests/receivables.test.ts](../tests/receivables.test.ts)
F10 | Post and reverse balanced journals | Controller | Partial | [tests/ledger.test.ts](../tests/ledger.test.ts)
F11 | Close and consolidate multiple entities | Group controller | Partial | [tests/company-finance.test.ts](../tests/company-finance.test.ts)
F12 | Recognize revenue over performance periods | Revenue controller | Partial | [tests/receivables.test.ts](../tests/receivables.test.ts)
F13 | Capitalize, depreciate and dispose of equipment | Asset accountant | Partial | [tests/company-finance.test.ts](../tests/company-finance.test.ts)
F14 | Cost and bill project work | Project accountant | Partial | [tests/company-finance.test.ts](../tests/company-finance.test.ts)

### Governance and delivery

ID | Workflow | Reviewer | Coverage | Evidence
--- | --- | --- | --- | ---
G01 | Fund and replan a project portfolio | Portfolio director | Partial | [tests/response.test.ts](../tests/response.test.ts)
G02 | Test controls and close findings | Auditor | Partial | [tests/platform.test.ts](../tests/platform.test.ts)
G03 | Assess a third party and approve an exception | Vendor risk lead | Partial | [tests/platform.test.ts](../tests/platform.test.ts)
G04 | Exercise and recover a business service | Continuity manager | Partial | [tests/response.test.ts](../tests/response.test.ts)
G05 | Coordinate a restricted security response | Incident coordinator | Partial | [tests/platform.test.ts](../tests/platform.test.ts)
G06 | Negotiate and sign a contract | Legal operations | Partial | [tests/platform.test.ts](../tests/platform.test.ts)
G07 | Plan and resolve a sprint | Delivery lead | Partial | [tests/team.test.ts](../tests/team.test.ts)
G08 | Promote a release through protected environments | Release manager | Partial | [tests/guides.test.ts](../tests/guides.test.ts)

### Team collaboration and reporting

ID | Workflow | Reviewer | Coverage | Evidence
--- | --- | --- | --- | ---
T01 | Follow a discussion and control guest access | Channel owner | Partial | [tests/team-browser.mjs](../tests/team-browser.mjs)
T02 | Bring an open backlog onto the board | Channel owner | Partial | [tests/team.test.ts](../tests/team.test.ts)
T03 | Revise a shared page and recover earlier text | Document owner | Partial | [tests/team-shared.ts](../tests/team-shared.ts)
T04 | Model a budget and check a workbook round trip | Budget owner | Partial | [tests/team-browser.mjs](../tests/team-browser.mjs)
T05 | Receive and acknowledge internal mail | Mailbox delegate | Partial | [tests/team-browser.mjs](../tests/team-browser.mjs)
T06 | Reschedule an occurrence and export the calendar | Meeting organizer | Partial | [tests/team-browser.mjs](../tests/team-browser.mjs)
T07 | Sign off a monthly result and present the board | Report owner | Partial | [tests/customer.test.ts](../tests/customer.test.ts)
T08 | Export an authorized copy of team work | Workspace owner | Partial | [tests/team-browser.mjs](../tests/team-browser.mjs)
T09 | Calculate a shared worksheet | Team editor | Partial | [tests/team-browser.mjs](../tests/team-browser.mjs)
T10 | Work in a personal mailbox | Mail administrator | Partial | [tests/mail-browser.ts](../tests/mail-browser.ts)

### Other suites and industry workflows

ID | Workflow | Reviewer | Coverage | Evidence
--- | --- | --- | --- | ---
B01 | Move mail, shared calendars and documents | Workspace administrator | Partial | [tests/company-collaboration.test.ts](../tests/company-collaboration.test.ts)
B02 | Collaborate in persistent team channels | Team lead | Partial | [tests/company-collaboration.test.ts](../tests/company-collaboration.test.ts)
B03 | Reserve, pick, pack and deliver stock | Warehouse manager | Partial | [tests/runtime.test.ts](../tests/runtime.test.ts)
B04 | Plan and execute a manufacturing order | Production planner | Partial | [tests/company-programs.test.ts](../tests/company-programs.test.ts)
B05 | Manage restricted award spending | Grants manager | Partial | [tests/company-programs.test.ts](../tests/company-programs.test.ts)
B06 | Manage applications and enrollment offers | Admissions officer | Partial | [tests/company-programs.test.ts](../tests/company-programs.test.ts)
B07 | Coordinate a restricted care-team handoff | Care coordinator | Partial | [tests/company-programs.test.ts](../tests/company-programs.test.ts)

## Open acceptance work

These checks cover selected paths in the beta. Treat the remaining conditions as proposed tests. See the [roadmap](enterprise/ROADMAP.md) for the next collaboration and migration exercises.

Workflow | Current exercise | Still to verify | Test file
--- | --- | --- | ---
Recurring automations | Review and activate a rule, create qualifying records, verify the linked work and repeat a resolution without duplicating tasks. | Replay representative procedures with concurrent writers and policy changes. Verify failures and recovery against expected outcomes. | [automations.test.ts](../tests/automations.test.ts)
Personal mail | A fictional provider exercises sign-in, inbox, reply and disconnect. A separate loopback check verifies IMAP and SMTP over TLS. | Verify consent, folder mapping, delivery, retention and offboarding with the intended mail service. | [mail-browser.ts](../tests/mail-browser.ts)
Calendar handoff | Review an event and download it from a scheduled record. | Confirm the intended destination received one event and verify consent before a later update. | [workspace-browser.ts](../tests/workspace-browser.ts)
Task reassignment | The Agent suggests a colleague using open work counts. An operator reviews the transfer. | Revoke the proposed assignee’s access between review and execution and recover the outstanding work. | [agent.test.ts](../tests/agent.test.ts)
Developer workspace | Start an expiring local workspace with synthetic records. | Rehearse promotion to a separate installation with independent review and a rollback. | [isolation.test.ts](../tests/isolation.test.ts)
Operational changes | Approve and reverse changes to a small batch of task assignments. | Interrupt a multi-step change and reconcile each completed action before resuming. | [platform.test.ts](../tests/platform.test.ts)
Field visits | A technician can hold an edit offline while the tab stays open. | Close the app during an outage and reconcile an assignment change on a physical device. | [product-browser.ts](../tests/product-browser.ts)
Practice data | A sandbox generates examples from limited incident and task counts. | Verify access, masking, file isolation and expiry for every additional record family in a rehearsal. | [isolation.test.ts](../tests/isolation.test.ts)
Knowledge publication | A reviewed article snapshot can change audience or withdraw entries. | Propagate a source permission change and prove that every former reader loses access. | [platform.test.ts](../tests/platform.test.ts)
Language preferences | Save navigation language and regional date preferences. | Run the same workflow across forms, exports and Agent replies in each supported language. | [agent-retry.ts](../tests/agent-retry.ts)
Account recovery | An enrolled local user exchanges a recovery code for a new sign-in key. | Exercise identity verification, recovery and lockout for each supported account type. | [managed-browser.ts](../tests/managed-browser.ts)
Protected content | Recover a protected note and file and rotate their keys. | Document coverage for ordinary fields, other attachments and backups. Rehearse a restore after rotation. | [workspace-browser.ts](../tests/workspace-browser.ts)
Employment changes | Synchronize a managed roster and end old sessions on an access change. | Connect an authorized directory and reconcile join, move, departure and return with its source records. | [customer.test.ts](../tests/customer.test.ts)
Portfolio access | Separate installations isolate plans and linked records. | Verify business-unit boundaries across lookups, reports and downloads within one installation. | [isolation.test.ts](../tests/isolation.test.ts)
Team collaboration | Two signed-in editors can merge a page conflict and recover a worksheet draft after a competing save. | Recover after a browser restart and test simultaneous changes with a representative team. | [team-shared.ts](../tests/team-shared.ts)
Issue migration | Preview open tasks, link pages and check prerequisite order before retrying a batch. | Reconcile historical permissions, dependencies and completed work against an authorized export. | [team.test.ts](../tests/team.test.ts)
Usage accounting | Count attempts and reported tokens even when a conversation is deleted. | Reconcile missing responses and hosting expenses with actual invoices before billing. | [trials.test.ts](../tests/trials.test.ts)
