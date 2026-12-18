import { dutyModels, hasDuty, externalFields, isExternal, isTechnician } from './participation.ts'
import type { Profile } from './participation.ts'
export const priorities = ['Critical', 'High', 'Moderate', 'Low'] as const
export const groups = [
  'Service Desk',
  'Infrastructure',
  'Business Apps',
  'People Ops',
  'Field Services',
  'Customer Care',
  'Finance',
  'Security',
  'Legal',
  'Operations',
  'Engineering',
  'Sales',
]
export type Person = Profile & {
  name: string
  group: string
  role: string
  managed?: boolean
  models?: string[]
}
export const people: Person[] = [
  { name: 'Alex Morgan', group: 'Service Desk', role: 'admin' },
  { name: 'Maya Chen', group: 'Infrastructure', role: 'approver' },
  { name: 'James Wilson', group: 'Service Desk', role: 'agent' },
  { name: 'Priya Shah', group: 'Business Apps', role: 'agent' },
  { name: 'Owen Reed', group: 'People Ops', role: 'approver' },
  { name: 'Nina Park', group: 'Customer Care', role: 'agent', duties: ['customer_support'] },
  { name: 'Leo Silva', group: 'Security', role: 'agent' },
  { name: 'Zoe Brooks', group: 'Finance', role: 'approver' },
  { name: 'Sam Taylor', group: 'Operations', role: 'employee' },
  { name: 'Eli Ross', group: 'Legal', role: 'agent' },
  { name: 'Daniel Kim', group: 'Field Services', role: 'agent' },
  { name: 'June Patel', group: 'Sales', role: 'agent' },
  { name: 'Anya Patel', group: 'Engineering', role: 'agent' },
  { name: 'Ada Young', group: 'Operations', role: 'agent' },
  {
    name: 'Morgan Lee',
    group: 'Operations',
    role: 'employee',
    delegations: [{ person: 'Sam Taylor', services: ['catalog', 'incident', 'workplace', 'hr'] }],
  },
  {
    name: 'Cameron Blake',
    role: 'external',
    group: 'Northwind Labs',
    external: { kind: 'contact', organization: 'ACC1000005', purchasing: true },
  },
  {
    name: 'Avery Stone',
    role: 'external',
    group: 'Northwind Labs',
    external: { kind: 'customer_admin', organization: 'ACC1000005' },
  },
  { name: 'Jules Rivera', role: 'external', group: 'Personal account', external: { kind: 'consumer' } },
  {
    name: 'Grace Lee',
    role: 'external',
    group: 'Alpine Electronics',
    external: { kind: 'supplier', organization: 'SUP1000008' },
  },
  { name: 'Harper Mills', role: 'agent', group: 'Field Services', duties: ['dispatcher'] },
  { name: 'Kai Martin', role: 'agent', group: 'Field Services', duties: ['technician'] },
  { name: 'Taylor Singh', role: 'agent', group: 'People Ops', duties: ['people_ops', 'workplace'] },
  {
    name: 'Robin Diaz',
    role: 'agent',
    group: 'Finance',
    duties: ['buyer'],
    approvals: ['supplier_update', 'purchase'],
  },
  { name: 'Jordan Cole', role: 'agent', group: 'Sales', duties: ['sales'] },
  { name: 'Sasha Ford', role: 'agent', group: 'Finance', duties: ['payables'] },
  {
    name: 'Reese Patel',
    group: 'Service Desk',
    role: 'agent',
    duties: ['operations', 'service_desk', 'customer_support'],
  },
  { name: 'Chris Baker', group: 'Security', role: 'agent', duties: ['compliance'] },
  { name: 'Morgan Ellis', group: 'Operations', role: 'agent', duties: ['assets'] },
  { name: 'Casey Wong', group: 'Operations', role: 'agent', duties: ['sustainability'] },
  { name: 'Alexis Grant', group: 'Business Apps', role: 'agent', duties: ['portfolio'] },
  { name: 'Riley Park', group: 'Engineering', role: 'developer' },
]

export const publicFields: Record<string, string[]> = {
  incident: ['Category'],
  legal: ['Type', 'Jurisdiction', 'Due date'],
  safety: ['Site', 'Reported', 'Category'],
  privacy: ['Request type', 'Due date'],
  case: ['Contact', 'Channel', 'Product'],
  hr_case: ['Service', 'Effective date'],
  workplace: ['Site', 'Space', 'Type', 'Requested date'],
  reservation: ['Space', 'Start', 'End', 'Attendees'],
  request: ['Requested for', 'Cost', 'Delivery location'],
  request_item: ['Catalog item', 'Quantity', 'Cost', 'Details'],
  knowledge: ['Category', 'Audience', 'Keywords', 'Format', 'Feature for team'],
}
export function visibleFields(schema: Schema, user: Person) {
  if (isExternal(user)) return schema.fields.filter((f) => externalFields[schema.key]?.includes(f.label))
  if (
    (isTechnician(user) && schema.key === 'visit') ||
    (hasDuty(user, 'payables') && ['purchase', 'supplier'].includes(schema.key))
  )
    return schema.fields
  if (mayWork(schema, user) || (!user.managed && !user.duties && !user.delegations)) return schema.fields
  return schema.fields.filter((f) => publicFields[schema.key]?.includes(f.label))
}
export type Field = { label: string; type: string; options?: string[]; required?: boolean; ref?: string }
export type Schema = {
  key: string
  label: string
  prefix: string
  area: string
  group: string
  states: string[]
  fields: Field[]
  gate?: string
  private?: boolean
  custom?: boolean
  kind: 'task' | 'data' | 'article'
  links: string[]
  sla?: number
}
export type Item = {
  id: string
  table: string
  title: string
  description: string
  state: string
  priority: number
  group: string
  owner: string
  requester: string
  openedBy?: string
  delegatedBy?: string
  confirmation?: {
    status: 'Pending' | 'Confirmed' | 'Missing' | 'Reviewed'
    requested: number
    answered?: number
    reviewed?: number
  }
  exercise?: { at: number; passed: boolean; hours: number; loss: number }
  chat?: {
    started: number
    source: 'Direct' | 'Agent'
    pickedUp?: number
    firstResponse?: number
    finished?: number
    score?: number
  }
  timer?: import('./incident-clock.ts').IncidentTimer
  supplierVersion?: number
  buyer?: string
  acknowledged?: number
  invoice?: string
  created: number
  updated: number
  version: number
  due: number
  paused: number
  ended: number
  fields: Record<string, string>
  parent: string
  related: string[]
  approval: string
  resolution: string
}
export type Draft = Partial<
  Pick<
    Item,
    | 'title'
    | 'description'
    | 'priority'
    | 'group'
    | 'owner'
    | 'requester'
    | 'parent'
    | 'fields'
    | 'related'
  >
