import { productOrigin } from '../shared/brand.ts'
import { partial, consolidated, excluded, dependencies, targets } from './scope.ts'
import { guides } from '../shared/guides.ts'
import { readFileSync, writeFileSync } from 'node:fs'
import { builtins } from '../shared/apps.ts'
import { base, areas } from '../shared/catalog.ts'
const refs: [number, string, string][] = JSON.parse(readFileSync('docs/brazil.json', 'utf8'))
// Stable IDs refer to our saved release-index snapshot, not to release numbers.
const implemented: Record<number, string> = {
  122: 'Review disputed and original amounts, reconcile credits and open an appeal against a closed decision. Network settlement remains external.',
  126: 'Collect synthetic transaction and evidence references and require late explanations. No card processing or issuer integration.',
  127: 'Restrict cases by role and team, record customer and account references and block duplicate account and transaction pairs. Customer ownership is not checked against a bank.',
  132: 'Check model revision, owner, score against target, linked control and reassessment date. Operators supply the evaluation results.',
  139: 'Link a policy and control to an obligation, owner and evidence. Require a response to late implementation. No incoming regulatory feed.',
  142: 'Schedule a nonclinical service with a named assignee, detect room conflicts and document delays. No patient records or clinical routing.',
  179: 'Validate the warranty period, duplicate failures, serial match and inspection result. No manufacturer system connection.',
  183: 'Check overlapping maintenance windows by equipment or plant and line. Require site authorization and return-to-service evidence. No machine control.',
  196: 'Track dated store checks, counts and rechecks for misses. No bulk checklist distribution across stores.',
  217: 'Check active duplicates for the same item and advisory, time-limit deferrals and require resolution evidence. No scanner connection.',
  283: 'Check account, circuit, capacity and service activation. Interrupted activations require a linked restored outage. No carrier provisioning.',
  37: 'Team publication and revocation, retained activity by specialist revision and model usage. No enterprise model registry',
  39: 'Publish versioned team specialists with starter prompts, instructions and narrower lookup and proposal permissions',
  60: 'Approver-only decision summaries, validation and independence checks, recent comparison counts and optional agent lookup. No automatic decision',
  80: 'Retained turn usage and token cost estimates using operator-supplied rates. No provider billing reconciliation',
  85: 'Agent summarizes reported cloud budgets, spend and overruns. No automatic usage ingestion or remediation',
  86: 'Agent flags expired and upcoming hardware warranties from open records. No device discovery',
  88: 'Agent flags seat shortfalls, unassigned seats and renewals from recorded counts. No installation matching or automated reclamation',
  89: 'Scoped customer and employee conversations and an editable handoff to a support queue',
  90: 'Agent assistance for record questions and proposed tasks with a reviewed handoff. No vendor integration or translation',
  91: 'Persistent support queues with pickup, replies, return to queue, conversation closure and feedback',
  100: 'Customer support availability, capacity routing, response time and rating summaries. No forecasting',
  101: 'Annual application cost by disposition and a reviewed path to a linked draft demand. No enterprise architecture repository',
  134: 'Recovery exercises on approved continuity plans, measured recovery time and data loss, risk follow-up for missed objectives',
  154: 'Service availability and downtime budget from overlapping logged outages. No automatic monitoring or consumption alerts',
  174: '24-hour shift coverage, gap and conflict display, primary assignment and named escalation. No paging service',
  178: 'Service desk chat capacity, assignment, feedback and first response summaries. No staffing forecast',
  182: 'Compare annual site energy and reported emissions using verified readings, with duplicate and omission checks. No factor library',
  239: 'Administrator explanation of user and record access, participant paths, field policy and approval eligibility',
  248: 'Administrators can export filtered sign-in and account events as JSON. No scheduled delivery or external log destination',
  267: 'Compare demand scenarios and commit a budgeted alternative to linked projects after review',
  272: 'Plan a year of approved demand against an active goal with cost and expected benefit estimates. No multiyear roadmap',
  275: 'Link customer cases to a common internal investigation and review selected recipients before posting a public update',
  35: 'Role-aware agent with scoped lookups, preview, explicit review, audit and local commands',
  36: 'Server and AI panel with turn counts, activity and pause control. No model lifecycle management',
  55: 'Agent can propose versioned apps using existing models. No coding or infrastructure automation',
  48: 'Paged and scoped reads, optimistic writes, atomic imports and idempotent intake',
  49: 'Application designer with views and steps, model editor and routing flows',
  51: 'Administrator and scoped developer publishing, version history and restore by republishing. No review board',
  52: 'Composable applications, reusable models and validated dependencies',
  58: 'Application designer with source selection and step dependencies',
  59: 'Local intake and pull feeds with acknowledgements and replay. No vendor spokes',
  69: 'Model definitions, flow authoring and separate application manifests',
  70: 'Revision feeds with leased claims and retries. No broker connection',
  71: 'Create custom record types with references and validation',
  72: 'Routing and breach triggers plus configurable playbook steps',
  73: 'Exact-match rules for team and priority in the flow editor',
  74: 'Sequential operations with one equality condition. No subflows',
  76: 'Parallel actions, prerequisites, milestones, linked records, delays, reminders and recovery',
  79: 'Asset assignments, stock movements and receipt posting',
  82: 'Cloud budget variance and overspend review',
  83: 'Upcoming equipment service can open a work order with the site prefilled',
  84: 'Track hardware in use, ask the named holder to confirm possession and review missing devices. No device discovery or physical scanning',
  87: 'Seat arithmetic, over-assignment review and renewal follow-ups',
  92: 'Linked orders, procurement and invoices',
  93: 'Contact and account support, consumer cases and entitlement checks',
  94: 'Dedicated support queues, account binding, case assignment and public communications',
  95: 'Customer replies, proposed solutions, acceptance, further work and entitlement validation',
  96: 'Account references and entitlement records',
  98: 'Separate consumer, contact and account portals with scoped agent tools. No omnichannel routing',
  102: 'Employee requests, HR workflows and space scheduling',
  103: 'Contract review playbook to activation with renewal reminders in the review queue',
  104: 'Agreement dates, activation and linked legal review',
  107: 'Separate case recipient and subject, authorized inquiries, HR queues and onboarding tasks',
  108: 'HR cases, comments and general knowledge publication',
  112: 'Restricted legal intake, review playbook and linked agreement',
  113: 'Contract activation milestone and upcoming renewal review',
  114: 'Offer an optional rating after service completion and report scores and topics by service. No survey designer or campaigns',
  115: 'Personal service center on staff accounts, service-specific delegation and request tracking',
  116: 'Bookings on behalf of an occupant, check-in, release, HR, legal and safety intake',
  121: 'Dispatch queue and appointment conflicts, assigned mobile visits, travel, arrival, time and parts',
  130: 'Risk scoring, approvals and failed control follow-up',
  131: 'Impact times likelihood and high-risk review with linked remediation',
  133: 'Audit lifecycle and evidence collection playbook',
  135: 'Controls, evidence and issues',
  138: 'Restricted privacy intake, decision, deadline review and issue creation',
  141: 'High-risk supplier review and linked issues',
  144: 'Facility service deadlines for the operations team',
  146: 'Event grouping, alerts and configuration relationships',
  151: 'Threshold readings, message correlation, critical escalation and event recovery',
  152: 'Shared operations queue and related records',
  155: 'Accept latency measurements and raise alerts. No probe runner',
  157: 'Expiry review and draft change creation with CI reference',
  163: 'Manually maintained dependency graph with transitive impact',
  165: 'Incident, problem, change and request lifecycles',
  167: 'Normal, standard and emergency paths, approvals and schedule conflicts',
  169: 'Demand, implementation, change and release playbook',
  171: 'Calculated priority, holds, resolution and reopening',
  175: 'Incident state transitions and time in each state',
  176: 'Request, item and fulfillment task rollup',
  177: 'Save a filtered queue with its requester, layout and sort order. Bulk assignment, journal, open overdue work and historical breaches',
  188: 'Live KPIs, drill-down and reports',
  190: 'Report builder with dimensions and export',
  191: 'Time series and completion time metrics',
  193: 'Aggregated transitions from saved revisions with drill-through',
  195: 'Service request lifecycle with commitment review',
  197: 'Quote to order and opportunity status rollup',
  199: 'Account and opportunity relationships',
  201: 'Named customer buyer reviews released quotes, accepts or declines and tracks sales orders',
  202: 'Basic entitlement checks when opening a case',
  204: 'Weighted pipeline and win on quote acceptance',
  205: 'One order per accepted quote, amount copied from quote',
  207: 'Single line price, quantity and discount',
  211: 'Internal review, distinct customer acceptance and one order with locked terms',
  212: 'Restricted incident response lifecycle and linked response tasks',
  215: 'Restricted incident review and linked access review playbook',
  218: 'Account provisioning, permission previews, assignment transfers, session history, scoped approvals, delegated intake and external identities',
  225: 'In-app activity feed with read marker',
  226: 'Shared schema registry, revisions and record APIs',
  229: 'Indexed full-text and prefix search with PostgreSQL',
  230: 'Common lifecycle, references, knowledge and catalog',
  231: 'Serial match, per-field precedence, stale updates and impact traversal',
  232: 'Review, publication, retirement, search and reader feedback',
  234: 'Nine services, delegated ordering, approval and fulfillment with the beneficiary preserved',
  240: 'Membership, additive duties, team, record relationships, approval independence and session revocation',
  241: 'Per-account credentials, expiring sessions or introspection behind an external sign-in gateway',
  243: 'Customer deployment uses one database per installation. No delegated hierarchy',
  250: 'Responsive dashboard, records, board and schedule',
  251: 'Saved filters, favorites and dynamic forms',
  253: 'Employee, business contact, consumer and supplier portals with participant-specific actions',
  254: 'Purchasing, receipts, automatically populated invoice drafts and matching',
  255: 'Supplier confirmation, receipt-gated invoicing, matching, duplicate prevention and independent review',
  256: 'PO approval, receipt milestone and stockroom posting',
  257: 'Sourcing lifecycle with approval and purchase follow-up',
  258: 'Supplier company profile, proposed contact changes, purchasing review and stale update checks. No supplier onboarding orchestration',
  259: 'Demand gate, projects and resource calculations',
  260: 'Shared queues, boards and assignments',
  264: 'Target and actual progress calculation',
  265: 'Goal progress and project references',
  268: 'Project tasks, completion gate, budget review and follow-ups',
  269: 'Project record, linked work, board and schedule',
  271: 'Hours times rate, dated plans and approval',
  273: 'Entered project budget and spend variance',
  274: 'Telecom order and network capacity records',
  276: 'Customer health plans with case creation for red accounts',
  281: 'Capacity calculations and review at 90 percent utilization',
}
let md = '# Galactique coverage ledger\n\n'
md +=
  'This file is generated by npm run inventory. It tracks ' +
  base.length +
  ' built-in record types and ' +
  refs.length +
  ' entries from the [Brazil release index](https://www.servicenow.com/docs/r/release-notes) captured on December 13, 2026. The [product directory](https://www.servicenow.com/products-by-category.html) informed family selection. Release headings include parent sections, repeated titles, integrations and early availability entries. Products without changes may be absent. The [workflow guide](WORKFLOWS.md) describes the latest implemented scenarios and their limits. The counts measure scope reviewed at index level. They do not measure product parity.\n\n'
