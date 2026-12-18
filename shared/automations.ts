import { groups, priorities } from './model.ts'

// The same event descriptions drive discovery, the draft assistant, examples and dispatch.
export const events = {
  'incident.created': {
    table: 'incident',
    when: 'created',
    label: 'An incident is opened',
    domain: 'Incident response',
    example:
      'When a critical incident is opened, route it to Infrastructure and create a task for Service Desk called "Check customer impact".',
    context: 'Uses the priority at creation, including priority derived from impact and urgency.',
  },
  'incident.resolved': {
    table: 'incident',
    when: 'transition',
    label: 'An incident is resolved',
    domain: 'Incident response',
    example:
      'When a critical incident is resolved, create a task for Engineering called "Review the root cause".',
    context: 'Reopening and resolving the same incident will not repeat this rule.',
  },
  'journey.onboarding': {
    table: 'journey',
    when: 'created',
    label: 'An onboarding journey starts',
    domain: 'Onboarding',
    example:
      'When onboarding starts, create a task for People Ops called "Confirm the first-week buddy".',
    context:
      'The journey already adds equipment, access and orientation. Extra tasks stay private in People Ops and must finish before the journey closes.',
  },
  'purchase.review': {
    table: 'purchase',
    when: 'transition',
    label: 'A purchase order enters review',
    domain: 'Purchasing',
    example:
      'When a purchase order over $5,000 enters review, create a task for Finance called "Check the budget".',
    context:
      'Uses quantity × unit price in USD. The usual approval still applies. A follow-up task does not block approval.',
  },
  'purchase.received': {
    table: 'purchase',
    when: 'transition',
    label: 'A purchase order is received',
    domain: 'Purchasing',
    example:
      'When a purchase order is received, create a task for Finance called "Match the supplier invoice".',
    context: 'Runs when the order reaches Received. Partial receipts do not qualify.',
  },
  'invoice.received': {
    table: 'invoice',
    when: 'created',
    label: 'An invoice is created',
    domain: 'Payables',
    example:
      'When an invoice over $2,000 is received, create a task for Finance called "Verify the purchase order".',
    context: 'Uses the invoice amount in USD. Matching and payment decisions stay with the reviewer.',
  },
} as const
export type EventKey = keyof typeof events
export const eventKeys = Object.keys(events) as EventKey[]
export const isIncident = (e: EventKey) => events[e].table === 'incident'
export const isFinancial = (e: EventKey) => ['purchase', 'invoice'].includes(events[e].table)
export const teamChoices = (event: EventKey) =>
  event === 'journey.onboarding' ? ['People Ops'] : groups
export type Rule = {
  name: string
  event: EventKey
  priority: number
  amount: number | null
  comparison: 'over' | 'at least'
  route: string
  tasks: { team: string; title: string }[]
  notice: string
}
export type LiveRule = {
  id: string
  revision: number
  active: boolean
  spec: Rule
  by: string
  at: number
}
export type Automation = {
  id: string
  version: number
  author: string
  spec: Rule
  updated: number
  state: 'Draft' | 'Submitted' | 'Published' | 'Returned'
  feedback?: string
  live?: LiveRule
}
export type RunEvidence = {
  id: number
  automation: string
  at: number
  revision: number
  record: string
  outputs: string[]
  text: string
}
export type AutomationDesk = { rules: Automation[]; runs: RunEvidence[]; admin: boolean }
export type Sample = { event: EventKey | 'journey.offboarding'; priority: number; amount: number | null }
export function condition(r: Rule) {
  if (isIncident(r.event) && r.priority) return priorities[r.priority - 1] + ' priority only'
  if (isFinancial(r.event) && r.amount !== null) return 'Total ' + r.comparison + ' ' + usd(r.amount)
  return 'Every matching record'
}
export function usd(n: number) {
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}
export function effects(r: Rule) {
  return [
    ...(r.route ? ['Route to ' + r.route] : []),
    ...r.tasks.map(
      (t) =>
        'Create ' +
        (r.event === 'journey.onboarding' ? 'a private HR task' : 'a task') +
        ' for ' +
        t.team +
        ' · ' +
        t.title,
    ),
    ...(r.notice ? ['Post in Activity · ' + r.notice] : []),
  ]
}
export function describe(r: Rule) {
  return [events[r.event].label, condition(r), ...effects(r)].join('\n')
}
export function blankRule(event: EventKey): Rule {
  return {
    event,
    name: events[event].domain + ' follow-up',
    priority: 0,
    amount: null,
    comparison: 'over',
    route: '',
    tasks: [],
    notice: '',
  }
}
export function matches(r: Rule, s: Sample) {
  if (r.event !== s.event) return false
  if (isIncident(r.event)) return !r.priority || s.priority === r.priority
  if (r.amount === null) return true
  return (
    s.amount !== null &&
    Number.isFinite(s.amount) &&
    (r.comparison === 'over' ? s.amount > r.amount : s.amount >= r.amount)
  )
}
export function examples(r: Rule) {
  const base: Sample = { event: r.event, amount: null, priority: 3 }
  if (isIncident(r.event))
    return priorities.map((p, i) => ({ label: p + ' incident', sample: { ...base, priority: i + 1 } }))
  if (isFinancial(r.event)) {
    const n = r.amount ?? 1000
    return [...new Set([Math.max(0, n - 1), n, n + 1])].map((amount) => ({
      label: usd(amount) + ' total',
      sample: { ...base, amount },
    }))
  }
  return [
    { label: 'New hire', sample: base },
    { label: 'Offboarding', sample: { ...base, event: 'journey.offboarding' as const } },
  ]
}
export type TestResult = {
  stamp: string
  cases: { label: string; reason: string; matched: boolean; outputs: string[] }[]
  warnings: string[]
  executed: boolean
}
export const actionCatalog = [
  { key: 'route', description: 'Change the incident assignment group. The owner stays the same.' },
  { key: 'tasks', description: 'Create up to five linked tasks. Onboarding uses private HR tasks.' },
  {
    key: 'notice',
    description: 'Post an internal activity notification to the record. No email or chat delivery.',
  },
] as const
export const automationCatalog = () => ({
  events: eventKeys.map((key) => ({
    key,
    ...events[key],
    filters: isIncident(key) ? ['priority'] : isFinancial(key) ? ['amount'] : [],
    teams: teamChoices(key),
    actions: actionCatalog.map((a) => a.key).filter((a) => a !== 'route' || isIncident(key)),
  })),
  actions: actionCatalog,
  priorities,
  limits: { tasks: 5, perRecord: 1 },
})
