import { z } from 'zod'
import { groups } from '../shared/model.ts'
import { check, type Platform } from './platform.ts'
const name = z.string().trim().min(1).max(160)
const page = z
  .object({
    id: name,
    title: name,
    body: z.string().trim().min(1).max(12000),
    link: z
      .url({ protocol: /^https$/ })
      .max(1500)
      .refine((v) => {
        const u = new URL(v)
        return !u.username && !u.password
      }),
    audience: z.enum(['Everyone', 'Staff', ...groups]),
  })
  .strict()
const input = z
  .object({ version: z.number().int().nonnegative(), source: name, pages: z.array(page).max(50) })
  .strict()
export type Library = z.infer<typeof input>
export async function publications(app: Platform, posting: boolean, body: unknown, term: string) {
  const admin = app.user.role === 'admin'
  const [previous] = await app.q<{ doc: Library }>(
    "SELECT doc FROM galactique_config WHERE id='library:external'",
  )
  if (!posting) {
    const snapshot = previous?.doc ?? { version: 0, source: '', pages: [] }
    const pages = snapshot.pages.filter(
      (p) =>
        (admin ||
          p.audience === 'Everyone' ||
          p.audience === app.user.group ||
          (p.audience === 'Staff' && app.user.role !== 'employee')) &&
        (p.title + ' ' + p.body).toLowerCase().includes(term.trim().toLowerCase()),
    )
    return {
      version: admin ? snapshot.version : 0,
      source: admin || pages.length ? snapshot.source : '',
      pages,
    }
  }
  check(admin, 'Administrator required', 403)
  const data = input.parse(body)
  check(new Set(data.pages.map((p) => p.id)).size === data.pages.length, 'Duplicate source identifier')
  const snapshot = { ...data, version: data.version + 1 }
  const result = await app.q(
    data.version === 0
      ? "INSERT INTO galactique_config VALUES ('library:external',$1) ON CONFLICT DO NOTHING RETURNING id"
      : "UPDATE galactique_config SET doc=$1 WHERE id='library:external' AND (doc->>'version')::int=$2 RETURNING id",
    data.version === 0 ? [JSON.stringify(snapshot)] : [JSON.stringify(snapshot), data.version],
  )
  check(result.length, 'Refresh the source before replacing it', 409)
  await app.log('', 'Knowledge', 'Replaced external articles · revision ' + snapshot.version, true)
  return snapshot
}