md +=
  '## Application packages\n\nEach package composes existing data. The [lifecycle suite](../tests/lifecycle.test.ts) republishes every bundled definition and drives each supplied playbook through its success path.\n\nApplication | Views | Work steps\n---|---|---\n'
for (const spec of builtins)
  md +=
    [
      spec.name,
      spec.views.map((v) => v.name).join(', '),
      spec.steps.map((s) => s.title).join(' · ') || 'Views only',
    ].join(' | ') + '\n'
md +=
  '\n## Built-in models\n\nEach row uses the shared record API, versioned writes, journal, attachments and list UI. Task types also receive a deadline. Each schema has a create, retrieve and update check in [the platform tests](../tests/platform.test.ts). The lifecycle suite also covers one path to completion per model, including all nine catalog offerings. See [the guide](../README.md) for tested paths and limits.\n'
for (const area of areas) {
  const group = base.filter((s) => s.area === area)
  if (!group.length) continue
  md +=
    '\n### ' +
    area +
    '\n\nModel | Key | Lifecycle | Approval at | Linked follow-up types\n---|---|---|---|---\n'
  for (const s of group)
    md +=
      [s.label, s.key, s.states.join(' → '), s.gate || '—', s.links.join(', ') || '—'].join(' | ') + '\n'
}

