// Copy shared by the web and Markdown editions. The final column connects a feature
// to the internal outcome register. A row describes only the behavior available today.
export const editions = {
  core: '0.5',
  managed: 'Managed 0.5',
  preview: 'New in beta',
}
export type Edition = keyof typeof editions
export type Feature = {
  edition: Edition
  name: string
  action: string
  start: string
  route: string
  outcomes: string[]
}
export type Area = {
  id: string
  name: string
  audience: string
  intro: string
  scope: string
  workflows: string
  features: Feature[]
}
function feature(edition: Edition) {
  return (name: string, action: string, start: string, route: string, ids = ''): Feature => ({
    edition,
    name,
    action,
    start,
    route,
    outcomes: ids.split(' ').filter(Boolean),
  })
}
const core = feature('core'),
  managed = feature('managed'),
  preview = feature('preview')
const company = (name: string, action: string, menu: string, key: string, ids: string) =>
  preview(name, action, 'Company workspace → ' + menu, 'company?kind=' + key, ids)
const team = (
  name: string,
  action: string,
  menu: string,
  id: string,
  view: 'feed' | 'board' | 'pages' | 'grid' | 'sheet' | 'reports' | 'inbox' | 'calendar' = 'feed',
) =>
  preview(
    name,
    action,
    'Team space → ' + (view === 'inbox' || view === 'calendar' ? 'Mail & calendar → ' : '') + menu,
    'team?kind=' +
      (view === 'inbox' || view === 'calendar' ? 'mail' : 'channels') +
      (view === 'feed' || view === 'inbox' ? '' : '&view=' + view),
    id,
  )

