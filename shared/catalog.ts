import { guides } from './guides.ts'
import { field } from './model.ts'
import type { Schema, Field } from './model.ts'
export const areas = [
  'IT service',
  'IT operations',
  'Assets',
  'Customer service',
  'People & workplace',
  'Risk & compliance',
  'Security',
  'Portfolio',
  'Sales',
  'Field service',
  'Procurement',
  'Legal',
  'Industries',
  'Platform',
  'Custom apps',
]
const [it, ops, assets, csm, hr, grc, sec, spm, sales, fsm, buy, legal, ind, platform] = areas
const queue = 'New|In progress|Completed'
const review = 'Draft|Review|Approved|Completed'
const inventory = 'Planned|Active|Retired'
export const base: Schema[] = []
function define(area: string, group: string, kind: Schema['kind'] = 'task', restricted = false) {
  return (
    key: string,
    label: string,
    prefix: string,
    fields: string,
    states = kind === 'data' ? inventory : queue,
    links = '',
    gate?: string,
    sla?: number,
  ) => {
    const spec: Field[] = fields
      ? fields.split(';').map((f) => {
          const [name, format = 'text'] = f.split(':')
          return format.includes('|') ? field(name, 'select', format.split('|')) : field(name, format)
        })
      : []
    base.push({
      key,
      label,
      prefix,
      area,
      group,
      kind,
      fields: spec,
      states: states.split('|'),
      links: links ? links.split(' ') : [],
      private: restricted,
      gate,
      sla,
    })
  }
}
const service = define(it, 'Service Desk')
service(
  'incident',
  'Incidents',
  'INC',
  'Caller;Category:Network|Software|Hardware|Database|Access|Other;Configuration item:@ci;Impact:Enterprise|Department|Individual;Urgency:Immediate|Soon|Normal;Hold reason;Resolution code:Fixed|Workaround|Duplicate|Known issue',
  'New|In progress|On hold|Resolved|Closed',
  'problem change knowledge task',
)
service(
  'problem',
  'Problems',
  'PRB',
  'Configuration item:@ci;Root cause:textarea;Workaround:textarea;Known error:Yes|No',
  'New|Assess|Root cause analysis|Fix in progress|Resolved|Closed',
  'change knowledge task',
)
service(
  'change',
  'Changes',
  'CHG',
  'Type:Normal|Standard|Emergency;Risk:Low|Moderate|High;Configuration item:@ci;Start:datetime-local;End:datetime-local;Implementation plan:textarea;Backout plan:textarea',
  'New|Assess|Authorize|Scheduled|Implement|Review|Closed',
  'task release',
  'Authorize',
)
service(
  'request',
  'Requests',
  'REQ',
  'Requested for;Cost:money;Delivery location',
  'Requested|In fulfillment|Fulfilled',
  'request_item',
)
service(
  'request_item',
  'Requested items',
  'RITM',
  'Catalog item;Quantity:number;Cost:money;Details:textarea',
  'Requested|In fulfillment|Fulfilled',
  'catalog_task',
  'Requested',
)
service('catalog_task', 'Catalog tasks', 'SCTASK', 'Instructions:textarea', queue, 'asset')
service('task', 'Tasks', 'TASK', 'Due date:date;Effort (hours):number', queue, 'task')
service(
  'release',
  'Releases',
  'REL',
  'Version;Start:datetime-local;End:datetime-local;Repository:url;Release notes:textarea',
  'Draft|Build|Test|Deploy|Review|Closed',
  'change task',
)
service(
  'walkup',
  'Walk-up visits',
  'VIS',
  'Location;Appointment:datetime-local;Issue',
  'Waiting|In service|Completed',
  'incident',
)
define(platform, 'Service Desk', 'article')(
  'knowledge',
  'Knowledge',
  'KB',
  'Category:Getting started|IT support|People|Facilities|Policy;Audience:Everyone|Agents;Keywords;Format:Reference|Lesson|Announcement;Feature for team',
  'Draft|Review|Published|Retired',
  '',
  'Review',
)
const infra = define(ops, 'Infrastructure', 'data')
infra(
  'ci',
  'Configuration items',
  'CI',
  'Class:Service|Application|Server|Database|Network device|Cloud resource|Endpoint|Other;Serial number;IP address;Environment:Production|Staging|Development;Location;Source;Support contact',
  'Planned|Operational|Maintenance|Retired',
  'incident change asset',
)
infra(
  'service',
  'Business services',
  'SVC',
  'Tier:Critical|Core|Supporting;Availability target (%):number;Service owner;Root item:@ci',
  inventory,
  'incident change',
)
infra(
  'certificate',
  'Certificates',
  'CERT',
  'Issuer;Host;Expires:date;Configuration item:@ci',
  inventory,
  'change',
)
infra(
  'monitor',
  'Service monitors',
  'MON',
  'Target:url;Check interval (min):number;Threshold (ms):number;Configuration item:@ci',
  inventory,
  'event',
)
const itom = define(ops, 'Infrastructure')
itom(
  'event',
  'Events & alerts',
  'ALT',
  'Source;Message key;Configuration item:@ci;Metric;Observed value:number;Threshold:number;Occurrences:number',
  'Open|Acknowledged|Cleared|Closed',
  'incident',
)
itom(
  'outage',
  'Outages',
  'OUT',
  'Service:@service;Start:datetime-local;End:datetime-local;Cause',
  'Detected|Investigating|Restored|Closed',
  'incident problem',
)
itom(
  'cloud',
  'Cloud costs',
  'CST',
  'Provider;Account;Budget:money;Spend:money;Period:date',
  'Reported|Reviewed|Closed',
  'task',
)
itom(
  'rotation',
  'On-call shifts',
  'ROT',
  'Start:datetime-local;End:datetime-local;Escalation contact',
  'Scheduled|Active|Completed',
)
const stock = define(assets, 'Operations', 'data')
stock(
  'asset',
  'Hardware assets',
  'AST',
  'Model;Serial number;Configuration item:@ci;Cost:money;Purchased:date;Warranty end:date;Location;Assigned to',
  'Ordered|In stock|In use|Maintenance|Retired',
  'work_order purchase',
)
stock(
  'license',
  'Software licenses',
  'LIC',
  'Publisher;Purchased seats:number;Assigned seats:number;Cost:money;Renews:date;Contract:@contract',
  inventory,
  'purchase task',
)
stock(
  'equipment',
  'Enterprise assets',
  'EAM',
  'Model;Site;Serial number;Service date:date;Cost:money',
  inventory,
  'work_order',
)
stock(
  'stock',
  'Stockrooms',
  'STK',
  'Location;Product;On hand:number;Reorder point:number',
  inventory,
  'purchase',
)
const customer = define(csm, 'Customer Care')
customer(
  'case',
  'Customer cases',
  'CS',
  'Account:@account;Contact;Channel:Email|Phone|Chat|Portal;Product;Entitlement:@entitlement;Resolution:textarea',
  'New|Open|Awaiting customer|Solution proposed|Closed',
  'incident work_order knowledge task',
)
customer(
  'success',
  'Success plans',
  'CSP',
  'Account:@account;Health:Green|Amber|Red;Renewal:date;Objectives:textarea',
  'Draft|Active|Review|Closed',
  'case opportunity',
)
const crm = define(csm, 'Customer Care', 'data')
crm(
  'account',
  'Accounts',
  'ACC',
  'Industry;Contact;Email:email;Region;Parent account:@account',
  inventory,
  'case opportunity entitlement',
)
crm(
  'entitlement',
  'Entitlements',
  'ENT',
  'Account:@account;Product;Expires:date;Included cases:number',
  inventory,
  'case',
)
const employee = define(hr, 'People Ops', 'task', true)
employee(
  'hr_case',
  'HR cases',
  'HRC',
  'Employee;Service:Benefits|Payroll|Time off|Employee relations|Learning;Effective date:date',
  'New|Work in progress|Awaiting information|Closed',
  'hr_task',
)
employee(
  'journey',
  'Employee journeys',
  'JNY',
  'Employee*;Event:Onboarding|Transfer|Offboarding;Start:date;Manager;Location',
  'New|In progress|Completed',
  'hr_task',
)
employee('hr_task', 'HR tasks', 'HRT', 'Due date:date;Activity:Orientation|Equipment|Access|Documents')
employee(
  'safety',
  'Health & safety',
  'HSE',
  'Site;Reported:date;Category:Hazard|Observation|Incident;Corrective actions:textarea',
  'Reported|Investigating|Review|Closed',
  'hr_task',
)
const place = define(hr, 'Operations')
place(
  'workplace',
  'Workplace requests',
  'WPS',
  'Site;Space;Type:Repair|Cleaning|Move|Access;Requested date:date',
  queue,
  'work_order',
)
place(
  'reservation',
  'Reservations',
  'RSV',
  'Space*;Start*:datetime-local;End*:datetime-local;Attendees:number',
  'Booked|Checked in|Completed',
)
const risk = define(grc, 'Security', 'task', true)
risk(
  'risk',
  'Risks',
  'RSK',
  'Entity;Category:Operational|Financial|Compliance|Technology|AI;Likelihood:number;Impact:number;Response:Mitigate|Avoid|Transfer|Accept',
  'Draft|Assess|Respond|Monitor|Closed',
  'control issue audit',
)
risk(
  'control',
  'Controls',
  'CTL',
  'Objective;Entity;Evidence:textarea;Test result:Pass|Fail|Not tested;Next test:date',
  'Draft|Attest|Review|Monitor|Retired',
  'issue audit',
  'Review',
)
risk(
  'audit',
  'Audits',
  'AUD',
  'Scope:textarea;Start:date;End:date;Findings:textarea',
  'Plan|Fieldwork|Review|Closed',
  'issue control',
)
risk(
  'issue',
  'Remediation issues',
  'ISS',
  'Control:@control;Risk:@risk;Due date:date;Remediation:textarea',
  queue,
  'control',
)
risk(
  'policy',
  'Policies',
  'POL',
  'Effective:date;Review date:date;Policy text:textarea',
  'Draft|Review|Published|Retired',
  'control',
  'Review',
)
risk(
  'vendor',
  'Third-party assessments',
  'TPR',
  'Supplier:@supplier;Inherent risk:Low|Medium|High;Questionnaire:textarea;Score:number',
  review,
  'risk issue',
  'Review',
)
risk(
  'continuity',
  'Continuity plans',
  'BCP',
  'Service:@service;Recovery time (hours):number;Recovery point (hours):number;Last exercise:date;Recovery steps:textarea',
  review,
  'risk',
  'Review',
)
risk(
  'privacy',
  'Privacy requests',
  'DPR',
  'Request type:Access|Correction|Deletion|Objection;Due date:date;Decision:textarea',
  'Received|Validate|Fulfill|Closed',
)
const security = define(sec, 'Security', 'task', true)
security(
  'security',
  'Security incidents',
  'SIR',
  'Source;Configuration item:@ci;Category;Evidence:textarea;Lessons learned:textarea',
  'Draft|Analysis|Contain|Recover|Review|Closed',
  'security_task risk',
)
security('security_task', 'Response tasks', 'SIT', 'Due date:date;Evidence:textarea')
security(
  'access',
  'Access reviews',
  'ACR',
  'System;Identity;Entitlement;Expires:date',
  review,
  'security_task',
  'Review',
)
const plan = define(spm, 'Engineering')
plan(
  'idea',
  'Ideas',
  'IDEA',
  'Value:number;Effort:number;Sponsor',
  'Submitted|Review|Accepted|Closed',
  'demand',
)
plan(
  'demand',
  'Demands',
  'DMN',
  'Business case:textarea;Budget:money;Benefit:money;Score:number',
  'Draft|Submitted|Screening|Qualified|Approved|Completed',
  'project',
  'Qualified',
)
plan(
  'project',
  'Projects',
  'PRJ',
  'Portfolio;Sponsor;Start:date;End:date;Budget:money;Spend:money;Goal:@goal',
  'Pending|Planning|In progress|Review|Closed',
  'project_task epic allocation',
)
plan(
  'project_task',
  'Project tasks',
  'PTSK',
  'Start:date;End:date;Effort (hours):number;Progress (%):number',
  queue,
  'task',
)
plan(
  'goal',
  'Strategic goals',
  'GOAL',
  'Target:number;Actual:number;Unit;Due date:date',
  'Draft|Active|Completed',
  'project',
)
plan(
  'epic',
  'Epics',
  'EPIC',
  'Product;Target release:@release',
  'Backlog|In progress|Completed',
  'story',
)
plan(
  'story',
  'Stories',
  'STRY',
  'Points:number;Sprint;Acceptance criteria:textarea',
  'Backlog|Ready|In progress|Testing|Completed',
  'task',
)
plan(
  'allocation',
  'Resource plans',
  'RES',
  'Project:@project;Start:date;End:date;Hours:number;Rate:money',
  review,
  '',
  'Review',
)
define(spm, 'Engineering', 'data')(
  'application',
  'Business applications',
  'APP',
  'Business owner;Service:@service;Annual cost:money;Disposition:Invest|Tolerate|Migrate|Eliminate',
  inventory,
  'demand change',
)
const sale = define(sales, 'Sales')
sale(
  'lead',
  'Leads',
  'LEAD',
  'Company;Contact;Email:email;Source',
  'New|Contacted|Qualified|Closed',
  'opportunity account',
)
sale(
  'opportunity',
  'Opportunities',
  'OPP',
  'Account:@account;Amount:money;Probability (%):number;Close date:date',
  'Prospecting|Qualification|Proposal|Negotiation|Won',
  'quote order',
)
sale(
  'quote',
  'Quotes',
  'QTE',
  'Account:@account;Product;Quantity:number;Unit price:money;Discount (%):number;Expires:date',
  'Draft|Review|Approved|Sent|Accepted|Closed',
  'order',
  'Review',
)
sale(
  'order',
  'Sales orders',
  'ORD',
  'Account:@account;Product;Quantity:number;Amount:money;Delivery date:date',
  'New|Processing|Shipped|Delivered',
  'case work_order',
)
const fieldService = define(fsm, 'Field Services')
fieldService(
  'work_order',
  'Work orders',
  'WO',
  'Location;Asset:@asset;Start:datetime-local;End:datetime-local;Required skills;Completion notes:textarea',
  'Draft|Ready|Dispatched|In progress|Completed',
  'visit',
)
fieldService(
  'visit',
  'Field visits',
  'WOT',
  'Location;Start:datetime-local;End:datetime-local;Parts;Time spent (hours):number',
  'Pending|Assigned|Traveling|On site|Completed',
)
define(fsm, 'Field Services', 'data')(
  'contractor',
  'Contractors',
  'CON',
  'Territory;Skills;Rate:money;Available from:date',
  inventory,
  'visit',
)
const finance = define(buy, 'Finance')
finance(
  'sourcing',
  'Sourcing requests',
  'SRC',
  'Category;Budget:money;Supplier:@supplier;Due date:date',
  review,
  'purchase contract',
  'Review',
)
finance(
  'purchase',
  'Purchase orders',
  'PO',
  'Supplier:@supplier;Product;Quantity:number;Unit price:money;Delivery date:date',
  'Draft|Review|Ordered|Received|Closed',
  'invoice asset',
  'Review',
)
finance(
  'invoice',
  'Invoices',
  'INV',
  'Supplier:@supplier;Purchase order:@purchase;Amount:money;Due date:date',
  'Received|Matching|Review|Paid',
  '',
  'Review',
)
define(buy, 'Finance', 'data')(
  'supplier',
  'Suppliers',
  'SUP',
  'Contact;Email:email;Country;Category',
  'Proposed|Review|Active|Retired',
  'sourcing vendor',
  'Review',
)
define(buy, 'Finance', 'task', true)(
  'supplier_update',
  'Supplier profile changes',
  'SPC',
  'Supplier:@supplier;Contact;Email:email;Country',
  'Review|Applied',
  '',
  'Review',
)
const law = define(legal, 'Legal', 'task', true)
law(
  'legal',
  'Legal matters',
  'LGL',
  'Type:Advice|Contract|Dispute|IP;Jurisdiction;Due date:date',
  'Submitted|Triage|In progress|Closed',
  'contract',
)
law(
  'contract',
  'Contracts',
  'CTR',
  'Counterparty;Value:money;Start:date;End:date;Terms:textarea',
  'Draft|Review|Signing|Active|Expired',
  '',
  'Review',
)
const vertical = define(ind, 'Operations')
vertical(
  'network',
  'Network inventory',
  'NET',
  'Site;Circuit;Capacity:number;Used:number;Configuration item:@ci',
  inventory,
  'telecom outage',
)
vertical(
  'public',
  'Public service requests',
  'PSR',
  'Service;Location;Jurisdiction;Due date:date',
  'Received|Assigned|Inspection|Closed',
  'work_order',
)
vertical(
  'energy',
  'Sustainability metrics',
  'ESG',
  'Site;Reporting period:date;Energy (kWh):number;Emissions (tCO2e):number',
  'Draft|Review|Verified',
  '',
  'Review',
)
for (const [key, spec] of Object.entries(guides)) {
  define(spec.area, spec.group, 'task', spec.restricted)(
    key,
    spec.label,
    spec.prefix,
    spec.stages
      .map(([, f]) => f)
      .filter(Boolean)
      .join(';'),
    [spec.initial || 'Draft', ...spec.stages.map(([name]) => name)].join('|'),
    spec.links,
    spec.stages.some(([name]) => name === 'Review') ? 'Review' : undefined,
  )
}
export const catalog = [
  [
    'Laptop refresh',
    'Hardware',
    'Choose a new work laptop and arrange delivery.',
    '1299',
    'Infrastructure',
    'Model|MacBook Air|ThinkPad X1|Surface Laptop',
  ],
  [
    'Software license',
    'Software',
    'Get a license for a productivity or design tool.',
    '35',
    'Business Apps',
    'Application|Figma|Slack|Microsoft 365|Notion',
  ],
  [
    'Remote access',
    'Access',
    'Request secure access to internal resources.',
    '0',
    'Infrastructure',
    'Duration|30 days|90 days|1 year',
  ],
  [
    'External display',
    'Hardware',
    'Order a monitor for your workspace.',
    '320',
    'Service Desk',
    'Display|27-inch|32-inch',
  ],
  [
    'Shared mailbox',
    'Software',
    'Set up a team address and shared inbox.',
    '0',
    'Business Apps',
    'Mailbox name',
  ],
  [
    'Office access badge',
    'Workplace',
    'Order a first badge or replace a lost one.',
    '15',
    'Operations',
    'Office|San Francisco|New York|London',
  ],
  [
    'Mobile phone',
    'Hardware',
    'Request a company-managed phone.',
    '799',
    'Infrastructure',
    'Platform|iOS|Android',
  ],
  [
    'Ergonomic assessment',
    'Workplace',
    'Schedule a review of your workstation.',
    '0',
    'Operations',
    'Location',
  ],
  [
    'Team workspace',
    'Software',
    'Create a private project collaboration space.',
    '0',
    'Business Apps',
    'Project name',
  ],
].map(([name, category, summary, cost, group, options]) => ({
  name,
  category,
  summary,
  cost: Number(cost),
  group,
  options: options.split('|'),
}))
