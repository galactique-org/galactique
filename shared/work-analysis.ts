import type { Item } from './model.ts'
export type LinkRow = Pick<Item, 'id' | 'title' | 'state' | 'table'> & {
  relation: string
  via: string
  detail: string
}
export type RecordAnalysis = {
  links: LinkRow[]
  truncated: boolean
  brief: string
  routing?: { group: string; votes: number; neighbors: number }
  examples: Pick<LinkRow, 'id' | 'title' | 'state' | 'detail'>[]
}
export type AnalysisRow = {
  id: string
  title: string
  state: string
  detail: string
  count: number
  model: string
}
export type Analysis = { title: string; scope: string; rows: AnalysisRow[]; total: number }
export const analyses = {
  repeats: 'Automation opportunities',
  bursts: 'Event spikes',
  patterns: 'Alert patterns',
  risk: 'Exposure priorities',
}
export type AnalysisKey = keyof typeof analyses

import { mayWork } from './model.ts'
import type { Schema, Person } from './model.ts'
export function analysisChoices(user: Person, schemas: Schema[]) {
  const can = (...keys: string[]) => schemas.some((s) => keys.includes(s.key) && mayWork(s, user))
  const choices: AnalysisKey[] = []
  if (can('incident', 'case', 'request_item', 'catalog_task', 'task', 'workplace'))
    choices.push('repeats')
  if (can('event')) choices.push('bursts', 'patterns')
  if (can('exposure', 'image_finding', 'intelligence')) choices.push('risk')
  return choices
}