export const areas: Area[] = [
  {
    id: 'team',
    name: 'Team space',
    audience: 'Teammates, project leads and mailbox delegates',
    intro:
      'Follow a delivery problem from a private discussion to a service task, a shared decision and a monthly review. Start in Dock rollout or open Seattle operations inbox.',
    scope:
      'Use one demo tab for the whole exercise. A managed workspace supports multiple signed-in editors and scheduled reports. Task permissions apply separately. Guests see only the latest content shared with them. Team inbox replies stay internal. The separate Mail demo simulates sending. A dedicated installation can connect a personal mailbox. Calendar files send no invitations.',
    workflows: '',
    features: [
      team(
        'Follow a thread and manage access',
        'Send a message with Enter. Open a thread to reply, react, search or mute. Owners can use People to grant or revoke access. Check that a guest cannot read internal replies.',
        'Discussion',
        'T01',
      ),
      team(
        'Turn a delay into a decision',
        'Create a task with a title safe for the desk. The thread and files stay in the channel. Complete the task on the board, draft a decision and review it before publishing. Optional AI drafting uses a turn.',
        'Discussion → Create task',
        'X06',
      ),
      team(
        'Import a backlog with dependencies',
        'As owner, preview up to 25 open issues from CSV. Check linked pages and prerequisites, import, download the issue map and review again to see matches or conflicts.',
        'Board → Import backlog',
        'T02',
        'board',
      ),
      team(
        'Run a sprint',
        'Start a sprint, add tasks and check progress against the committed scope. Close the sprint to review completed work. The next sprint picks up eligible unfinished tasks.',
        'Board → Start sprint',
        'G07',
        'board',
      ),
      team(
        'Edit a page and recover a revision',
        'Format headings, lists and highlighted text or load Word paragraphs into a draft. Review suggestions, compare conflicting edits and restore an older version as a new revision. Export a Word copy.',
        'Pages',
        'T03',
        'pages',
      ),
      team(
        'Calculate a range in a shared spreadsheet',
        'Paste a table into Sheets. Fill a formula down, undo a change and save. Use JSON for exact cell inputs or CSV for values.',
        'Sheets',
        'T09',
        'grid',
      ),
      team(
        'Check a budget spreadsheet',
        'Paste up to 40 lines of quantities and rates. Amounts calculate automatically on new lines. Try a single-sheet Excel workbook or JSON to keep supported formulas. CSV carries values. Review the draft before saving.',
        'Budget',
        'T04',
        'sheet',
      ),
      preview(
        'Use a personal mailbox',
        'Search, read, reply, attach files and move messages. The demo simulates delivery. A configured company installation can connect to its own IMAP and SMTP server, Gmail or Microsoft 365.',
        'Mail → Inbox',
        'mail',
        'T10',
      ),
      team(
        'Acknowledge and file shared mail',
        'Search a folder, open mail in the reading pane and reply to the team. Compose an internal message or load a plain text .eml draft. Confirm receipt, check acknowledgments, move mail to Archive and download a text copy.',
        'Inbox',
        'T05',
        'inbox',
      ),
      team(
        'Change one weekly meeting',
        'Pick an hour in Week or a day in Month. Schedule an all-day or timed UTC series, change a date and check Agenda and the calendar file.',
        'Calendar',
        'T06',
        'calendar',
      ),
      team(
        'Review a month and present current work',
        'As owner, sign off completed tasks for a UTC month. Compare the saved task list with current work and verify its JSON checksum. Export a separate PowerPoint of the current board and saved budget.',
        'Reports',
        'T07',
        'reports',
      ),
      team(
        'Download a workspace ZIP',
        'Review visible revisions, files, dates and saved budget together. The ZIP checks file contents and limits combined attachments to 25 MB. Keep a separate backup for restore.',
        'Export',
        'T08',
      ),
    ],
  },
  {
    id: 'support',
    name: 'Help desk & employee services',
    audience: 'Employees, service agents and approvers',
    intro:
      'Give employees one place to ask for help, order equipment and follow a request through delivery.',
    scope:
      'A delegation applies to the specified service and person. It does not open the recipient’s other requests. An equipment order creates work for a fulfillment team. A supplier still has to deliver the device.',
    workflows: 'intake_design translation',
    features: [
      core(
        'Report an incident',
        'Describe the problem, follow replies and confirm the fix. Send it back if the issue persists.',
        'My requests',
        'requests',
        'S01',
      ),
      core(
        'Order a laptop',
        'Choose a catalog item for yourself or someone you represent. Withdraw a pending request or follow it through approval and fulfillment.',
        'Service catalog',
        'catalog',
        'S02',
      ),
      core(
        'Hand a conversation to a person',
        'Choose what to share from an Agent conversation. A support team can route the chat by capacity, claim it and keep the case open after chat ends.',
        'Agent → Talk to a person',
        'agent',
        'P09',
      ),
      core(
        'Delegate a task batch',
        'Request independent approval for up to ten task transfers. Run the approved transfer within an hour. If a task changed, review the batch again.',
        'Workflow library → Delegate tasks with approval',
        'guides',
      ),
      core(
        'Keep answers current',
        'Review an article before publication, replace outdated instructions, collect reader feedback and retire content.',
        'Knowledge',
        'knowledge',
        'S04',
      ),
      core(
        'Book a workspace',
        'Reserve a space for yourself or a colleague, check for overlapping bookings and record check-in.',
        'Model library → Reservations',
        'table/reservation',
        'S12',
      ),
      core(
        'Collect service feedback',
        'Invite a rating after eligible work closes. Review response volume and service scores alongside the work.',
        'Service feedback',
        'feedback',
      ),
      preview(
        'Track business-hour deadlines',
        'Set a weekday schedule, time zone and holidays for new incidents. Explain how a hold or a reopened issue changes the remaining time.',
        'Platform studio → Service hours',
        'studio/hours',
        'S03',
      ),
    ],
  },
  {
    id: 'operations',
    name: 'IT operations & assets',
    audience: 'Service owners, IT operations and asset managers',
    intro:
      'Connect a service interruption to the people on call, the customers affected and the equipment behind it.',
    scope:
      'Availability uses recorded outages. Monitoring and inventory checks use supplied readings or snapshots. Live device discovery and automated software reclamation require separate integrations.',
    workflows: 'experience rack cloud_move allocation_pool',
    features: [
      core(
        'Investigate an outage',
        'Compare recorded downtime with the service target. Count overlapping outages once and assign an incident to the on-call responder or escalation contact.',
        'Service response',
        'response',
        'S07',
      ),
      core(
        'Update affected customers',
        'Link cases from different accounts to one investigation. Review the recipients, then post a customer update on each case while keeping internal notes private.',
        'Service response → Customer impact',
        'response',
        'X02',
      ),
      core(
        'Group repeated alerts',
        'Enter monitor readings and group events by source and message key. A repeated critical alert can share one incident until a person resolves it.',
        'Model library → Service monitors',
        'table/monitor',
        'S09',
      ),
      core(
        'Investigate recurring problems',
        'Record the cause and workaround. Link the proposed fix to a change with an implementation window, backout plan and review.',
        'Model library → Problems',
        'table/problem',
        'S05 S06',
      ),
      core(
        'Reconcile devices',
        'Match serial numbers, review which source owns each field and inspect missing devices before accepting a snapshot. Trace dependencies in the service map.',
        'Platform studio → Data & API → Compare inventory snapshot',
        'studio/imports',
        'S08',
      ),
      core(
        'Confirm equipment custody',
        'Ask the holder to confirm possession. A missing-device report gives the asset team a discrepancy to investigate.',
        'My equipment',
        'equipment',
        'S10',
      ),
      core(
        'Review software and hardware costs',
        'Compare purchased and assigned licenses, identify shortfalls, and check hardware approaching warranty expiry.',
        'Operational reports',
        'reviews',
        'S11',
      ),
    ],
  },
  {
    id: 'customer',
    name: 'Customer support & field service',
    audience: 'Customer contacts, support teams, dispatchers and technicians',
    intro: 'Keep the customer informed while the support desk and field team work through the issue.',
    scope:
      'Account-wide case visibility and purchasing authority are separate permissions. Keep the tab open while offline. It holds one unsent action per visit in memory. Reconnect to check and send. Refreshing or signing out clears drafts.',
    workflows: 'product_issue',
    features: [
      core(
        'Handle customer cases',
        'Let a contact report an issue, attach evidence and accept or challenge a proposed solution. Authorized account contacts can also follow colleagues’ cases.',
        'Model library → Customer cases',
        'table/case',
        'C01',
      ),
      core(
        'Verify service coverage',
        'When opening a case, check the linked entitlement against the customer account, status and expiry date.',
        'Model library → Entitlements',
        'table/entitlement',
        'C02',
      ),
      core(
        'Schedule a site visit',
        'Create a work order, select a technician and check for overlapping visits before dispatch.',
        'Model library → Field visits',
        'table/visit',
        'C13',
      ),
      core(
        'Export a scheduled visit',
        'Ask Agent to add an accessible visit number to your calendar. Check the dates and download the event file for manual import.',
        'Agent',
        'agent',
      ),
      core(
        'Finish a visit from the field',
        'Review a travel action, record arrival, hours and parts, and add a completion note. Recheck offline drafts if another person updated the visit.',
        'My field visits',
        'table/visit',
        'C14',
      ),
    ],
  },
  {
    id: 'sales',
    name: 'Sales, marketing & forecasting',
    audience: 'Sellers, sales operations and marketing teams',
    intro:
      'Follow a prospect from the first response to a buyer-approved quote. See which deals changed the forecast.',
    scope:
      'Quotes cover a single product. Forecasts use one reporting currency and one owner per deal. Campaign attribution divides pipeline value among recorded touches. No marketing messages are delivered.',
    workflows: 'product_offer agreement partner outreach connectivity',
    features: [
      core(
        'Review a partner opportunity',
        'Check for a channel conflict and accept a registration before opening the linked opportunity.',
        'Workflow library → Partner registrations',
        'guides/partner',
        'C07',
      ),
      core(
        'Track contact permission',
        'Plan a two-step outreach sequence, log responses and block the next contact when a stop request is recorded.',
        'Workflow library → Engagement sequences',
        'guides/outreach',
        'C08',
      ),
      core(
        'Turn a quote into an order',
        'Submit price, quantity and discount for review. The authorized buyer can accept a valid quote and track the resulting order with its agreed terms.',
        'Model library → Quotes',
        'table/quote',
        'C10 C11',
      ),
      preview(
        'Convert a qualified lead',
        'Create or reuse an account, connect a contact and optionally open a deal in one step. Review email matches before linking one contact to multiple accounts.',
        'Sales pipeline → Leads',
        'revenue',
        'C03 C04',
      ),
      preview(
        'Compare monthly forecasts',
        'Save a snapshot of open deals, compare changes in stage, value, owner and expected close, and review weighted pipeline beside won amounts and seller targets.',
        'Sales pipeline → Forecast',
        'revenue/forecast',
        'C05 C06',
      ),
      company(
        'Attribute campaign influence',
        'Hold out every Nth enrollee, branch on interest or opt-out, and stop touches at conversion. Split each opportunity across distinct campaigns without counting the deal twice.',
        'Campaign influence',
        'campaigns',
        'C09',
      ),
    ],
  },
  {
    id: 'people',
    name: 'Hiring & employee changes',
    audience: 'Recruiters, managers and People Ops',
    intro:
      'Start with an approved position and keep a history of the employee’s assignment as teams change.',
    scope:
      'Hiring uses internal accounts and fictional applicants. External sourcing, identity provisioning, equipment reservation and vendor access removal still need coordination outside the hiring flow.',
    workflows: 'growth',
    features: [
      core(
        'Handle a private HR question',
        'Record who requested help and whom the request concerns. People Ops can reply to the requester without sharing the case with the subject automatically.',
        'Model library → HR cases',
        'table/hr_case',
        'H01',
      ),
      core(
        'Coordinate onboarding and departures',
        'Run document, equipment and workplace tasks in parallel before orientation. Track departure tasks in a separate journey and manage directory access independently.',
        'Employee onboarding',
        'app/first-day',
        'H05',
      ),
      preview(
        'Approve headcount and hire',
        'Have a manager review a position, collect internal applications and schedule interviews. Replace an offer when terms change. Only the latest offer can be accepted.',
        'People & leave → Hiring',
        'staffing/hiring',
        'H03 H04',
      ),
      preview(
        'Start a hire once',
        'Start an accepted candidate on the agreed date. Create a single worker assignment and a private onboarding journey with three tasks together.',
        'People & leave → Hiring',
        'staffing/hiring',
        'X03',
      ),
      preview(
        'Estimate staffing costs',
        'Compare approved salary ceilings and committed pay. Estimate calendar-year costs for filled seats and vacancies using planned starts.',
        'People & leave → Hiring',
        'staffing/hiring',
        'H14',
      ),
      preview(
        'Transfer an employee',
        'Reserve a destination position and collect decisions from both managers. Recheck open tasks and deals before handing them to a successor. Keep dated assignments and reroute leave review.',
        'People & leave → Transfers',
        'staffing/moves',
        'H02 X01',
      ),
      company(
        'Convert a contractor',
        'Reserve a position for the existing identity. Require manager approval and a recorded receipt for vendor access removal before starting employment.',
        'Contractor conversion',
        'conversion',
        'H06',
      ),
      core(
        'Track learning',
        'Publish lessons and announcements to a selected audience. See acknowledgments for the current revision and follow up on skill gaps.',
        'Learning and updates',
        'learn',
        'H12',
      ),
      company(
        'Review performance',
        'Collect the manager’s assessment, calibrate the rating and release it to the worker. Keep potential successors visible only to authorized People Ops reviewers.',
        'Calibration and succession',
        'talent',
        'H13',
      ),
    ],
  },
  {
    id: 'workforce',
    name: 'Time, benefits & pay',
    audience: 'Workers, managers, benefits administrators and payroll reviewers',
    intro:
      'Give employees a way to report changes and give reviewers a way to trace how those changes affect pay.',
    scope:
      'The hourly USD pay example uses fictional inputs and supplied comparison results. It excludes statutory tax calculations, filings, bank delivery and carrier exchange. Leave uses fixed allowances and whole weekdays.',
    workflows: '',
    features: [
      preview(
        'Request leave',
        'Check an annual allowance, exclude configured holidays and reserve days during manager review. Withdraw future leave when plans change.',
        'People & leave',
        'staffing',
        'H07',
      ),
      preview(
        'Cover a shift',
        'Schedule a qualified worker. On a proposed swap, recheck skills, overlapping shifts and reserved leave before accepting a replacement.',
        'People & leave → Shifts & time',
        'staffing/time',
        'H09',
      ),
      preview(
        'Correct approved time',
        'Submit completed intervals and breaks in UTC. A manager reviews corrections separately. A later monthly export includes the change and preserves earlier batches.',
        'People & leave → Shifts & time',
        'staffing/time',
        'H08',
      ),
      company(
        'Change benefit elections',
        'Record an eligibility event and dependent reference, then review a simulated carrier response. Reverse an incorrect deduction input while keeping its history.',
        'Benefit elections',
        'benefits',
        'H10',
      ),
      company(
        'Allocate merit and bonuses',
        'Prorate merit by days of service, enforce a USD budget, send exceptions to an independent reviewer and publish individual statements.',
        'Merit and bonuses',
        'awards',
        'H11',
      ),
      company(
        'Compare payroll results',
        'Check wages, bonus, deductions and net pay separately against a supplied result. Hold a mismatch before it reaches the ledger. Record settlement evidence after controller review.',
        'Pay reconciliation',
        'pay',
        'H15',
      ),
      company(
        'Correct a prior payment',
        'Identify affected months after a rate change, calculate the remaining difference and reconcile a linked reversal against the year’s total.',
        'Pay reconciliation',
        'pay',
        'H16',
      ),
    ],
  },

  {
    id: 'supply',
    name: 'Purchasing, expenses & inventory',
    audience: 'Procurement, suppliers, stockroom teams and accounts payable',
    intro:
      'Take a request from supplier selection through purchasing, then check what arrived against what was billed.',
    scope:
      'The purchasing example covers one product and one stock balance. It excludes competitive bidding, warehouse pick and pack, price tolerances and returns after payment. Payment reviews never send funds. Card and bank feeds are separate.',
    workflows: '',
    features: [
      core(
        'Maintain supplier records',
        'Record a supplier profile. Review proposed contact changes against the version the supplier saw before accepting an update.',
        'Model library → Suppliers',
        'table/supplier',
        'F01',
      ),
      core(
        'Source a purchase',
        'Record the budget and proposed supplier. Move a sourcing request into a purchase or contract for review.',
        'Model library → Sourcing requests',
        'table/sourcing',
        'F02',
      ),
      core(
        'Review a requisition',
        'Check the requested product and cost before approval. Follow the order to receipt and a stock update.',
        'Needs attention',
        'attention',
        'F03',
      ),
      core(
        'Check a supplier invoice',
        'Check the supplier and total against the received order. A second invoice cannot be marked Paid for the same order. Paid records a completed review. It does not transfer money.',
        'Model library → Invoices',
        'table/invoice',
      ),
      core(
        'Trace stock changes',
        'Compare the current balance with receipts and adjustments. Review the reason for each movement.',
        'Model library → Stockrooms',
        'table/stock',
        'B03',
      ),
      company(
        'Match deliveries to invoices',
        'Inspect partial deliveries and record rejected serial numbers. Return unbilled units. Match several exact-price invoices against the accepted quantity still available.',
        'Partial receiving',
        'receiving',
        'F04 F05 X05',
      ),
      company(
        'Reconcile a supplier payment',
        'Separate batch preparation from release. Check the status after a simulated timeout, retry a rejection and link the settlement reference to a clearing entry.',
        'Payment reconciliation',
        'payments',
        'F06',
      ),
      preview(
        'Submit a split expense',
        'Split a card charge or out-of-pocket purchase into personal and business amounts. Correct returned claims and check for duplicate evidence before posting.',
        'People & leave → Expenses',
        'staffing/expenses',
        'F07',
      ),
    ],
  },
  {
    id: 'finance',
    name: 'Billing, accounting & subscriptions',
    audience: 'Controllers, revenue accountants, project leads and collections teams',
    intro:
      'Distinguish what a customer agreed to buy, what they owe, what they paid and how much service has been delivered.',
    scope:
      'Local books have a fixed chart and one supported currency each. Agreement references and exchange rates are entered manually. Tax, paid refunds, daily proration, entitlement provisioning and statutory reporting are outside these examples.',
    workflows: 'dispute dispute_appeal',
    features: [
      company(
        'Manage a subscription sale',
        'Link an accepted quote and order to a full-month service schedule. Review added seats, eligible future reductions and renewals against the agreed rate.',
        'Sales order subscriptions',
        'contracts',
        'X04 C12',
      ),
      preview(
        'Bill a customer and apply cash',
        'Post invoices and credits. Split receipts across one customer’s open invoices. Compare month-end aging and unapplied cash with the ledger.',
        'General ledger',
        'ledger',
        'F08 F09',
      ),
      preview(
        'Recognize monthly revenue',
        'Calculate the earned share of a service schedule and the remaining deferred balance. Carry rounding across months and submit the entry for independent review.',
        'General ledger',
        'ledger',
        'F12',
      ),
      preview(
        'Close a set of books',
        'Balance debits and credits, require a second person to post and compare the trial balance before locking a period. Correct a mistake with a linked reversal.',
        'General ledger',
        'ledger',
        'F10',
      ),
      company(
        'Consolidate closed books',
        'Translate balances into USD at supplied rates. Review paired eliminations, lock the group and retain prior snapshots if the group is reopened.',
        'Group consolidation',
        'group',
        'F11',
      ),
      company(
        'Track equipment value',
        'Capitalize hardware in a USD book, post monthly straight-line depreciation, move costs between centers and record disposal or a reversal.',
        'Fixed assets',
        'equipment',
        'F13',
      ),
      company(
        'Bill project time',
        'Apply dated rates and a fee cap to approved time. Review utilization and margin. Turn corrections into invoice or credit proposals for unpaid, unearned work.',
        'Project billing',
        'projects',
        'F14',
      ),
    ],
  },
  {
    id: 'delivery',
    name: 'Portfolio planning & delivery',
    audience: 'Portfolio managers, product teams and release coordinators',
    intro: 'Compare investment choices, fund projects and record what needs to happen before a release.',
    scope:
      'Planning compares annual USD scenarios. Sprint labels and promotion records support coordination. Teams still run their own deployment pipelines and rollback procedures.',
    workflows: 'promotion pipeline automation',
    features: [
      core(
        'Choose a portfolio',
        'Compare demand against an annual budget. Recheck proposals when inputs change. Create linked projects from funding decisions and export an editable slide deck.',
        'Portfolio planning',
        'planning',
        'G01',
      ),
      core(
        'Review operating costs',
        'Group applications by proposed disposition and annual cost. Review cloud spend and compare verified emissions readings across years.',
        'Operational reports',
        'reviews',
      ),
      core(
        'Estimate a story',
        'Give a story a point estimate and a sprint label. Record acceptance criteria for the people reviewing the work.',
        'Model library → Stories',
        'table/story',
      ),
      core(
        'Review a release',
        'Record the checks and rollback reference for a promotion. Keep the operator’s handoff with the release record.',
        'Workflow library → Release promotions',
        'guides/promotion',
        'G08',
      ),
    ],
  },
  {
    id: 'governance',
    name: 'Risk, security & legal',
    audience: 'Assurance teams, security responders, service owners and counsel',
    intro:
      'Give each reviewer the evidence for a decision and keep sensitive work with the people responsible for it.',
    scope:
      'Teams supply assessments, exercise results and findings. These workflows do not run scanners, certify compliance, perform disaster recovery or execute electronic signatures.',
    workflows:
      'ai_review regulation exposure evidence authorization disruption assessment classification perimeter image_finding intelligence',
    features: [
      core(
        'Follow up a failed control',
        'Open an issue from a failed check and request supporting evidence for an asset. Record the review alongside the evidence.',
        'Model library → Controls',
        'table/control',
        'G02',
      ),
      core(
        'Review a third party',
        'Capture the vendor questionnaire and score for the reviewer handling the assessment.',
        'Model library → Third-party assessments',
        'table/vendor',
        'G03',
      ),
      core(
        'Test a recovery plan',
        'Compare recorded exercise results with the service’s recovery targets. Raise a risk for a missed target.',
        'Service response → Recovery exercises',
        'response',
        'G04',
      ),
      core(
        'Coordinate a restricted response',
        'Record an incident in a restricted queue and assign investigation and response tasks to authorized staff.',
        'Model library → Security incidents',
        'table/security',
        'G05',
      ),
      core(
        'Manage a legal review',
        'Keep a matter private, route a contract through review and record its signing status.',
        'Contract review',
        'app/contracts',
        'G06',
      ),
    ],
  },
  {
    id: 'programs',
    name: 'Manufacturing & specialized programs',
    audience: 'Plant teams, grant administrators, admissions staff and coordinators',
    intro: 'Practice decisions where the history of a material, budget, offer or authorization matters.',
    scope:
      'The examples use a single-level bill of materials, internal applicants and fictional program records. They exclude capacity planning, sponsor reporting, transcript checks and clinical use. Never enter patient information.',
    workflows: 'care manufacturing ot retail telecom plant circuit_test store_plan',
    features: [
      company(
        'Trace a batch of finished goods',
        'Check component shortages, receive lots and consume older stock first. Record scrap and trace a suspect component to the finished kits that need quarantine.',
        'Manufacturing orders',
        'production',
        'B04',
      ),
      company(
        'Manage a restricted award',
        'Allocate eligible posted expenses across sponsors. Check dates, purpose and remaining budget. Have another controller review increases and reconcile receipts before closeout.',
        'Restricted awards',
        'grants',
        'B05',
      ),
      company(
        'Offer a limited place',
        'Record application materials by reference. Let a person decide eligibility, promote a waiting applicant when a place opens and record deferrals.',
        'Admissions and offers',
        'admissions',
        'B06',
      ),
      company(
        'Transfer a follow-up',
        'Have the participant authorize each coordinator. Retain receipt references and remove the former coordinator’s access on transfer or revocation.',
        'Administrative handoffs',
        'handoff',
        'B07',
      ),
    ],
  },
  {
    id: 'platform',
    name: 'Agent, apps & access',
    audience: 'All users, workflow designers, analysts and administrators',
    intro:
      'Start with a question, inspect a proposed change and keep the decision with someone authorized to make it.',
    scope:
      'The public and portable demos use local commands. Public demo admins can also watch four recorded AI examples without sending any data to a provider. Company installations start with local commands. Live AI uses a separate provider configuration. OpenAI requests can include conversation and record context. Clear the OpenAI checkbox for local commands. An Agent specialist inherits the user’s access limits. Access rules and independent review apply to specific records and actions.',
    workflows: '',
    features: [
      preview(
        'Switch roles in the public demo',
        'Start as admin, impersonate a requester, return to admin and try a service agent in the same tab. Reload to reset the fictional company. In the portable app use the profile menu.',
        'All work → Impersonate user',
        'work',
        'P10',
      ),
      managed(
        'Request a company instance',
        'Submit your company name, preferred address, work email and purpose for personal review. After approval your team signs in with passkeys at its own company address. The public demo opens without an account.',
        'Request an instance',
        '/request',
        'P11',
      ),
      managed(
        'Review company hosting requests',
        'The hosting owner signs in with an email and passkey, verifies the requester and costs, approves or declines, and tracks deployment, handoff, backups and monthly expenses. Customer administrators only manage their own installation.',
        'Hosting guide',
        'hosting',
      ),
      preview(
        'Estimate monthly installation costs',
        'Choose a UTC month, enter hosting, storage and model rates and download the JSON estimate. Check missing usage before reconciling costs. Deleting a conversation leaves the monthly totals intact.',
        'Agent studio → Monthly costs',
        'specialists',
        'P12',
      ),
      preview(
        'Run a rule when work changes',
        'Describe a rule or use a form. Compare examples, then have an administrator test and activate it. Incidents, onboarding, purchase orders and invoices can start follow-up work without another prompt.',
        'Automations → Build',
        'automations',
        'P13',
      ),
      core(
        'Find today’s work',
        'See assignments, decisions and requests waiting for your reply. Staff can also check team priorities.',
        'Agent',
        'agent',
      ),
      core(
        'Check an Agent proposal',
        'In the public demo, choose Watch AI demos to see a workflow proposal or an unsent reply. Playback changes nothing. For your own proposals, Galactique rechecks permissions and record versions at confirmation. Required approvals stay with a person.',
        'Agent',
        'agent',
        'P05',
      ),
      core(
        'Set up a specialist',
        'Select a team’s subject area and read-only tools. Disable or revise a specialist to invalidate its outstanding proposals.',
        'Agent studio',
        'specialists',
      ),
      core(
        'Review Agent activity',
        'Check conversation and proposal outcomes by specialist version. Estimate token costs using the rates you supply.',
        'Agent studio → Activity',
        'specialists',
      ),
      core(
        'Automate a follow-up',
        'Start a flow when a record changes or passes a service deadline. Check a field value, apply a decision table or create a related task.',
        'Platform studio → Flows',
        'studio/flows',
      ),
      core(
        'Build an application',
        'Combine existing models and views, or define a new model in Platform studio. Arrange parallel and dependent tasks, test a run and publish a version. Existing runs keep their original steps.',
        'All applications',
        'apps',
        'P03',
      ),
      core(
        'Test an application before launch',
        'Test launch checks the first steps, then rolls them back. Later decisions still need review. Pause a published run or retry a blocked step.',
        'All applications',
        'apps',
      ),
      core(
        'Move a configuration',
        'Export custom models and flows as JSON. Check definitions for conflicts before installing them in another workspace. Records, accounts and files stay behind.',
        'Platform studio → Export configuration',
        'studio',
      ),
      core(
        'Protect a staff note',
        'Save a protected note with an optional file up to 512 KiB. Keep the two keys separately. Losing both prevents recovery. Ordinary attachments are outside this feature.',
        'Staff record → Protected',
        'library',
      ),
      core(
        'Trace a related issue',
        'Follow visible records up to two links away. Review similar closed incidents and cases before choosing the team to handle a new issue.',
        'Staff record → Connections',
        'library',
      ),
      core(
        'Connect a reporting client',
        'Preview a read-only search or inspect the reporting API. MCP clients can discover permitted record types, list supported events and preview a rule without activating it.',
        'MCP tools',
        'tools',
      ),
      core(
        'Review work patterns',
        'Check reports and analyze visible records for patterns in volume and transitions. Use the permitted read-only tools to inspect underlying work.',
        'Work insights',
        'analysis',
        'P08',
      ),
      managed(
        'Manage directory access',
        'At your company address, invite team members, assign duties, reset passkeys or suspend access. Try different roles in the anonymous demo with Impersonate user. Reload to start fresh.',
        'Users',
        'users',
        'P01',
      ),
      managed(
        'Pause external AI requests',
        'An administrator can pause new OpenAI requests and block confirmation of pending OpenAI proposals. Existing requests may finish. Built-in Agent commands remain available.',
        'Platform studio → Server & AI',
        'studio/operations',
      ),
      core(
        'Explain who can see a record',
        'Look up a person and a record. Inspect eligible fields, actions and approval access. The inspection is logged.',

        'Access analyzer',
        'access-review',
        'P02',
      ),
      managed(
        'Require an independent review',
        'Limit a decision to a designated reviewer or delegate. Supported approval gates exclude requesters, creators and contributors.',
        'Approvals',
        'approvals',
        'P04',
      ),
      preview(
        'Find company follow-ups',
        'Review the decisions waiting for you. Preview a material receipt or an internal application in Agent, then confirm or use the equivalent form.',
        'Company workspace → Reviews and follow-ups',
        'company',
      ),
    ],
  },
  {
    id: 'migration',
    name: 'Archives & migration',
    audience: 'Team leads, workspace owners and migration administrators',
    intro:
      'Bring a sample of existing work into an isolated workspace and verify who can still see it, what changed and what a retry would do.',
    scope:
      'Review imported archives in Company workspace and continue the discussion in Team space. Mail stays internal. External federation and enforceable retention remain open. Incident rehearsal changes isolated copies only. Live synchronization and production cutover are unverified.',
    workflows: '',
    features: [
      company(
        'Rebuild a shared workspace',
        'Import mail, weekly meetings with exceptions and document versions. Check delegated access after a rename. Create a task with a separate title while keeping the source files in the folder.',
        'Mailbox, calendar and files',
        'mail',
        'B01',
      ),
      company(
        'Review a channel archive',
        'Preserve message revisions and attachments. Turn a message into a follow-up task without copying its contents. Restrict internal guests to currently shared content. Check access again on search and download after expiry or revocation.',
        'Team channels',
        'channels',
        'B02',
      ),
      core(
        'Share a knowledge collection',
        'Preview a snapshot of up to 50 articles and review the intended audience. An administrator publishes the collection and replaces it when content or permissions change.',
        'Learning and updates → Sync external articles',
        'learn',
      ),
      core(
        'Follow record changes',
        'Subscribe to future revisions of selected records. A separate client retrieves and acknowledges batches through the API. Review failed deliveries and replay them. Clients must handle duplicates.',
        'Platform studio → Integrations',
        'studio/deliveries',
      ),
      preview(
        'Map a first CSV import',
        'Download a template for an eligible workflow. Map columns and preview up to 100 rows. Confirm the batch together and recognize identical rows on retry. Imports create starting records only.',
        'Company workspace → Import CSV',
        'company',
      ),
      preview(
        'Rehearse an incident import',
        'Check field mappings, source versions, authors and attachment bytes. Resume staging at a verified page and compare what different roles can read.',
        'Platform studio → Migration and Staging',
        'studio/migration',
        'P06',
      ),
      preview(
        'Practice switching back',
        'Replay ordered incident changes between two copies. Check merged identities, deletions and duplicate deliveries before switching the active writer back.',
        'Platform studio → Staging',
        'studio/staging',
        'P07',
      ),
    ],
  },
]

