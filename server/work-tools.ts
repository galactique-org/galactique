import { z } from 'zod'
import { check } from './platform.ts'
import type { ReadModel } from './read.ts'
import { toolsFor } from '../shared/work-tools.ts'
import type { ToolResult } from '../shared/work-tools.ts'

export async function workTools(read: ReadModel, name: string | undefined, params: URLSearchParams) {
  const { user, schemas } = read.app
  const tools = toolsFor(user, schemas)
  check(tools.length, 'Staff access required', 403)
  if (!name) return tools
  const tool = tools.find((t) => t.name === name)
  check(tool, 'Tool unavailable', 403)
  const { q, table, status, limit } = z
    .object({
      q: z.string().trim().max(180).default(''),
      table: z.string().max(48).default(''),
      status: z.enum(['open', 'closed', 'all']).default('open'),
      limit: z.coerce.number().int().min(1).max(20).default(10),
    })
    .strict()
    .parse(Object.fromEntries(params))
  check(!table || tool.models.includes(table), 'Record type unavailable', 403)
  const page = await read.page(
    new URLSearchParams({ models: table || tool.models.join(','), status, q, limit: String(limit) }),
  )
  const result: ToolResult = {
    total: page.total,
    rows: page.rows.map(({ id, table, title, state, updated, due }) => ({
      id,
      table,
      title,
      state,
      updated,
      due,
    })),
  }
  return result
}
