import { z } from 'zod'
import { Platform, check } from './platform.ts'
import type { Query } from './tables.ts'
import { people } from '../shared/model.ts'
const count = z.number().int().min(0).max(25)
export const template = z
  .object({
    format: z.literal('galactique-sample-1'),
    tasks: z.tuple([count, count, count, count]),
    incidents: z.tuple([count, count, count, count]),
  })
  .strict()
export type Template = z.infer<typeof template>
// The export contains eight capped aggregate counts. No source document is read into the application.
export async function shape(app: Platform): Promise<Template> {
  app.admin()
  const rows = await app.q<{ entity: string; priority: number; n: number }>(
    "SELECT entity,priority::int AS priority,least(25,count(*))::int AS n FROM galactique_records WHERE entity IN ('task','incident') AND ended=0 GROUP BY entity,priority ORDER BY entity,priority",
  )
  const sizes = (table: string) =>
    [1, 2, 3, 4].map((v) => rows.find((r) => r.entity === table && r.priority === v)?.n || 0)
  return template.parse({
    format: 'galactique-sample-1',
    tasks: sizes('task'),
    incidents: sizes('incident'),
  })
}
export async function populate(q: Query, templateData: unknown) {
  const data = template.parse(templateData)
  const app = await new Platform(q, people[0]).load()
  check(!(await q('SELECT 1 FROM galactique_records LIMIT 1')).length, 'Select a fresh sandbox')
  for (const table of ['task', 'incident'] as const) {
    const sizes = table === 'task' ? data.tasks : data.incidents
    for (const [index, n] of sizes.entries())
      for (let i = 0; i < n; i++)
        await app.create(table, {
          title: 'Sample ' + table + ' P' + (index + 1) + ' · ' + (i + 1),
          priority: index + 1,
        })
  }
  const sample = await shape(app)
  check(JSON.stringify(sample) === JSON.stringify(data), 'Sample verification failed')
  return sample
}