md +=
  '\n## Guided workflows\n\nOpen **Workflow library** to find these guides. Stage requirements apply to the browser and API. The [lifecycle tests](../tests/lifecycle.test.ts) exercise each path and [decision tests](../tests/guides.test.ts) include invalid inputs.\n\nGuide | Responsible group | Business outcome\n---|---|---\n'
for (const [key, g] of Object.entries(guides)) {
  if (!base.find((s) => s.key === key)) throw Error('Missing guide model ' + key)
  md +=
    '[' +
    g.label +
    '](' +
    productOrigin +
    '/#guides/' +
    key +
    ') | ' +
    g.group +
    ' | ' +
    g.purpose +
    '\n'
}
md +=
  '\n## Business scope\n\nEach row preserves a reference from the release index. **Partial** describes behavior a user can exercise with stated limits. **Dependency** is also unfinished and identifies the outside system or evidence needed to finish it. **Merged** points to a single outcome counted elsewhere. **Excluded** records a vendor-specific item outside the product scope. Neither merging nor excluding a heading earns implementation credit.\n\n'
const counts = { Partial: 0, Dependency: 0, Merged: 0, Excluded: 0 }
const groups: [keyof typeof counts, Record<number, string>][] = [
  ['Partial', implemented],
  ['Partial', partial],
  ['Dependency', dependencies],
  ['Merged', consolidated],
  ['Excluded', excluded],
]
const tables: Partial<Record<keyof typeof counts, string>> = {}
const ids = new Set(refs.map(([id]) => id))
for (const [, group] of groups)
  for (const id of Object.keys(group))
    if (!ids.has(Number(id))) throw Error('Unrecognized reference ' + id)
