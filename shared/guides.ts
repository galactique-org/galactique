import type { Item } from './model.ts'

// Fields are required on entry to their stage. Earlier requirements continue to
// apply when a record advances or is edited. Drafts can be saved incomplete.
type Stage = [name: string, fields: string]
type Guide = {
  initial?: string
  area: string
  group: string
  label: string
  prefix: string
  purpose: string
  stages: Stage[]
  links: string
  restricted: boolean
}
function guide(area: string, group: string, restricted = false) {
  return (label: string, prefix: string, purpose: string, stages: Stage[], links = ''): Guide => ({
    area,
    group,
    label,
    prefix,
    purpose,
    stages,
    links,
    restricted,
  })
}
const compliance = guide('Risk & compliance', 'Security', true)
const protection = guide('Security', 'Security', true)
const sales = guide('Sales', 'Sales')
const platform = guide('Platform', 'Engineering')
const operations = guide('IT operations', 'Infrastructure')
const industries = guide('Industries', 'Operations')
const people = guide('People & workplace', 'People Ops', true)
const finance = guide('Assets', 'Operations')
const support = guide('Customer service', 'Customer Care')
export const guides: Record<string, Guide> = {
  dispute: {
    initial: 'Received',
    area: 'Industries',
    group: 'Finance',
    label: 'Financial disputes',
    prefix: 'DSP',
    purpose:
      'Match a claim against an authorized transaction, capture evidence and reconcile the reviewed amount. Use synthetic references only.',
    stages: [
      [
        'Investigate',
        'Transaction reference;Customer reference;Account reference;Amount:money;Original amount:money;Reason;Due date:date',
      ],
      [
        'Review',
        'Evidence reference;Outcome:Full credit|Partial credit|Decline;Credit:money;Decision date:date;Late explanation:textarea;Reconciliation reference',
      ],
      ['Closed', ''],
    ],
    links: 'dispute_appeal',
    restricted: true,
  },
  dispute_appeal: {
    initial: 'Draft',
    area: 'Industries',
    group: 'Finance',
    label: 'Dispute appeals',
    prefix: 'DAP',
    purpose:
      'Reopen an investigation by linking the prior closed decision. Keep its outcome intact and review any additional credit.',
    stages: [
      ['Investigate', 'Original dispute:@dispute;New evidence:textarea;Appeal reason'],
      ['Review', 'Decision:Uphold|Amend;Additional credit:money;Resolution:textarea'],
      ['Closed', ''],
    ],
    links: '',
    restricted: true,
  },
  ai_review: {
    initial: 'Draft',
    area: 'Risk & compliance',
    group: 'Security',
    label: 'AI use case reviews',
    prefix: 'AIC',
    purpose:
      'Evaluate a model revision against an acceptance target. Document controls and require a dated reassessment.',
    stages: [
      [
        'Evaluated',
        'Use case;Business owner;Model revision;Evaluation evidence;Acceptance target (%):number;Observed pass rate (%):number',
      ],
      [
        'Review',
        'Control:@control;Assessment date:date;Reassess by:date;Decision:Allow|Restrict|Block;Restriction plan:textarea',
      ],
      ['Completed', ''],
    ],
    links: 'risk control',
    restricted: true,
  },
  regulation: {
    initial: 'Draft',
    area: 'Risk & compliance',
    group: 'Security',
    label: 'Regulatory changes',
    prefix: 'REG',
    purpose:
      'Trace an obligation to the responsible person, affected policy and control. Review implementation evidence and account for late changes.',
    stages: [
      [
        'Review',
        'Authority;Effective:date;Impact:textarea;Obligation;Responsible person;Policy:@policy;Control:@control;Implemented on:date;Implementation evidence:textarea;Delay response:textarea',
      ],
      ['Approved', ''],
      ['Completed', ''],
    ],
    links: 'policy control',
    restricted: true,
  },
  care: {
    initial: 'Requested',
    area: 'Industries',
    group: 'Operations',
    label: 'Healthcare operations',
    prefix: 'CARE',
    purpose:
      'Assign a nonclinical facility service, schedule the room and document delays. Omit patient information.',
    stages: [
      [
        'Assigned',
        'Facility;Room;Service:Equipment|Environmental|Transport|Facilities;Required by:datetime-local;Scheduled start:datetime-local;Scheduled end:datetime-local;Service team;Delay escalation',
      ],
      ['In progress', 'Started:datetime-local'],
      ['Completed', 'Finished:datetime-local;Completion evidence;Service recovery'],
    ],
    links: '',
    restricted: true,
  },
  manufacturing: {
    initial: 'New',
    area: 'Industries',
    group: 'Operations',
    label: 'Dealer warranty claims',
    prefix: 'MFG',
    purpose:
      'Check coverage for a serial number, track the failed component, verify repairs and prevent duplicate claims.',
    stages: [
      [
        'Inspection',
        'Dealer;Serial number;Purchase date:date;Coverage through:date;Failure date:date;Component',
      ],
      ['Review', 'Cost:money;Repair reference;Repaired serial;Inspection result:Pass|Fail'],
      ['Approved', ''],
      ['Closed', ''],
    ],
    links: 'work_order',
    restricted: false,
  },
  ot: {
    initial: 'Reported',
    area: 'Industries',
    group: 'Operations',
    label: 'Operational technology',
    prefix: 'OT',
    purpose:
      'Reserve a maintenance window for a production line and asset, reject schedule conflicts and record the return to service.',
    stages: [
      [
        'Triaged',
        'Plant;Production line;Asset:@equipment;Window:datetime-local;Window end:datetime-local',
      ],
      ['Maintenance', 'Maintenance reference;Site authorization'],
      ['Verified', 'Verification:Pass|Fail;Completion evidence'],
    ],
    links: 'work_order',
    restricted: false,
  },
  retail: {
    initial: 'New',
    area: 'Industries',
    group: 'Operations',
    label: 'Retail store operations',
    prefix: 'RTL',
    purpose:
      'Assign a dated checklist to a store and require remediation and recheck evidence for missed checks.',
    stages: [
      ['In progress', 'Store;Department;Visit date:date;Checklist:textarea;Checks planned:number'],
      ['Completed', 'Checks passed:number;Remediation:textarea;Recheck date:date;Recheck passes:number'],
    ],
    links: 'work_order',
    restricted: false,
  },
  exposure: {
    initial: 'Open',
    area: 'Security',
    group: 'Security',
    label: 'Vulnerability response',
    prefix: 'VUL',
    purpose:
      'Identify duplicate reports against the same configuration item, set a time limit on exceptions and verify closure evidence.',
    stages: [
      ['Assess', 'Advisory;Configuration item:@ci;Score:number;Due date:date'],
      [
        'Remediate',
        'Disposition:Remediate|Defer|Accept;Exception approval;Exception through:date;Action plan:textarea',
      ],
      ['Verify', 'Resolution evidence;Verified on:date'],
      ['Closed', 'Verification result:Pass|Fail'],
    ],
    links: 'security_task risk',
    restricted: true,
  },
  telecom: {
    initial: 'Received',
    area: 'Industries',
    group: 'Operations',
    label: 'Telecom service orders',
    prefix: 'TSO',
    purpose:
      'Check site capacity and activation results for a customer circuit. Require restoration details when activation is interrupted.',
    stages: [
      [
        'Design',
        'Account:@account;Circuit;Site;Bandwidth (Mbps):number;Available capacity (Mbps):number',
      ],
      ['Provision', 'Provisioning reference'],
      [
        'Activate',
        'Measured capacity (Mbps):number;Interruption:None|Restored;Outage:@outage;Restoration evidence',
      ],
      ['Closed', 'Customer confirmation'],
    ],
    links: 'work_order incident',
    restricted: false,
  },
  evidence: compliance(
    'Asset evidence requests',
    'AER',
    'Request evidence for a regulatory audit, check the response against the asset population and record acceptance.',
    [
      ['Requested', 'Audit:@audit;Asset scope;Requested from;Respond by:date'],
      ['Submitted', 'Evidence reference;Assets in scope:number;Assets verified:number'],
      ['Review', 'Reviewer findings:textarea;Exception plan:textarea'],
      ['Closed', ''],
    ],
    'issue',
  ),
  authorization: compliance(
    'Authorization reviews',
    'AUR',
    'Evaluate ongoing control coverage and document time-limited exceptions before renewing authorization.',
    [
      ['Monitoring', 'System;Control:@control;Assessment date:date;Recheck date:date'],
      ['Review', 'Result:Effective|Exception;Evidence:textarea;Exception owner;Risk treatment:textarea'],
      ['Completed', ''],
    ],
    'issue risk',
  ),
  disruption: compliance(
    'Impact tolerance exercises',
    'ITX',
    'Compare a critical business service interruption against its time and customer impact limits.',
    [
      [
        'Exercise',
        'Business service;Scenario:textarea;Time limit (minutes):number;Customer limit:number',
      ],
      ['Analysis', 'Elapsed minutes:number;Affected customers:number'],
      ['Closed', 'Lessons learned:textarea;Recovery improvement:textarea'],
    ],
    'risk issue',
  ),
  assessment: compliance(
    'Weighted assessments',
    'WAS',
    'Score a questionnaire across two weighted dimensions and require corrective action below the pass mark.',
    [
      [
        'Issued',
        'Subject;First criterion;Second criterion;First weight (%):number;Pass mark (%):number',
      ],
      ['Scored', 'First score (%):number;Second score (%):number;Evidence:textarea'],
      ['Completed', 'Assessment decision:textarea;Corrective action:textarea'],
    ],
    'issue',
  ),
  classification: compliance(
    'Personal data inventories',
    'PDI',
    'Register data use, trace access and retention, and verify disposal or document a hold.',
    [
      [
        'Classified',
        'Dataset;Data category:Contact|Identity|Employment|Other;Purpose;Custodian;Retention until:date',
      ],
      [
        'Review',
        'Access review:textarea;Disposition:Erase|De-identify|Hold;Hold reason;Evidence reference',
      ],
      ['Completed', ''],
    ],
    'issue',
  ),
  perimeter: protection(
    'Network rule reviews',
    'NRR',
    'Review existing firewall policy ownership and expiry, then verify a disposition for each reviewed rule.',
    [
      ['In review', 'Rule reference;Policy owner;Business need:textarea;Review date:date'],
      ['Decision', 'Disposition:Retain|Remove|Replace;Next review:date;Change reference'],
      ['Closed', 'Review evidence:textarea'],
    ],
    'security_task',
  ),
  image_finding: protection(
    'Container image findings',
    'CIF',
    'Track a reported finding on a specific image through replacement and verification.',
    [
      [
        'Assessed',
        'Image;Original digest;Finding reference;Severity:Critical|High|Medium|Low;Remediation due:date',
      ],
      ['Replaced', 'Replacement digest;Deployment reference'],
      ['Closed', 'Verification:Outstanding|Cleared;Verification reference'],
    ],
    'security_task',
  ),
  intelligence: protection(
    'Threat advisories',
    'ADV',
    'Qualify incoming defensive intelligence and decide whether it warrants a linked response.',
    [
      ['Triaged', 'Source;Advisory reference;Confidence (%):number;Expires:date'],
      ['Assessed', 'Relevance:Affected|Unaffected|Unknown;Assessment notes:textarea'],
      ['Closed', 'Response reference;Disposition:Escalate|Monitor|Dismiss'],
    ],
    'security security_task',
  ),
  promotion: platform(
    'Release promotions',
    'PMT',
    'Move a versioned package from testing to a reviewed production handoff with rollback evidence.',
    [
      ['Testing', 'Package;Version;Test environment;Production environment'],
      ['Review', 'Checks run:number;Checks passed:number;Rollback plan:textarea;Deployment reference'],
      ['Approved', ''],
      ['Closed', ''],
    ],
    'task',
  ),
  pipeline: platform(
    'Pipeline changes',
    'PLC',
    'Evaluate delivery evidence, stop failed builds and hand successful versions to change management.',
    [
      ['Build', 'Repository;Revision;Pipeline run'],
      ['Ready', 'Build result:Passed|Failed;Tests:number;Failures:number;Backout plan:textarea'],
      ['Closed', 'Change reference;Deployment result:Released|Rolled back;Outcome:textarea'],
    ],
    'change release',
  ),
  automation: platform(
    'Automation investments',
    'AUT',
    'Estimate effort saved on a recurring process and compare observed results with the original estimate.',
    [
      [
        'Evaluated',
        'Process;Monthly volume:number;Manual minutes:number;Automated minutes:number;Build hours:number',
      ],
      ['Trial', 'Trial runs:number;Successful runs:number;Measured minutes:number'],
      ['Completed', 'Decision:Roll out|Rework|Stop;Findings:textarea'],
    ],
    'task',
  ),
  translation: platform(
    'Translation requests',
    'TRN',
    'Translate a source revision, check placeholder preservation and record language review.',
    [
      ['Assigned', 'Content reference;Source language;Target language;Source text:textarea'],
      ['Review', 'Translated text:textarea;Terminology notes:textarea'],
      ['Completed', ''],
    ],
    'task',
  ),
  intake_design: platform(
    'Service intake designs',
    'SID',
    'Define a service, its audience and fulfillment steps, then verify a trial request before launch.',
    [
      ['Designed', 'Audience;Request inputs:textarea;Fulfillment group;Service target (hours):number'],
      ['Pilot', 'Fulfillment instructions:textarea;Test request;Completion hours:number'],
      ['Completed', 'Launch decision:Launch|Revise;Owner sign-off'],
    ],
    'task',
  ),
  experience: operations(
    'Device experience checks',
    'DXC',
    'Compare sign-in time and user feedback with a target and follow degraded experiences through retesting.',
    [
      [
        'Measured',
        'Device reference;Sign-in target (s):number;Measured sign-in (s):number;Satisfaction:number',
      ],
      ['Investigated', 'Observation:textarea;Improvement:textarea'],
      ['Closed', 'Retest (s):number;Follow-up reference'],
    ],
    'incident',
  ),
  rack: operations(
    'Rack allocations',
    'RCK',
    'Plan a rack position for a network device and check unit and power limits before installation.',
    [
      [
        'Planned',
        'Site;Rack;Configuration item:@ci;Rack units:number;First unit:number;Height:number;Power available (W):number;Power draw (W):number',
      ],
      ['Installed', 'Installation evidence:textarea'],
      ['Retired', 'Removal reference'],
    ],
    'change',
  ),
  cloud_move: operations(
    'Cloud migrations',
    'CMT',
    'Compare hosting spend with a target environment and verify the migration or capture rollback.',
    [
      [
        'Assessed',
        'Configuration item:@ci;Target environment;Current monthly cost:money;Target monthly cost:money;Migration cost:money',
      ],
      ['Scheduled', 'Window:datetime-local;Rollback plan:textarea'],
      ['Completed', 'Result:Migrated|Rolled back;Validation:textarea'],
    ],
    'change',
  ),
  plant: industries(
    'Industrial sites',
    'PLT',
    'Establish the plant, production area, line hierarchy and accountable site team before commissioning.',
    [
      ['Configured', 'Plant;Area;Production line;Site owner;Timezone'],
      ['Active', 'Maintenance contact;Commissioning check:Pass|Fail;Evidence:textarea'],
      ['Retired', 'Retirement reason:textarea'],
    ],
    'ot',
  ),
  circuit_test: industries(
    'Service tests',
    'TST',
    'Test a circuit against its contracted throughput and latency, then document exceptions or a passing result.',
    [
      ['Scheduled', 'Circuit;Test location;Minimum Mbps:number;Maximum latency (ms):number'],
      ['Measured', 'Measured Mbps:number;Latency (ms):number;Test reference'],
      ['Closed', 'Disposition:Accept|Escalate;Escalation reference'],
    ],
    'incident telecom',
  ),
  store_plan: industries(
    'Retail investment plans',
    'RIP',
    'Compare a proposed rollout across stores with available funds, then review the expected benefit.',
    [
      [
        'Estimated',
        'Region;Store count:number;Cost per store:money;Budget:money;Annual benefit per store:money',
      ],
      ['Review', 'Rollout:Fund|Defer;Rationale:textarea'],
      ['Completed', ''],
    ],
    'demand retail',
  ),
  product_offer: sales(
    'Product offerings',
    'PRD',
    'Price a product by SKU, review its margin and use active terms to prepare a quote.',
    [
      ['Review', 'SKU;Product;Category;Unit cost:money;Unit price:money;Minimum margin (%):number'],
      ['Active', ''],
      ['Retired', ''],
    ],
    'quote',
  ),
  agreement: sales(
    'Sales agreements',
    'SAG',
    'Authorize account-specific product pricing and quantity terms for a defined sales period.',
    [
      [
        'Review',
        'Account:@account;Product;Start:date;End:date;Committed units:number;Unit price:money;Discount (%):number;Terms:textarea',
      ],
      ['Active', ''],
      ['Expired', ''],
    ],
    'quote',
  ),
  partner: sales(
    'Partner registrations',
    'PTR',
    'Register a partner deal, review channel conflict and open a linked opportunity after acceptance.',
    [
      ['Submitted', 'Partner;Account:@account;Territory;Product;Amount:money;Valid until:date'],
      ['Review', 'Conflict:None|Resolved|Unresolved;Review notes:textarea'],
      ['Active', ''],
      ['Closed', ''],
    ],
    'opportunity',
  ),
  outreach: sales(
    'Engagement sequences',
    'SEQ',
    'Schedule two account contacts, log responses and respect stop requests before any further outreach.',
    [
      [
        'Scheduled',
        'Account:@account;Contact;Channel:Phone|Email|Meeting;First contact:date;Permission:Confirmed|Declined',
      ],
      ['Contacted', 'First outcome:Interested|No reply|Stop;Next contact:date'],
      ['Completed', 'Follow-up outcome:Interested|No reply|Stop;Disposition:Qualify|Close'],
    ],
    'opportunity',
  ),
  connectivity: sales(
    'Connectivity proposals',
    'CNP',
    'Qualify a site, calculate recurring bandwidth charges and hand a feasible proposal to provisioning.',
    [
      ['Qualified', 'Account:@account;Site;Bandwidth (Mbps):number;Available Mbps:number'],
      ['Priced', 'Monthly rate per Mbps:money;Term (months):number;Installation fee:money'],
      ['Closed', 'Decision:Accepted|Declined;Order reference'],
    ],
    'quote telecom',
  ),
  allocation_pool: finance(
    'Subscription pools',
    'SUB',
    'Compare purchased subscriptions with team allocations and track reclamation before retirement.',
    [
      [
        'Allocated',
        'Product;Subscription owner;Entitled seats:number;Team;Allocated seats:number;Renewal:date',
      ],
      ['Reconciled', 'In use:number;Seats reclaimed:number;Review notes:textarea'],
      ['Retired', 'Retirement evidence'],
    ],
    'purchase',
  ),
  product_issue: support(
    'Product support investigations',
    'PSI',
    'Reproduce a reported product issue, share a workaround and verify the resolution on a target version.',
    [
      ['Reproduced', 'Customer case:@case;Product;Affected version;Reproduction:textarea'],
      ['Mitigated', 'Workaround:textarea;Fix reference'],
      ['Closed', 'Verified version;Retest:Pass|Fail;Customer update:textarea'],
    ],
    'case knowledge',
  ),
  growth: people(
    'Team development reviews',
    'TDR',
    'Identify a team skill gap, assign a learning action and compare progress with the agreed target.',
    [
      ['Assessed', 'Team;Skill;Proficiency (%):number;Target (%):number'],
      ['Coaching', 'Learning action:textarea;Coach;Review date:date'],
      ['Completed', 'New proficiency (%):number;Next steps:textarea'],
    ],
    'hr_task',
  ),
}

