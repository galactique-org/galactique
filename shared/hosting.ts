import { productDomain } from './brand.ts'

export const operatorDomain = 'admin.' + productDomain
export const basePrice = 700 // USD cents. The operator checks the live bundle price before creating anything.
export const reservedNames = new Set(
  'admin administrator api auth accounts access app assets billing blog beta cdn dashboard demo dev dns docs email ftp help home login mail marketing mx ns ns1 ns2 ops portal prod public request root security smtp staging static status support system test www'.split(
    ' ',
  ),
)
export function validCompanyName(slug: string) {
  return /^[a-z][a-z0-9-]{1,28}[a-z0-9]$/.test(slug) && !slug.includes('--') && !reservedNames.has(slug)
}

export const jobNames = {
  provision: 'Provision',
  check: 'Check health',
  upgrade: 'Upgrade',
  drill: 'Test backup',
  suspend: 'Suspend',
  resume: 'Resume',
  retire: 'Archive',
}
export type Job = keyof typeof jobNames
export type State = 'pending' | 'queued' | 'running' | 'failed' | 'ready' | 'suspended' | 'archived'
export const availableJobs: Partial<Record<State, Job[]>> = {
  ready: ['check', 'upgrade', 'drill', 'suspend'],
  suspended: ['resume', 'retire'],
}
export type Report = {
  release: string
  backup: number
  month: string
  requests: number
  input: number
  output: number
  missing: number
}
export type Instance = {
  id: string
  company: string
  slug: string
  email: string
  purpose: string
  state: State
  job: Job | null
  version: number
  created: number
  updated: number
  delivered: boolean
  report: Report | null
}
export type HostingOverview = {
  instances: Instance[]
  events: { at: number; action: string; slug: string }[]
  costs: { id: string; month: string; hosting: number; ai: number }[]
}