for (const [id, label, url] of refs) {
  const match = groups.filter(([, m]) => m[id])
  if (match.length !== 1) throw Error('Expected exactly one status for ' + label)
  const [status, group] = match[0]
  counts[status]++
  tables[status] = (tables[status] || '') + '[' + label + '](' + url + ') | ' + group[id] + '\n'
}
const reviewed = Object.keys(partial).length + counts.Dependency + counts.Merged + counts.Excluded
if (reviewed !== 110) throw Error('Account for all 110 previously unmatched headings')
md +=
  'Of the original 110 unmatched headings, ' +
  Object.keys(partial).length +
  ' have a partial implementation, ' +
  counts.Dependency +
  ' need external validation, ' +
  counts.Merged +
  ' overlap another outcome and ' +
  counts.Excluded +
  ' are outside scope. The 11 earlier form-only entries now have workflow checks. The original 125 partial entries still require deeper acceptance testing.\n\n'
const evidence: Record<number, [string, string]> = {
  41: ['workspace-browser.ts', 'Agent preview and calendar file'],
  42: ['agent.test.ts', 'Scoped assignment recommendation'],
  57: ['isolation.test.ts', 'Expiry and authentication'],
  162: ['platform.test.ts', 'Approval, rollback and stale version'],
  180: ['product-browser.ts', 'Offline arrival and dispatcher conflict'],
  221: ['isolation.test.ts', 'Synthetic sample and strict input'],
  222: ['platform.test.ts', 'Audience change and withdrawal'],
  228: ['agent-retry.ts', 'Language change across reloads'],
  233: ['managed-browser.ts', 'Enroll, redeem and sign in'],
  244: ['workspace-browser.ts', 'Recovery and rotation under slow refresh'],
  246: ['customer.test.ts', 'Join, move, leave and return'],
  261: ['isolation.test.ts', 'Distinct portfolio deployments'],
}
md +=
  '### Remaining acceptance work from the last 12 open headings\n\nThe table retains the full target next to the narrower implementation. These rows are included once in the partial count below.\n\nReference | Acceptance target | Current behavior and limits | Test evidence\n---|---|---|---\n'
for (const [id, label, url] of refs)
  if (targets[id]) {
    if (!partial[id]) throw Error('Missing scope for ' + id)
    const [path, scenario] = evidence[id]
    if (!readFileSync('tests/' + path, 'utf8').trim()) throw Error('Missing test file ' + path)
    md +=
      '[' +
      label +
      '](' +
      url +
      ') | ' +
      targets[id] +
      ' | ' +
      partial[id] +
      ' | [' +
      scenario +
      '](../tests/' +
      path +
      ')\n'
  }
md += '\n'
for (const status of ['Dependency', 'Merged', 'Excluded', 'Partial'] as const) {
  md +=
    '### ' +
    status +
    ' · ' +
    counts[status] +
    '\n\nReference | ' +
    (status === 'Dependency' ? 'Acceptance target' : 'Scope or reason') +
    '\n---|---\n' +
    tables[status] +
    '\n'
}
writeFileSync('docs/COVERAGE.md', md)
console.log({ tables: base.length, references: refs.length, ...counts })