export const guideFor = (key: string): Guide | undefined =>
  Object.hasOwn(guides, key) ? guides[key] : undefined
type Fields = Item['fields']
const more = (f: Fields, k: string) => Number(f[k])
const exceeded = (f: Fields) =>
  +f['Elapsed minutes'] > +f['Time limit (minutes)'] || +f['Affected customers'] > +f['Customer limit']
const experienceMiss = (f: Fields) =>
  +f['Measured sign-in (s)'] > +f['Sign-in target (s)'] || +f.Satisfaction < 3
const failed = (f: Fields) =>
  +f['Measured Mbps'] < +f['Minimum Mbps'] || +f['Latency (ms)'] > +f['Maximum latency (ms)']
const score = (f: Fields) =>
  (+f['First score (%)'] * +f['First weight (%)'] +
    +f['Second score (%)'] * (100 - +f['First weight (%)'])) /
  100
const tokens = (text: string) => JSON.stringify((text.match(/\{[\w.-]+\}/g) || []).sort())
const when: Record<string, (f: Fields) => boolean> = {
  'Restriction plan': (f) => f.Decision !== 'Allow',
  'Late explanation': (f) => f['Decision date'] > f['Due date'],
  'Delay response': (f) => f['Implemented on'] > f.Effective,
  'Delay escalation': (f) => f['Scheduled end'] > f['Required by'],
  'Service recovery': (f) => f.Finished > f['Required by'],
  Remediation: (f) => +f['Checks passed'] < +f['Checks planned'],
  'Recheck date': (f) => !f['Checks planned'] || +f['Checks passed'] < +f['Checks planned'],
  'Recheck passes': (f) => +f['Checks passed'] < +f['Checks planned'],
  'Exception approval': (f) => f.Disposition !== 'Remediate',
  'Exception through': (f) => f.Disposition !== 'Remediate',
  Outage: (f) => f.Interruption === 'Restored',
  'Restoration evidence': (f) => f.Interruption === 'Restored',
  'Exception plan': (f) => +f['Assets verified'] < +f['Assets in scope'],
  'Exception owner': (f) => f.Result === 'Exception',
  'Risk treatment': (f) => f.Result === 'Exception',
  'Recovery improvement': exceeded,
  'Corrective action': (f) => score(f) < +f['Pass mark (%)'],
  'Hold reason': (f) => f.Disposition === 'Hold',
  'Next review': (f) => f.Disposition === 'Retain',
  'Change reference': (f) => f.Disposition !== 'Retain',
  'Response reference': (f) => f.Disposition === 'Escalate',
  Improvement: experienceMiss,
  'Follow-up reference': (f) => +f['Retest (s)'] > +f['Sign-in target (s)'],
  'Escalation reference': failed,
  'Next contact': (f) => f['First outcome'] === 'No reply',
  'Follow-up outcome': (f) => f['First outcome'] === 'No reply',
  'Order reference': (f) => f.Decision === 'Accepted',
}
export function requiredAt(key: string, to: string, f: Fields) {
  const phases = guideFor(key)?.stages || []
  return phases
    .slice(0, phases.findIndex(([s]) => s === to) + 1)
    .flatMap(([, fields]) =>
      fields
        .split(';')
        .filter(Boolean)
        .map((x) => x.split(':')[0]),
    )
    .filter((k) => !when[k] || when[k](f))
}

