import type { Position } from './staffing.ts'
export type Offer = { revision: number; start: string; salary: string; author: string; at: number }
export type Application = {
  account: string
  statement: string
  submitted: number
  revision: number
  status:
    | 'Applied'
    | 'Screened'
    | 'Interview'
    | 'Offered'
    | 'Accepted'
    | 'Declined'
    | 'Withdrawn'
    | 'Closed'
    | 'Hired'
  interview?: string
  offers: Offer[]
  acceptedAt?: number
}
export type Requisition = Position & {
  author: string
  description: string
  planned: string
  version: number
  created: number
  status: 'Proposed' | 'Open' | 'Rejected' | 'Accepted' | 'Filled' | 'Canceled'
  budget: string
  applications: Application[]
  worker?: string
  journey?: string
  decisionAt?: number
}
export type Vacancy = Omit<
  Requisition,
  'author' | 'budget' | 'version' | 'applications' | 'worker' | 'journey'
> & {
  author?: string
  budget?: string
  version?: number
  applications: Application[]
  journey?: string
  canApply: boolean
  manage: boolean
}
export type Hiring = { today: string; registered: boolean; roles: Vacancy[] }
export function headcount(roles: Vacancy[], year: number) {
  let planned = 0n,
    committed = 0n,
    inYear = 0n,
    filled = 0,
    open = 0
  const start = Date.UTC(year, 0, 1),
    end = Date.UTC(year + 1, 0, 1)
  for (const role of roles) {
    if (!role.budget || !['Open', 'Accepted', 'Filled'].includes(role.status)) continue
    const hire = role.applications
      .find((a) => a.status === 'Accepted' || a.status === 'Hired')
      ?.offers.at(-1)
    const budget = BigInt(role.budget)
    planned += budget
    if (role.status === 'Filled') filled++
    else open++
    const annual = hire ? BigInt(hire.salary) : budget
    if (hire) committed += annual
    const since = Math.min(end, Math.max(start, Date.parse(hire?.start ?? role.planned)))
    const days = BigInt((end - since) / 86400000),
      duration = BigInt((end - start) / 86400000)
    inYear += (annual * days + duration / 2n) / duration
  }
  return { planned, committed, inYear, filled, open }
}
