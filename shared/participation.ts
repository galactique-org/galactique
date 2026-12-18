import type { Item, Person } from './model.ts'

// Product responsibilities are additive and independent of platform administration.
// A team constraint on a private model still applies to every grant.
export const duties = {
  service_desk: ['Service desk', 'incident problem change walkup task knowledge ci service'],
  fulfillment: ['Request fulfillment', 'request request_item catalog_task'],
  customer_support: ['Customer support', 'case account entitlement success knowledge product_issue'],
  people_ops: ['HR service center', 'hr_case journey hr_task safety growth'],
  workplace: ['Workplace services', 'reservation workplace'],
  dispatcher: ['Dispatch board', 'work_order visit contractor asset'],
  technician: ['My field visits', ''],
  buyer: ['Purchasing', 'sourcing purchase supplier stock supplier_update'],
  payables: ['Accounts payable', 'invoice'],
  operations: [
    'IT operations',
    'ci service monitor event outage rotation certificate cloud experience rack cloud_move',
  ],
  sustainability: ['Sustainability', 'energy'],
  assets: ['Asset management', 'asset license equipment stock allocation_pool'],
  security: [
    'Security operations',
    'security security_task exposure access perimeter image_finding intelligence',
  ],
  compliance: [
    'Risk and compliance',
    'risk control audit issue policy vendor continuity privacy regulation ai_review evidence authorization disruption assessment classification',
  ],
  portfolio: ['Portfolio management', 'idea demand project project_task goal allocation application'],
  delivery: [
    'Product delivery',
    'epic story release project_task promotion pipeline automation translation intake_design',
  ],
  sales: [
    'Sales operations',
    'lead opportunity quote order account product_offer agreement partner outreach connectivity',
  ],
  disputes: ['Dispute investigations', 'dispute dispute_appeal'],
  facility_services: ['Facility services', 'care'],
  warranty: ['Warranty claims', 'manufacturing'],
  industry: ['Industry operations', 'plant circuit_test store_plan ot retail network telecom'],
  counsel: ['Legal services', 'legal contract'],
}
export type Duty = keyof typeof duties
export const delegateServices = ['catalog', 'incident', 'workplace', 'hr'] as const
export type Service = (typeof delegateServices)[number]
export type Profile = {
  duties?: Duty[]
  approvals?: string[]
  delegations?: { person: string; services: Service[] }[]
  external?: {
    kind: 'contact' | 'customer_admin' | 'consumer' | 'supplier'
    organization?: string
    purchasing?: boolean
  }
}
export const dutyModels = (key: Duty) => duties[key][1].split(' ').filter(Boolean)
export const hasDuty = (u: Person, duty: Duty) => !!u.duties?.includes(duty)
export const isExternal = (u: Person) => u.role === 'external'
export const isTechnician = (u: Person) => hasDuty(u, 'technician')
export const canRepresent = (u: Person, person: string, service: Service) =>
  !isExternal(u) &&
  (person === u.name ||
    !!u.delegations?.some((d) => d.person === person && d.services.includes(service)))
export const serviceFor = (k: string): Service | undefined =>
  k === 'incident'
    ? 'incident'
    : ['request', 'request_item'].includes(k)
      ? 'catalog'
      : ['workplace', 'reservation'].includes(k)
        ? 'workplace'
        : k === 'hr_case'
          ? 'hr'
          : undefined
export const intake = [
  'incident',
  'hr_case',
  'case',
  'workplace',
  'reservation',
  'legal',
  'safety',
  'privacy',
]
export const techStates = ['Assigned', 'Traveling', 'On site', 'Completed']
export const techAccess = (r: Item, u: Person) =>
  isTechnician(u) && r.table === 'visit' && r.owner === u.name && techStates.includes(r.state)
export const outsideModels = (u: Person) =>
  u.external?.kind === 'supplier'
    ? ['purchase', 'invoice', 'supplier', 'supplier_update']
    : u.external?.purchasing
      ? ['case', 'quote', 'order']
      : ['case']
export const externalLabels = {
  contact: 'Customer support',
  consumer: 'Personal support',
  customer_admin: 'Account support',
  supplier: 'Supplier portal',
}
export const externalFields: Record<string, string[]> = {
  quote: ['Product', 'Quantity', 'Unit price', 'Discount (%)', 'Expires'],
  order: ['Product', 'Quantity', 'Amount', 'Delivery date'],
  case: ['Product', 'Channel', 'Resolution'],
  supplier: ['Contact', 'Email', 'Country', 'Category'],
  supplier_update: ['Contact', 'Email', 'Country'],
  purchase: ['Product', 'Quantity', 'Unit price', 'Delivery date'],
  invoice: ['Purchase order', 'Amount', 'Due date'],
}
// Access paths are evaluated in memory and compiled to parameterized SQL.
// All dimensions are application-defined. No user-provided column expressions.
export type Term =
  'id' | 'requester' | 'owner' | 'state' | 'delegatedBy' | 'account' | 'supplier' | 'audience' | 'buyer'
