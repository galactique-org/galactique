import type { Item, Schema } from '../shared/model.ts'
import type { Query } from './tables.ts'
import { base } from '../shared/catalog.ts'
export function edges(schema: Schema, r: Item) {
  const links = new Map<string, string[]>()
  if (r.parent) links.set('parent', [r.parent])
  if (r.related.length) links.set(r.table === 'ci' ? 'depends' : 'related', [...new Set(r.related)])
  for (const f of schema.fields)
    if (f.ref && r.fields[f.label]) links.set('field:' + f.label, [r.fields[f.label]])
  return Array.from(links, ([relation, targets]) =>
    targets.map((target) => ({ source: r.id, relation, target })),
  ).flat()
}
export async function indexLinks(q: Query, rows: ReturnType<typeof edges>) {
  if (rows.length)
    await q(
      'INSERT INTO galactique_edges SELECT * FROM jsonb_to_recordset($1::jsonb) AS t(source text,relation text,target text) ON CONFLICT DO NOTHING',
      [JSON.stringify(rows)],
    )
}
// The first launch of either runtime upgrades existing portable and disk workspaces in bounded pages.
export async function migrateLinks(q: Query) {
  if (
    !(
      await q(
        "INSERT INTO galactique_migrations(id) VALUES ('links-v1') ON CONFLICT DO NOTHING RETURNING id",
      )
    ).length
  )
    return
  const types = [
    ...base,
    ...(await q<{ doc: Schema }>("SELECT doc FROM galactique_config WHERE id LIKE 'schema:%'")).map(
      (x) => x.doc,
    ),
  ]
  let last = ''
  for (;;) {
    const rows = await q<{ doc: Item }>(
      'SELECT doc FROM galactique_records WHERE id>$1 ORDER BY id LIMIT 500',
      [last],
    )
    await indexLinks(
      q,
      rows.flatMap(({ doc }) =>
        edges(
          types.find((s) => s.key === doc.table)!,
          doc,
        ),
      ),
    )
    if (rows.length < 500) break
    last = rows.at(-1)!.doc.id
  }
}
