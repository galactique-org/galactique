import { mayWork } from './model.ts'
import type { Person, Schema } from './model.ts'
export const subjects = {
  asset: [
    'Hardware',
    'Review hardware warranties',
    'Open assets with a recorded warranty end. The review window includes today and the next 60 days.',
  ],
  license: [
    'Licenses',
    'Review software licenses',
    'Active licenses. Check shortages separately for each license before requesting seats.',
  ],
  cloud: [
    'Cloud budgets',
    'Review cloud budgets',
    'Open reports. Each record is a separate budget period. Check for overlapping periods before acting.',
  ],
  application: [
    'Applications',
    'Review business applications',
    'Active applications grouped by disposition. Annual costs are current estimates, not potential savings.',
  ],
  energy: [
    'Sustainability',
    'Compare verified emissions',
    'Verified site readings in the selected calendar year and the prior year. Missing readings and duplicate site dates are excluded.',
  ],
} as const
export type Subject = keyof typeof subjects
export const subjectsFor = (u: Person, models: Schema[]) =>
  (Object.keys(subjects) as Subject[]).filter((k) => models.some((m) => m.key === k && mayWork(m, u)))