type Predicate = { key: Term; values: string[]; exclude?: boolean }
export type Path = { models: string[]; tests: Predicate[] }
export function participantPaths(u: Person, portal: string[]): Path[] {
  const eq = (key: Term, ...values: string[]): Predicate => ({ key, values })
  const self = eq('requester', u.name)
  if (isExternal(u)) {
    const kind = u.external?.kind,
      org = u.external?.organization
    if (kind === 'consumer') return [{ models: ['case'], tests: [self, eq('account', '')] }]
    if (!org) return []
    if (kind === 'supplier')
      return [
        { models: ['supplier'], tests: [eq('id', org), eq('state', 'Active')] },
        { models: ['supplier_update'], tests: [eq('supplier', org)] },
        {
          models: ['purchase'],
          tests: [eq('supplier', org), eq('state', 'Ordered', 'Received', 'Closed')],
        },
        { models: ['invoice'], tests: [eq('supplier', org)] },
      ]
    if (kind === 'customer_admin' || kind === 'contact') {
      const paths: Path[] = [
        { models: ['case'], tests: [eq('account', org), ...(kind === 'contact' ? [self] : [])] },
      ]
      if (u.external?.purchasing) {
        const signed = [self, eq('account', org), eq('buyer', u.name)]
        paths.push(
          {
            models: ['quote'],
            tests: [...signed, eq('state', 'Sent', 'Accepted', 'Closed', 'Declined')],
          },
          { models: ['order'], tests: signed },
        )
      }
      return paths
    }
    return []
  }
  const paths: Path[] = [
    { models: portal.filter((k) => k !== 'knowledge'), tests: [self] },
    {
      models: ['knowledge'],
      tests: [eq('state', 'Published'), { ...eq('audience', 'Agents'), exclude: true }],
    },
  ]
  for (const d of u.delegations || []) {
    const models = ['request', 'request_item', 'workplace', 'reservation', 'incident'].filter((k) =>
      d.services.includes(serviceFor(k)!),
    )
    if (models.length)
      paths.push({ models, tests: [eq('delegatedBy', u.name), eq('requester', d.person)] })
  }
  if (hasDuty(u, 'payables')) paths.push({ models: ['supplier', 'purchase'], tests: [] })
  if (isTechnician(u))
    paths.push({ models: ['visit'], tests: [eq('owner', u.name), eq('state', ...techStates)] })
  return paths
}
export function matchesPath(r: Item, paths: Path[]) {
  const values: Record<Term, string> = {
    id: r.id,
    buyer: r.buyer || '',
    requester: r.requester,
    owner: r.owner,
    state: r.state,
    delegatedBy: r.delegatedBy || '',
    account: r.fields.Account || '',
    supplier: r.fields.Supplier || '',
    audience: r.fields.Audience || '',
  }
  return paths.some(
    (p) =>
      p.models.includes(r.table) &&
      p.tests.every((t) => t.values.includes(values[t.key]) !== !!t.exclude),
  )
}
export const requesterLabel = (k: string) =>
  (
    ({
      quote: 'Quote recipient',
      order: 'Order contact',
      case: 'Customer contact',
      hr_case: 'Opened for',
      incident: 'Caller',
      reservation: 'Reserved for',
      workplace: 'Service recipient',
      request: 'Requested for',
      request_item: 'Requested for',
      catalog_task: 'Requested for',
      visit: 'Service contact',
      work_order: 'Service contact',
      legal: 'Client',
      purchase: 'Requisitioner',
      invoice: 'Submitted by',
    }) as Record<string, string>
  )[k] || 'Requested by'
export const actions = {
  withdraw: 'Withdraw request',
  confirmFix: 'Confirm resolution',
  reopen: 'Reopen incident',
  acceptQuote: 'Accept quote',
  declineQuote: 'Decline quote',
  travel: 'Start travel',
  arrive: 'Arrive on site',
  finish: 'Complete visit',
  accept: 'Accept solution',
  decline: 'Request more work',
  reply: 'Send information',
  checkin: 'Check in',
  release: 'Release reservation',
  acknowledge: 'Confirm order',
  invoice: 'Submit invoice',
}
export type ActionKey = keyof typeof actions
export function participantActions(r: Item, u: Person): ActionKey[] {
  if (r.ended) return []
  if (
    !isExternal(u) &&
    r.requester === u.name &&
    !r.parent &&
    !r.chat &&
    ((r.table === 'request' && r.state === 'Requested') ||
      (r.table === 'incident' && r.state === 'New' && r.openedBy === u.name && !r.owner))
  )
    return ['withdraw']
  if (techAccess(r, u))
    return r.state === 'Assigned'
      ? ['travel']
      : r.state === 'Traveling'
        ? ['arrive']
        : r.state === 'On site'
          ? ['finish']
          : []
  if (r.table === 'quote' && u.external?.purchasing && u.name === r.requester && r.state === 'Sent')
    return ['acceptQuote', 'declineQuote']
  const mine = r.requester === u.name || u.external?.kind === 'customer_admin'
  if (r.table === 'incident' && r.state === 'Resolved' && r.requester === u.name)
    return ['confirmFix', 'reopen']
  if (r.table === 'case' && mine && r.state === 'Solution proposed') return ['accept', 'decline']
  if (
    mine &&
    ((r.table === 'case' && r.state === 'Awaiting customer') ||
      (r.table === 'hr_case' && r.state === 'Awaiting information') ||
      (r.table === 'incident' && r.state === 'On hold'))
  )
    return ['reply']
  if (r.table === 'reservation' && r.state === 'Booked' && mine) return ['checkin', 'release']
  if (r.table === 'purchase' && u.external?.kind === 'supplier') {
    if (r.state === 'Ordered' && !r.acknowledged) return ['acknowledge']
    if (r.state === 'Received' && !r.invoice) return ['invoice']
  }
  return []
}
