import { mayWork } from './model.ts'
import type { Schema, Person } from './model.ts'
export const toolsFor = (user: Person, schemas: Schema[]) => {
  const permitted = new Set(schemas.filter((s) => mayWork(s, user)).map((s) => s.key))
  const groups = [
    ['service_desk', 'Service desk', 'incident problem change request task'],
    ['operations', 'Service operations', 'service outage monitor event ci'],
    ['portfolio', 'Portfolio', 'project goal demand allocation application'],
    ['contracts', 'Contract management', 'contract agreement'],
    ['accounts', 'Customer operations', 'account opportunity quote case order telecom'],
  ]
  return groups
    .map(([name, title, models]) => ({
      name: 'search_' + name,
      title,
      models: models.split(' ').filter((k) => permitted.has(k)),
    }))
    .filter((t) => t.models.length)
}
export type WorkTool = ReturnType<typeof toolsFor>[number]
export type ToolResult = {
  total: number
  rows: { id: string; title: string; table: string; state: string; updated: number; due: number }[]
}