>
export type DecisionRow = { equals: string; group: string; priority?: string }
export type Action = {
  kind: 'assign' | 'route' | 'priority' | 'create' | 'note' | 'notify' | 'decide'
  value: string
  rows?: DecisionRow[]
  title?: string
}
export type Flow = {
  id: string
  name: string
  table: string
  when: 'created' | 'updated' | 'transition' | 'breached'
  condition: string
  equals: string
  actions: Action[]
  active: boolean
}
export type Entry = {
  id: number
  record: string
  at: number
  actor: string
  kind: string
  text: string
  internal: boolean
  file?: string
}
export type Snapshot = {
  outstanding?: { equipment: number; feedback: number }
  directory: Person[]
  counts: Record<string, { open: number; mine: number; total: number; pending: number }>
  items: Item[]
  schemas: Schema[]
  user: Person
  flows: Flow[]
  events: Entry[]
  settings: Settings
}
export type Settings = { favorites: string[]; read: number; views: { name: string; route: string }[] }
export const hour = 3600000,
  day = 24 * hour
export const closedStates = [
  'Completed',
  'Canceled',
  'Closed',
  'Rejected',
  'Retired',
  'Won',
  'Lost',
  'Fulfilled',
  'Published',
  'Decommissioned',
  'Expired',
  'Paid',
  'Delivered',
  'Implemented',
  'Remediated',
  'Archived',
  'Verified',
]
export const done = (r: Item) => !!r.ended
export const overdue = (r: Item, t = Date.now()) => !!r.due && (r.paused || r.ended || t) > r.due
export const activeAt = (r: Item, t: number) => r.created <= t && (!r.ended || r.ended > t)
export function next(s: Schema, r: Item) {
  if (r.approval === 'Pending' || ['Canceled', 'Rejected'].includes(r.state)) return []
  if (s.key === 'incident') {
    return (
      (
        {
          New: ['In progress'],
          'In progress': ['On hold', 'Resolved'],
          'On hold': ['In progress', 'Resolved'],
          Resolved: ['Closed', 'In progress'],
        } as Record<string, string[]>
      )[r.state] || []
    )
  }
  if (s.key === 'quote' && r.state === 'Sent' && r.buyer) return []
  if (s.key === 'case' && r.state === 'Open') return ['Awaiting customer', 'Solution proposed']
  if (s.key === 'hr_case' && r.state === 'Work in progress') return ['Awaiting information', 'Closed']
  if (['knowledge', 'policy'].includes(s.key) && r.state === 'Published') return ['Draft', 'Retired']
  if (done(r)) return []
  let steps = s.states
  if (s.key === 'change' && r.fields.Type === 'Standard')
    steps = steps.filter((v) => !['Assess', 'Authorize'].includes(v))
  if (s.key === 'change' && r.fields.Type === 'Emergency') steps = steps.filter((v) => v !== 'Assess')
  const options = steps.slice(steps.indexOf(r.state) + 1, steps.indexOf(r.state) + 2)
  if (s.key === 'opportunity') options.push('Lost')
  return options
}
export function mayWork(s: Schema, u: Person) {
  if (isExternal(u)) return false
  if (u.role === 'admin') return true
  if (s.private && s.group !== u.group) return false
  if (u.duties?.some((d) => dutyModels(d).includes(s.key))) return true
  return u.role !== 'employee' && ((!u.managed && !u.duties && !u.models) || !!u.models?.includes(s.key))
}
export const assignable = (s: Schema, u: Person) =>
  mayWork(s, u) || (s.key === 'visit' && isTechnician(u))
export const canApprove = (s: Schema, u: Person) =>
  mayWork(s, u) &&
  (s.key !== 'supplier_update' ||
    u.role === 'admin' ||
    hasDuty(u, 'buyer') ||
    u.models?.includes('supplier') ||
    (!u.managed && !u.duties && !u.models)) &&
  (u.role === 'admin' || (u.approvals ? u.approvals.includes(s.key) : u.role === 'approver'))
export const textOf = (r: Item) =>
  [r.id, r.title, r.description, r.state, r.group, r.owner, r.requester, ...Object.values(r.fields)]
    .join(' ')
    .toLowerCase()
export function field(label: string, type = 'text', opts?: string[]): Field {
  const required = label.endsWith('*')
  return {
    label: label.replace(/\*$/, ''),
    type: type.startsWith('@') ? 'reference' : type,
    required,
    ...(type.startsWith('@') ? { ref: type.slice(1) } : {}),
    ...(opts ? { options: opts } : {}),
  }
}