// Also index the names teams are likely to search for.
export const terms: Record<string, string> = {
  team: 'collaboration channels messaging chat wiki project management documents office reports analytics',
  support: 'ITSM helpdesk ticket tickets IT service management SLA service level',
  operations: 'ITOM ITAM ITSM CMDB asset management hardware software licenses incident SLO',
  customer: 'CSM FSM customer service field service dispatch',
  sales: 'CRM marketing automation CPQ sales management revenue pipeline',
  people: 'HCM HRIS HR human resources recruiting ATS talent onboarding offboarding',
  workforce: 'HCM HRIS HR workforce management payroll compensation time tracking',
  supply: 'ERP procurement supply chain procurement AP procure to pay source to pay inventory',
  finance: 'ERP financial management accounting AR GL quote to cash revenue recognition',
  delivery: 'PPM SPM agile project management software development DevOps',
  governance: 'GRC legal contracts resilience risk management business continuity',
  programs: 'production education healthcare nonprofit higher education public sector',
  platform: 'AI assistant no code low code RBAC identity permissions analytics automation',
  migration: 'data migration ETL collaboration email calendar documents import export',
}
export const examples = [
  {
    area: 'team',
    edition: 'preview',
    tab: 'Team delivery',
    title: 'A late truck, a clear decision',
    text: 'A coordinator reports a delay in Dock rollout. The service desk gets a task called “Confirm delivery date” while the private thread stays with the team. Once the task is complete, a lead publishes a decision and checks the monthly report.',
    image: '../enterprise/team-board.png',
    alt: 'Dock rollout board with two new tasks, two in progress and four completed.',
    path: 'enterprise/TEAM.md#from-a-delivery-delay-to-a-monthly-report',
  },
  {
    area: 'operations',
    edition: 'core',
    tab: 'Service interruption',
    title: 'One outage, two customer updates',
    text: 'Two customers report a sign-in failure. The service owner checks recorded downtime and assigns a responder. Support links both cases to one investigation and checks the recipients before posting. Each customer sees the update on their own case. The internal diagnosis stays with the team.',
    image: '../response.png',
    alt: 'Service response shows logged downtime against a target for Customer sign-in.',
    path: 'WORKFLOWS.md#respond-to-an-interruption',
  },
  {
    area: 'sales',
    edition: 'preview',
    tab: 'Sales handoff',
    title: 'A new owner for the same deal',
    text: 'Jordan changes teams. Both managers approve the transfer, then an administrator rechecks the open work. June takes over a $48,500 opportunity. At 60% probability, the team still has $29,100 in weighted pipeline. Compare the forecast with the saved snapshot to see where the deal moved.',
    image: 'forecast.png',
    alt: 'Sales pipeline with seller targets and the forecast before a handoff.',
    path: 'enterprise/PRACTICE.md#1-change-teams-without-losing-the-sale',
  },
  {
    area: 'programs',
    edition: 'preview',
    tab: 'Material trace',
    title: 'Which kits used that lot?',
    text: 'Five kits need ten clips. The team has eight. Ada receives four more, then records five good kits and one scrapped unit. When a component lot comes under review, Alex traces it to all five finished kits and puts them in quarantine. Available output drops to zero.',
    image: 'production.png',
    alt: 'Manufacturing order DOCK-1 with cartons, clips and a shortage of two clips.',
    path: 'enterprise/COMPANY.md#follow-one-order-across-roles',
  },
] as const
export const availability = {
  core: 'Features in the 0.5 release. The screens you see depend on your role, deployment and configuration.',
  managed:
    'Use a signed-in workspace with the appropriate permissions. Anyone can request an instance. The hosting owner verifies the request before setup. Company administrators manage internal accounts.',
  preview:
    'These workflows are on the hosted beta and in the portable build. In the public demo, choose Impersonate user to switch roles in the same tab. Reloading resets the demo. The portable demo includes one-click role switching.',
}
export const summary =
  'Galactique is an open-source platform for service requests, approvals and team workflows. Ask Agent what needs attention or turn a discussion into a task, a decision and a report.'
export const limits =
  'Use fictional data in the beta and portable demo. Each outcome has partial coverage. Customer acceptance requires a separate review.'

// Prompts are examples for the general Agent. Record IDs, dates and book codes are illustrative.
export const prompts: Record<string, string> = {
  'Order a laptop': 'Request a laptop refresh',
  'Find today’s work': 'What should I work on today?',
  'Handle customer cases': 'Show open cases',
  'Track business-hour deadlines': 'Explain service clock for INC1010001',
  'Investigate an outage': 'Check service health',
  'Approve headcount and hire': 'Show hiring pipeline',
  'Correct approved time': 'Review time approvals',
  'Compare monthly forecasts': 'Show sales forecast 2027-02',
  'Submit a split expense': 'Show my expenses',
  'Close a set of books': 'Show trial balance for WEST',
  'Bill a customer and apply cash': 'Show receivables for WEST',
  'Manage a subscription sale': 'Show subscriptions for WEST',
  'Find company follow-ups': 'Show my company work',
  'Trace a batch of finished goods': 'Company receive DOCK-1 CLIP CLIP-2 4',
  'Practice switching back': 'Review incident cutover',
}
