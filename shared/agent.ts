import type { Choice, UsageRecord } from './specialists.ts'
import { isExternal, isTechnician, hasDuty, participantActions } from './participation.ts'
import type { Duty } from './participation.ts'
import type { Person, Item } from './model.ts'
export type PlanStep = { action: string; target: string; data: Record<string, unknown> }
export type Source = { id: string; title: string; state: string }
export type Result = { label: string; record?: string; route?: string }
export type Impact = {
  cost?: number
  id?: string
  title: string
  table: string
  state: string
  group: string
  owner: string
  approval: string
}
export type Operations = {
  jobs: { failed: number; overdue: number }
  counts: { active: number; completed: number; failures: number; aiInFlight: number }
  workers: { name: string; at: number }[]
  agentConfigured: boolean
  agentEnabled: boolean
  model?: string
  requests: number
  actions: { actor: string; verb: string; at: number }[]
}
export type Message = {
  automation?: import('./automations.ts').Rule
  designing?: boolean
  handoff?:
    | { kind: 'calendar' | 'transfer'; id: string }
    | { kind: 'migration' }
    | {
        kind: 'business'
        page:
          | 'company'
          | 'expenses'
          | 'hiring'
          | 'time'
          | 'leave'
          | 'moves'
          | 'staging'
          | 'leads'
          | 'forecast'
          | 'ledger'
        query?: string
      }
  usage?: UsageRecord
  prompt: string
  answer: string
  sources: Source[]
  tools: string[]
  plan: PlanStep[]
  impact?: Impact[]
  configuration?: string
  results?: Result[]
  status: 'answered' | 'proposed' | 'applied' | 'dismissed'
  provider: 'OpenAI' | 'Local'
  at: number
}
export type Thread = {
  specialist?: Pick<Choice, 'id' | 'version' | 'name'>
  id: string
  context?: string
  version: number
  title: string
  messages: Message[]
}
export type AgentSummary = {
  remaining?: { monthly: number; personal: number }
  specialists?: Choice[]
  connected: boolean
  paused?: boolean
  model?: string
  threads: { id: string; title: string; updated: number }[]
}
export function suggestions(user: Person, id?: string, record?: Item, duty?: Duty, staff = false) {
  if (id) {
    const prompts = ['Brief me on ' + id]
    if (staff && record && ['incident', 'case'].includes(record.table))
      prompts.push('Find similar cases for ' + id)
    if (record?.table === 'incident') prompts.push('Explain service clock for ' + id)
    if (
      staff &&
      record?.table === 'lead' &&
      record.state === 'Qualified' &&
      (user.role === 'admin' || hasDuty(user, 'sales'))
    )
      prompts.push('Convert ' + id)
    if (staff && record?.table === 'account') prompts.push('Customer overview ' + id)
    if (
      record?.approval === 'Pending' &&
      staff &&
      (user.role === 'admin' ||
        (user.approvals ? user.approvals.includes(record.table) : user.role === 'approver'))
    )
      prompts.unshift('Summarize approval ' + id)
    if (!record || record.id !== id || record.ended) return prompts
    const actions = participantActions(record, user)
    if (actions.includes('travel')) prompts.push('Start travel for ' + id)
    if (actions.includes('arrive')) prompts.push('Arrive on site for ' + id)
    if (actions.includes('checkin')) prompts.push('Check in for ' + id)
    if (actions.includes('acknowledge')) prompts.push('Acknowledge order ' + id)
    if (actions.includes('reply')) prompts.push('Help me reply to ' + id)
    if (actions.includes('finish')) prompts.push('Help me complete ' + id)
    if (
      actions.some((action) => action !== 'withdraw') ||
      (isExternal(user) && record.table !== 'case') ||
      (!staff && hasDuty(user, 'payables') && ['purchase', 'supplier'].includes(record.table))
    )
      return prompts
    prompts.push('Add a comment to ' + id + ' saying I am following up today.')
    if (staff && record.owner !== user.name && record.approval !== 'Pending')
      prompts.push('Assign ' + id + ' to me')
    return prompts
  }
  if (duty === 'assets')
    return ['Review hardware warranties', 'Review software licenses', 'Show my work']
  if (duty === 'sustainability') return ['Compare verified emissions', 'Show my work']
  if (duty === 'operations')
    return [
      'Check service health',
      'Review cloud budgets',
      ...(hasDuty(user, 'service_desk') ? ['Who is on call?'] : []),
      'Find overdue work',
    ]
  if (duty === 'portfolio')
    return ['Compare portfolio scenarios', 'Review business applications', 'Find overdue work']
  if (duty === 'workplace') return ['Show workplace requests', 'Show room bookings', 'Show my work']
  if (duty === 'sales' || hasDuty(user, 'sales'))
    return ['Show sales forecast', 'Show sent quotes', 'Show accepted quotes', 'Show open orders']
  if (duty === 'buyer')
    return ['Show my purchase orders', 'Show profile changes', 'Brief me on pending approvals']
  if (duty === 'service_desk')
    return ['Show open incidents', 'Find urgent unassigned work', 'Find overdue work']
  if (duty === 'fulfillment') return ['Show fulfillment tasks', 'Show my work', 'Find overdue work']
  if (isExternal(user))
    return user.external?.kind === 'supplier'
      ? ['Show my purchase orders', 'Show my invoices', 'Show my company profile']
      : user.external?.purchasing
        ? ['Show open cases', 'Show my quotes', 'Show my sales orders']
        : ['Show open cases', 'Cases waiting for my reply', 'Report a product issue']
  if (isTechnician(user)) return ['Show my visits', 'Show visits on site']
  if (hasDuty(user, 'dispatcher')) return ['Find visits to dispatch', 'Show assigned visits']
  if (hasDuty(user, 'customer_support'))
    return ['Show open cases', 'Cases waiting for my reply', 'Find overdue work']
  if (hasDuty(user, 'people_ops')) return ['Show HR cases', 'Show workplace requests', 'Show my work']
  if (hasDuty(user, 'payables')) return ['Show my invoices', 'Find overdue work']
  const person = user.delegations?.find((d) => d.services.includes('catalog'))?.person
  if (person && user.role === 'employee')
    return ['Show my requests', 'Request a laptop refresh for ' + person, 'Request a laptop refresh']
  switch (user.role) {
    case 'employee':
      return [
        'Show my requests',
        'Request a laptop refresh',
        'Report an issue with my printer',
        'Show my leave balance',
      ]
    case 'approver':
      return [
        'Brief me on pending approvals',
        'Show my work',
        'Find overdue work',
        ...(user.group === 'Finance' ? ['Show trial balance'] : ['Review my transfer approvals']),
      ]
    case 'developer':
      return ['Build a site opening app', 'List application versions', 'Describe the incident model']
    case 'admin':
      return [
        'What should I work on today?',
        'Show operational exceptions',
        'Assess an incident migration',
        'Create an equipment loans model',
        'Start employee onboarding for London',
        'Show sales forecast',
        'Review incident staging',
      ]
    default:
      return ['Show my work', 'Find urgent unassigned work', 'Find overdue work']
  }
}