function stageRule(key: string, stage: string, f: Fields) {
  const n = (k: string) => more(f, k)
  const positive = (...names: string[]) => names.every((k) => Number.isSafeInteger(n(k)) && n(k) > 0)
  switch (key + ' ' + stage) {
    case 'dispute Investigate':
      if (!n('Amount') || n('Amount') > n('Original amount'))
        return 'The disputed amount must be positive and within the original amount.'
      if (
        ['Account reference', 'Transaction reference', 'Customer reference'].some((k) =>
          /\d{12}/.test(f[k].replace(/[ -]/g, '')),
        )
      )
        return 'Use short synthetic references only.'
      break
    case 'dispute Review':
      if (
        (f.Outcome === 'Full credit' && n('Credit') !== n('Amount')) ||
        (f.Outcome === 'Decline' && n('Credit') !== 0) ||
        (f.Outcome === 'Partial credit' && (!n('Credit') || n('Credit') >= n('Amount')))
      )
        return 'Match the credit to the reviewed outcome and disputed amount.'
      break
    case 'dispute_appeal Review':
      if ((f.Decision === 'Amend') !== n('Additional credit') > 0)
        return 'Only amendments can add credit.'
      break
    case 'ai_review Evaluated':
      if (!n('Acceptance target (%)')) return 'Enter a positive acceptance target.'
      break
    case 'ai_review Review':
      if (f['Reassess by'] <= f['Assessment date']) return 'Reassessment must follow evaluation.'
      if (n('Observed pass rate (%)') < n('Acceptance target (%)') && f.Decision === 'Allow')
        return 'The target was missed. Restrict or block this revision.'
      break
    case 'care Assigned':
      if (f['Scheduled start'] >= f['Scheduled end']) return 'Set a positive service window.'
      break
    case 'care Completed':
      if (f.Finished < f.Started) return 'Completion must follow the start.'
      break
    case 'manufacturing Inspection':
      if (f['Failure date'] < f['Purchase date'] || f['Failure date'] > f['Coverage through'])
        return 'The failure is outside the entered warranty period.'
      break
    case 'manufacturing Review':
      if (f['Serial number'] !== f['Repaired serial'] || f['Inspection result'] !== 'Pass')
        return 'Verify a passing repair against the same serial.'
      break
    case 'ot Triaged':
      if (f.Window >= f['Window end']) return 'Maintenance must end after it starts.'
      break
    case 'ot Verified':
      if (f.Verification !== 'Pass') return 'A passing verification is required.'
      break
    case 'retail In progress':
      if (!positive('Checks planned')) return 'Plan at least one whole check.'
      break
    case 'retail Completed': {
      const left = n('Checks planned') - n('Checks passed')
      if (!Number.isInteger(left) || left < 0) return 'Use whole counts within the planned total.'
      if (left && (n('Recheck passes') !== left || f['Recheck date'] < f['Visit date']))
        return 'Record a passing recheck for each missed check on or after the visit.'
      break
    }
    case 'exposure Assess':
      if (n('Score') > 10) return 'Score must be between 0 and 10.'
      break
    case 'exposure Remediate': {
      const extra = Date.parse(f['Exception through']) - Date.parse(f['Due date'])
      if (f.Disposition !== 'Remediate' && !(extra > 0 && extra <= 90 * 86400000))
        return 'An exception must expire within 90 days of the original due date.'
      break
    }
    case 'exposure Closed':
      if (f['Verification result'] !== 'Pass') return 'Verify successful resolution first.'
      break
    case 'telecom Design':
      if (!n('Bandwidth (Mbps)') || n('Bandwidth (Mbps)') > n('Available capacity (Mbps)'))
        return 'Confirm sufficient capacity for this order.'
      break
    case 'telecom Activate':
      if (n('Measured capacity (Mbps)') < n('Bandwidth (Mbps)'))
        return 'Measured capacity is below the requested rate.'
      break
    case 'evidence Submitted':
      if (
        !positive('Assets in scope') ||
        !Number.isSafeInteger(n('Assets verified')) ||
        n('Assets verified') > n('Assets in scope')
      )
        return 'Enter a whole verified count within the asset population.'
      break
    case 'authorization Monitoring':
      if (f['Recheck date'] <= f['Assessment date']) return 'Schedule a recheck after the assessment.'
      break
    case 'disruption Exercise':
      if (!positive('Time limit (minutes)', 'Customer limit'))
        return 'Enter positive whole tolerance limits.'
      break
    case 'assessment Issued':
      if (
        f['First criterion'].trim().toLowerCase() === f['Second criterion'].trim().toLowerCase() ||
        [0, 100].includes(n('First weight (%)'))
      )
        return 'Use distinct criteria and give each criterion some weight.'
      break
    case 'classification Review':
      if (f.Disposition === 'Hold' && !f['Hold reason']?.trim()) return 'Explain the hold.'
      break
    case 'perimeter Decision':
      if (f.Disposition === 'Retain' && f['Next review'] <= f['Review date'])
        return 'Set a later review date.'
      break
    case 'image_finding Assessed':
    case 'image_finding Replaced':
      if (
        !/^sha256:[a-f0-9]{64}$/.test(f[stage === 'Assessed' ? 'Original digest' : 'Replacement digest'])
      )
        return 'Use a full sha256 image digest.'
      if (stage === 'Replaced' && f['Original digest'] === f['Replacement digest'])
        return 'Verify a different replacement image.'
      break
    case 'image_finding Closed':
      if (f.Verification !== 'Cleared') return 'Verify that the reported finding is cleared.'
      break
    case 'intelligence Closed':
      if (
        (f.Relevance === 'Affected' && f.Disposition !== 'Escalate') ||
        (f.Relevance === 'Unknown' && f.Disposition === 'Dismiss')
      )
        return 'Escalate affected systems and investigate unknown impact before dismissal.'
      break
    case 'promotion Testing':
      if (f['Test environment'].toLowerCase() === f['Production environment'].toLowerCase())
        return 'Choose separate test and production environments.'
      break
    case 'promotion Review':
      if (!positive('Checks run') || n('Checks passed') !== n('Checks run'))
        return 'Pass every check before review.'
      break
    case 'pipeline Ready':
      if (!positive('Tests') || f['Build result'] !== 'Passed' || n('Failures') !== 0)
        return 'Resolve build and test failures before handoff.'
      break
    case 'automation Evaluated':
      if (!positive('Monthly volume') || n('Manual minutes') <= n('Automated minutes'))
        return 'Enter positive volume and a reduction in handling time.'
      break
    case 'automation Trial':
      if (
        !positive('Trial runs') ||
        !Number.isSafeInteger(n('Successful runs')) ||
        n('Successful runs') > n('Trial runs')
      )
        return 'Check the number of successful trial runs.'
      break
    case 'automation Completed':
      if (
        f.Decision === 'Roll out' &&
        (!n('Successful runs') || n('Measured minutes') >= n('Manual minutes'))
      )
        return 'Demonstrate a successful run with time saved before rollout.'
      break
    case 'translation Assigned':
      if (f['Source language'].toLowerCase() === f['Target language'].toLowerCase())
        return 'Choose a different target language.'
      break
    case 'translation Review':
      if (tokens(f['Source text']) !== tokens(f['Translated text']))
        return 'Preserve each {placeholder} in the translation.'
      break
    case 'intake_design Completed':
      if (f['Launch decision'] === 'Launch' && n('Completion hours') > n('Service target (hours)'))
        return 'Revise the process or meet the service target before launch.'
      break
    case 'experience Measured':
      if (!positive('Satisfaction') || n('Satisfaction') > 5 || !n('Sign-in target (s)'))
        return 'Rate satisfaction from 1 to 5 and enter a positive time target.'
      break
    case 'rack Planned':
      if (
        !positive('First unit', 'Height', 'Rack units') ||
        n('First unit') + n('Height') - 1 > n('Rack units')
      )
        return 'The device must fit inside the rack.'
      if (n('Power draw (W)') > n('Power available (W)')) return 'Insufficient available power.'
      break
    case 'cloud_move Assessed':
      if (!n('Current monthly cost')) return 'Enter a positive baseline cost.'
      break
    case 'plant Configured':
      try {
        new Intl.DateTimeFormat('en', { timeZone: f.Timezone })
      } catch {
        return 'Enter a valid time zone such as America/Los_Angeles.'
      }
      break
    case 'plant Active':
      if (f['Commissioning check'] !== 'Pass') return 'Resolve commissioning failures before activation.'
      break
    case 'circuit_test Scheduled':
      if (!n('Minimum Mbps') || !n('Maximum latency (ms)'))
        return 'Enter positive performance thresholds.'
      break
    case 'circuit_test Closed':
      if ((f.Disposition === 'Escalate') !== failed(f))
        return failed(f) ? 'Escalate this failed test.' : 'Accept this passing result.'
      break
    case 'store_plan Estimated':
      if (!positive('Store count')) return 'Enter a positive whole store count.'
      break
    case 'store_plan Review':
      if (f.Rollout === 'Fund' && n('Store count') * n('Cost per store') > n('Budget'))
        return 'Reduce the rollout or defer funding.'
      break
    case 'product_offer Review':
      if (!n('Unit price') || n('Unit price') * (100 - n('Minimum margin (%)')) < n('Unit cost') * 100)
        return 'Set a positive price that meets the minimum margin.'
      break
    case 'agreement Review':
      if (!positive('Committed units') || !n('Unit price') || f.End <= f.Start)
        return 'Enter valid dates, a positive unit price and a whole commitment.'
      break
    case 'partner Review':
      if (f.Conflict === 'Unresolved') return 'Resolve the channel conflict before review.'
      break
    case 'outreach Scheduled':
      if (f.Permission !== 'Confirmed') return 'Confirm permission or cancel the sequence.'
      break
    case 'outreach Contacted':
      if (f['First outcome'] === 'No reply' && f['Next contact'] <= f['First contact'])
        return 'Schedule follow-up after the first contact.'
      if (f['First outcome'] !== 'No reply' && (f['Next contact'] || f['Follow-up outcome']))
        return 'Clear follow-up details after a response or stop request.'
      break
    case 'outreach Completed':
      if (
        f.Disposition === 'Qualify' &&
        ![f['First outcome'], f['Follow-up outcome']].includes('Interested')
      )
        return 'Qualify only interested contacts.'
      break
    case 'connectivity Qualified':
      if (!n('Bandwidth (Mbps)') || n('Bandwidth (Mbps)') > n('Available Mbps'))
        return 'Check available capacity before pricing.'
      break
    case 'connectivity Priced':
      if (!positive('Term (months)')) return 'Enter a whole contract term.'
      break
    case 'allocation_pool Allocated':
      if (!positive('Entitled seats', 'Allocated seats') || n('Allocated seats') > n('Entitled seats'))
        return 'Keep allocations within the purchased seat count.'
      break
    case 'allocation_pool Reconciled':
      if (
        !['In use', 'Seats reclaimed'].every((k) => Number.isSafeInteger(n(k))) ||
        n('In use') + n('Seats reclaimed') > n('Allocated seats')
      )
        return 'Usage and reclaim counts exceed the allocation or are fractional.'
      break
    case 'product_issue Closed':
      if (f.Retest !== 'Pass') return 'Verify the fix before closing the case investigation.'
      break
    case 'growth Assessed':
      if (n('Target (%)') <= n('Proficiency (%)')) return 'Set a higher proficiency target.'
  }
  return ''
}
export function guideBlocker(key: string, to: string, f: Fields) {
  const guide = guideFor(key)
  if (!guide) return ''
  const stages = guide.stages.slice(0, guide.stages.findIndex(([s]) => s === to) + 1)
  for (const [name] of stages) {
    const missing = requiredAt(key, name, f).filter((x) => !f[x]?.trim())
    if (missing.length) return 'Complete before ' + name + ' • ' + missing.join(', ')
    const problem = stageRule(key, name, f)
    if (problem) return problem
  }
  return ''
}

