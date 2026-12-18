import { z } from 'zod'
import { check } from './platform.ts'
import type { Platform } from './platform.ts'
const name = z.string().trim().min(1).max(180)
const schema = z
  .object({
    feed: z
      .string()
      .trim()
      .regex(/^[a-z0-9_-]{1,48}$/),
    source: z.enum(['Discovery', 'Inventory']),
    items: z
      .array(
        z
          .object({
            serial: name,
            title: name,
            fields: z.record(name, z.string().trim().max(240)).default({}),
          })
          .strict(),
      )
      .min(1)
      .max(100),
    confirm: z.string().length(64).optional(),
  })
  .strict()
type Snapshot = { revision: number; serials: string[] }
export async function inventory(app: Platform, body: unknown) {
  app.admin()
  const { feed, source, items, confirm } = schema.parse(body)
  const serials = items.map((x) => x.serial)
  check(new Set(serials).size === serials.length, 'Duplicate serial in snapshot')
  const fields = app
    .schema('ci')
    .fields.filter((f) => !f.ref && !['Source', 'Serial number'].includes(f.label))
  const key = 'inventory:' + source + ':' + feed
  const [previous] = await app.q<{ doc: Snapshot }>('SELECT doc FROM galactique_config WHERE id=$1', [
    key,
  ])
  const revision = previous?.doc.revision || 0
  const missing = (previous?.doc.serials || []).filter((s) => !serials.includes(s))
  const rows = []
  const now = Date.now()
  for (const item of items) {
    for (const [k, v] of Object.entries(item.fields)) {
      const f = fields.find((x) => x.label === k)
      check(
        f && v && (!f.options || f.options.includes(v)),
        'Invalid inventory field for ' + item.serial + ' · ' + k,
      )
    }
    const { r, changes, ignored } = await app.planReconciliation({ ...item, source }, now)
    check(!r?.ended, 'Retired serial requires manual review · ' + item.serial)
    const diff = Object.entries(changes)
      .map(([name, value]) => ({
        name,
        value,
        before: (name === 'Title' ? r?.title : r?.fields[name]) || '',
      }))
      .filter((x) => x.before !== x.value)
    rows.push({ id: r?.id, version: r?.version, serial: item.serial, ignored, diff })
  }
  // Bind confirmation to the input, actor, previous snapshot and every
  // observed record version and precedence decision. A retry needs fresh review.
  const bytes = new TextEncoder().encode(
    JSON.stringify({ actor: app.user.name, feed, source, items, revision, missing, rows }),
  )
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  if (!confirm) return { revision, rows, missing, hash }
  check(hash === confirm, 'Inventory changed. Preview again before applying.', 409)
  for (const item of items) await app.reconcile({ ...item, source }, now)
  await app.set(key, { revision: revision + 1, serials })
  await app.log(
    '',
    'Inventory',
    source + ' · ' + feed + ' · ' + items.length + ' reported · ' + missing.length + ' missing',
    true,
  )
  return { revision: revision + 1, count: items.length, missing }
}
