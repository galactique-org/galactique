import { eventKeys, events } from './automations.ts'
import type { Schema } from './model.ts'

// This lists model metadata only. Work record permissions are checked again on each operation.
export function inventory(schemas: Schema[], query = '') {
  const needle = query.trim().toLowerCase()
  const visible = new Set(schemas.map((s) => s.key))
  return schemas
    .filter(
      (s) =>
        !needle ||
        [s.area, s.label, s.key, ...s.fields.map((f) => f.label)].some((v) =>
          v.toLowerCase().includes(needle),
        ),
    )
    .map((s) => ({
      key: s.key,
      name: s.label,
      area: s.area,
      states: s.states,
      review: s.gate || null,
      fields: s.fields
        .filter((f) => !f.ref || visible.has(f.ref))
        .map((f) => ({ name: f.label, type: f.type, required: !!f.required, choices: f.options })),
      events: eventKeys.filter((key) => events[key].table === s.key),
      search: '/api/query?table=' + s.key,
      record: '/api/records/{id}',
      history: '/api/records/{id}/history',
    }))
}
