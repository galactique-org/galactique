export const tools = [
  'find',
  'record',
  'model',
  'catalog',
  'apps',
  'app',
  'attention',
  'report',
  'people',
  'health',
  'roster',
  'scenarios',
  'approval',
  'review',
] as const
export const writes = ['create', 'edit', 'order', 'start', 'followup', 'draftDemand'] as const
export type Specialist = {
  id: string
  version: number
  name: string
  group: string
  instructions: string
  starter: string
  tools: string[]
  actions: string[]
  enabled: boolean
}
export type Choice = Pick<Specialist, 'id' | 'version' | 'name' | 'starter' | 'tools' | 'actions'>
export type Usage = {
  model: string
  requests: number
  input: number
  cached: number
  output: number
  missing: number
}
export type StudioStats = {
  catalog: Specialist[]
  publishers: Record<string, { name: string; at: number }>
  bySkill: {
    id: string
    name: string
    turns: number
    applied: number
    dismissed: number
    pending: number
  }[]
  monthly: (Usage & { month: string })[]
  usage: Usage[]
}
export type UsageRecord = Usage
