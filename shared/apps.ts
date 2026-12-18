// Apps are versioned compositions. A package has no DDL and may have no playbook.
export const filters = ['Open', 'Critical', 'Unassigned', 'Overdue', 'Awaiting approval', 'All'] as const
export type Lens = { name: string; models: string[]; filter: (typeof filters)[number] }
export type Step = {
  completeAt?: string
  link?: number
  title: string
  model: string
  after: number[]
  group?: string
  hours?: number
  waitMinutes?: number
}
export type Application = {
  slug: string
  name: string
  purpose: string
  revision: number
  views: Lens[]
  steps: Step[]
  dependencies: string[]
}
export type RunStep = Step & {
  record?: string
  state: 'Waiting' | 'Scheduled' | 'Active' | 'Completed' | 'Blocked' | 'Canceled'
  started?: number
  ended?: number
  scheduled?: number
  attempt?: number
  notes?: string
}
export type Run = {
  id: string
  slug: string
  revision: number
  name: string
  actor: string
  created: number
  updated: number
  version: number
  state: 'Running' | 'Completed' | 'Blocked' | 'Canceled'
  steps: RunStep[]
}
const step = (title: string, model: string, after: number[] = [], hours = 24, group?: string): Step => ({
  title,
  model,
  after,
  hours,
  group,
})
const lens = (name: string, models: string, filter: Lens['filter'] = 'Open'): Lens => ({
  name,
  models: models.split(' '),
  filter,
})
const app = (
  slug: string,
  name: string,
  purpose: string,
  views: Lens[],
  steps: Step[],
): Application => ({ slug, name, purpose, revision: 1, dependencies: [], views, steps })
export const builtins: Application[] = [
  app(
    'restore',
    'Service recovery',
    'Coordinate responders, keep customers informed and follow through on the underlying cause.',
    [
      lens('Active disruptions', 'incident outage event'),
      lens('Urgent response', 'incident case event', 'Critical'),
      lens('Follow-up', 'problem change task'),
      lens('Service health', 'ci service monitor certificate', 'All'),
    ],
    [
      step('Restore service', 'incident', [], 4),
      step('Notify affected customers', 'task', [], 1, 'Customer Care'),
      { ...step('Review the underlying cause', 'problem', [0], 48), link: 0 },
      {
        ...step('Publish the recovery summary', 'knowledge', [0, 1, 2], 48),
        link: 2,
        completeAt: 'Published',
      },
    ],
  ),
  app(
    'first-day',
    'Employee onboarding',
    'Bring people, access, facilities and equipment together before the first day.',
    [
      lens('People', 'hr_case hr_task journey'),
      lens('Workplace', 'workplace reservation'),
      lens('Equipment', 'asset license', 'All'),
      lens('Waiting on a decision', 'hr_case access', 'Awaiting approval'),
    ],
    [
      step('Collect employment documents', 'hr_task', [], 48),
      step('Prepare equipment', 'task', [], 48, 'Infrastructure'),
      step('Set up the workspace', 'workplace', [], 48),
      step('Arrange orientation', 'hr_task', [0, 1, 2]),
    ],
  ),
  app(
    'launch',
    'Customer launch',
    'Hand off a new customer from sales to delivery and customer care.',
    [
      lens('Pipeline', 'lead opportunity quote'),
      lens('Delivery', 'order work_order visit'),
      lens('Customer care', 'case success'),
      lens('Relationships', 'account entitlement', 'All'),
    ],
    [
      step('Confirm account and entitlements', 'task', [], 8, 'Sales'),
      step('Schedule activation', 'task', [0], 24, 'Field Services'),
      step('Prepare training', 'task', [0], 24, 'Customer Care'),
      step('Run the customer handoff', 'case', [1, 2], 48),
    ],
  ),
  app(
    'procure',
    'Purchase to payment',
    'Track sourcing, approvals, delivery and exceptions before a payment is recorded.',
    [
      lens('Sourcing', 'sourcing supplier vendor supplier_update'),
      lens('Purchase orders', 'purchase'),
      lens('Invoice review', 'invoice'),
      lens('Needs approval', 'purchase invoice sourcing supplier_update', 'Awaiting approval'),
    ],
    [
      step('Confirm the sourcing decision', 'sourcing'),
      { ...step('Order and receive goods', 'purchase', [0], 120), link: 0, completeAt: 'Received' },
      { ...step('Match invoice and verify receipt', 'invoice', [1], 48), link: 1 },
    ],
  ),
  app(
    'release',
    'Product delivery',
    'Connect demand, sprint delivery and production readiness.',
    [
      lens('Discovery', 'idea demand goal'),
      lens('Portfolio', 'project project_task allocation'),
      lens('Backlog', 'epic story'),
      lens('Shipping', 'release change'),
    ],
    [
      step('Evaluate demand', 'demand'),
      { ...step('Plan implementation', 'project', [0], 120), link: 0 },
      step('Prepare acceptance criteria', 'story', [0], 48),
      step('Validate change window', 'change', [1, 2]),
      { ...step('Deliver the release', 'release', [3]), link: 3 },
    ],
  ),
  app(
    'assure',
    'Risk and assurance',
    'Assess risk, gather evidence and track control gaps to resolution.',
    [
      lens('Assessments', 'risk vendor audit ai_review'),
      lens('Controls', 'control policy'),
      lens('Exceptions', 'issue privacy regulation'),
      lens('Resilience', 'continuity'),
    ],
    [
      step('Scope the review', 'audit'),
      step('Evaluate exposure', 'risk', [0]),
      { ...step('Gather evidence', 'control', [0]), completeAt: 'Monitor' },
      step('Confirm remediation status', 'security_task', [1, 2]),
    ],
  ),
  app(
    'dispatch',
    'Field operations',
    'Plan technician visits and follow up on work across sites.',
    [
      lens('Ready to assign', 'work_order visit', 'Unassigned'),
      lens('In the field', 'work_order visit'),
      lens('Serviceable equipment', 'asset equipment stock contractor', 'All'),
      lens('Sites', 'retail manufacturing ot'),
    ],
    [
      step('Assess service requirements', 'task', [], 8, 'Field Services'),
      step('Dispatch field work', 'work_order', [0], 48),
      { ...step('Verify the result', 'task', [1], 8, 'Customer Care'), link: 1 },
    ],
  ),
  app(
    'response',
    'Security response',
    'Coordinate incident handling, review access and follow up on exposure.',
    [
      lens('Triage', 'security exposure'),
      lens('Follow-up work', 'security_task'),
      lens('Access reviews', 'access'),
    ],
    [
      step('Review incident report', 'security', [], 4),
      step('Review account access', 'access', [], 8),
      step('Document lessons learned', 'security_task', [0, 1]),
    ],
  ),
  app(
    'contracts',
    'Contract review',
    'Review agreements, collect sign-off and prepare the renewal plan.',
    [
      lens('Matters', 'legal'),
      lens('Agreements', 'contract'),
      lens('Due for review', 'contract legal', 'Overdue'),
    ],
    [
      step('Review legal request', 'legal'),
      { ...step('Confirm terms and signatures', 'contract', [0], 168), link: 0, completeAt: 'Active' },
    ],
  ),
  app(
    'operations',
    'Industry operations',
    'Manage specialized service work from network delivery to facilities and public services.',
    [
      lens('Networks', 'network telecom'),
      lens('Facilities', 'care workplace public safety'),
      lens('Commerce', 'dispute dispute_appeal retail manufacturing'),
      lens('Plants', 'ot energy equipment'),
    ],
    [],
  ),
  app(
    'frontline',
    'Front desk',
    'Route walk-up requests, find answers and keep fulfillment on track.',
    [
      lens('Walk-ins', 'walkup'),
      lens('Requests', 'request request_item catalog_task'),
      lens('Self-service', 'knowledge', 'All'),
      lens('Escalations', 'case incident', 'Overdue'),
    ],
    [],
  ),
  app(
    'estate',
    'Technology estate',
    'Review service dependencies, infrastructure cost and license utilization.',
    [
      lens('Architecture', 'application ci service', 'All'),
      lens('Inventory', 'asset equipment stock', 'All'),
      lens('Subscriptions', 'cloud license', 'All'),
      lens('Coverage', 'rotation certificate monitor', 'All'),
    ],
    [],
  ),
  app(
    'assurance',
    'Assurance reviews',
    'Review evidence, operational limits and exceptions before signing off.',
    [
      lens('Control monitoring', 'evidence authorization assessment classification'),
      lens('Impact tolerances', 'disruption'),
      lens('Security decisions', 'perimeter image_finding intelligence'),
      lens('Needs review', 'evidence authorization classification', 'Awaiting approval'),
      lens('Remediation', 'issue security_task'),
    ],
    [],
  ),
  app(
    'delivery-controls',
    'Delivery assurance',
    'Evaluate improvements, test a release and track the handoff to operations.',
    [
      lens('Process improvement', 'automation intake_design'),
      lens('Release readiness', 'pipeline promotion'),
      lens('Localization', 'translation'),
      lens('Employee development', 'growth'),
      lens('Awaiting sign-off', 'translation promotion', 'Awaiting approval'),
    ],
    [
      step('Assess the pipeline run', 'pipeline', [], 8),
      { ...step('Review the production handoff', 'promotion', [0], 24), link: 0 },
    ],
  ),
  app(
    'commercial',
    'Commercial operations',
    'Prepare pricing, qualify deals and resolve product escalations.',
    [
      lens('Products and agreements', 'product_offer agreement', 'All'),
      lens('Channel', 'partner outreach'),
      lens('Site proposals', 'connectivity'),
      lens('Investigations', 'product_issue'),
      lens('Commercial review', 'product_offer agreement partner', 'Awaiting approval'),
    ],
    [],
  ),
  app(
    'sites',
    'Site operations',
    'Coordinate infrastructure placement, capacity tests and technology investment.',
    [
      lens('Installation', 'plant rack'),
      lens('Performance checks', 'experience circuit_test'),
      lens('Investments', 'store_plan cloud_move'),
      lens('Entitlements', 'allocation_pool'),
      lens(
        'Late work',
        'plant rack experience circuit_test store_plan cloud_move allocation_pool',
        'Overdue',
      ),
    ],
    [],
  ),
]
export function criteria(view: Lens) {
  const filter: Record<string, string> = { models: view.models.join(',') }
  if (view.filter === 'Overdue') filter.status = 'overdue'
  else if (view.filter === 'Awaiting approval') filter.approval = 'Pending'
  else if (view.filter !== 'All') filter.status = 'open'
  if (view.filter === 'Critical') filter.priority = '1'
  if (view.filter === 'Unassigned') filter.owner = '-'
  return filter
}