export function guideMetrics(key: string, f: Fields): Record<string, string> {
  const n = (k: string) => Number(f[k])
  const usd = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
  const pct = (v: number) => Number(v.toFixed(2)) + '%'
  const complete = (fields: string) => fields.split(';').every((k) => !!f[k])
  switch (key) {
    case 'dispute':
      if (complete('Amount;Credit'))
        return { 'Disputed amount remaining': usd(n('Amount') - n('Credit')) }
      break
    case 'retail':
      if (complete('Checks planned;Checks passed'))
        return { 'Missed checks': String(n('Checks planned') - n('Checks passed')) }
      break
    case 'ai_review':
      if (complete('Acceptance target (%);Observed pass rate (%)'))
        return {
          Evaluation:
            n('Observed pass rate (%)') >= n('Acceptance target (%)')
              ? 'Meets target'
              : 'Restrict or block',
        }
      break
    case 'telecom':
      if (complete('Bandwidth (Mbps);Available capacity (Mbps)'))
        return { 'Spare capacity': n('Available capacity (Mbps)') - n('Bandwidth (Mbps)') + ' Mbps' }
      break
    case 'evidence':
      if (complete('Assets in scope;Assets verified'))
        return { 'Unverified assets': String(n('Assets in scope') - n('Assets verified')) }
      break
    case 'disruption':
      if (complete('Customer limit;Time limit (minutes);Elapsed minutes;Affected customers'))
        return { Impact: exceeded(f) ? 'Outside tolerance' : 'Within tolerance' }
      break
    case 'assessment':
      if (complete('First weight (%);First score (%);Second score (%);Pass mark (%)'))
        return {
          'Weighted score': pct(score(f)),
          Outcome: score(f) >= n('Pass mark (%)') ? 'Pass' : 'Corrective action required',
        }
      break
    case 'automation': {
      if (!complete('Manual minutes;Automated minutes;Monthly volume')) break
      const hours = ((n('Manual minutes') - n('Automated minutes')) * n('Monthly volume')) / 60
      return {
        'Hours saved per month': hours.toFixed(1),
        ...(hours > 0 && f['Build hours']
          ? { 'Break-even': (n('Build hours') / hours).toFixed(1) + ' months' }
          : {}),
        ...(n('Trial runs') > 0 && f['Successful runs']
          ? { 'Trial success': pct((100 * n('Successful runs')) / n('Trial runs')) }
          : {}),
      }
    }
    case 'experience':
      if (complete('Sign-in target (s);Measured sign-in (s);Satisfaction'))
        return { Experience: experienceMiss(f) ? 'Investigate' : 'On target' }
      break
    case 'rack':
      if (complete('First unit;Height'))
        return { 'Last unit': String(n('First unit') + n('Height') - 1) }
      break
    case 'cloud_move':
      if (complete('Current monthly cost;Target monthly cost;Migration cost'))
        return {
          'First year savings': usd(
            12 * (n('Current monthly cost') - n('Target monthly cost')) - n('Migration cost'),
          ),
        }
      break
    case 'circuit_test':
      if (complete('Minimum Mbps;Maximum latency (ms);Measured Mbps;Latency (ms)'))
        return { 'Service test': failed(f) ? 'Failed • escalate' : 'Passed' }
      break
    case 'store_plan':
      if (complete('Store count;Cost per store;Annual benefit per store'))
        return {
          'Total cost': usd(n('Store count') * n('Cost per store')),
          'First year net benefit': usd(
            n('Store count') * (n('Annual benefit per store') - n('Cost per store')),
          ),
        }
      break
    case 'product_offer':
      if (n('Unit price') && f['Unit cost'])
        return { Margin: pct(100 * (1 - n('Unit cost') / n('Unit price'))) }
      break
    case 'agreement':
      if (complete('Unit price;Discount (%);Committed units'))
        return {
          'Contract value': usd(n('Unit price') * n('Committed units') * (1 - n('Discount (%)') / 100)),
        }
      break
    case 'connectivity':
      if (complete('Bandwidth (Mbps);Monthly rate per Mbps;Term (months);Installation fee')) {
        const monthly = n('Bandwidth (Mbps)') * n('Monthly rate per Mbps')
        return {
          'Monthly charge': usd(monthly),
          'Contract value': usd(monthly * n('Term (months)') + n('Installation fee')),
        }
      }
      break
    case 'allocation_pool':
      if (complete('Entitled seats;Allocated seats'))
        return {
          'Unallocated seats': String(
            n('Entitled seats') - n('Allocated seats') + Number(f['Seats reclaimed'] || 0),
          ),
        }
      break
    case 'growth':
      if (complete('Target (%);Proficiency (%)'))
        return {
          'Remaining percentage points': String(
            Math.max(0, n('Target (%)') - Number(f['New proficiency (%)'] || f['Proficiency (%)'])),
          ),
        }
      break
  }
  return {}
}
