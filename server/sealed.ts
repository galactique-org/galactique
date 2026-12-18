import { z } from 'zod'
import { fingerprint, type Sealed } from '../shared/sealed.ts'
import { mayWork } from '../shared/model.ts'
import { check, type Platform } from './platform.ts'
const key = z.base64().length(44)
const box = z.base64().length(80)
const draft = z
  .object({
    doc: z
      .object({
        version: z.number().int().positive(),
        unlock: box,
        backup: box,
        payload: z.string().min(40).max(1200000).pipe(z.base64()),
        proof: key,
      })
      .strict(),
    previous: key.optional(),
  })
  .strict()
export async function protectedNote(app: Platform, id: string, write: boolean, body: unknown) {
  const r = await app.require(id)
  check(mayWork(app.schema(r.table), app.user), 'Staff access required', 403)
  const config = 'sealed:' + r.id
  const [existing] = await app.q<{ doc: Sealed & { owner: string } }>(
    'SELECT doc FROM galactique_config WHERE id=$1' + (write ? ' FOR UPDATE' : ''),
    [config],
  )
  if (existing)
    check(existing.doc.owner === app.user.name, 'Only the creator can access this protected note.', 403)
  if (!write) return existing?.doc ?? { version: 0 }
  const { doc, previous } = draft.parse(body)
  check(doc.version === (existing?.doc.version || 0) + 1, 'Refresh before saving a newer revision', 409)
  if (existing)
    check(
      previous && (await fingerprint(previous)) === existing.doc.proof,
      'Unlock this revision first',
      403,
    )
  const data = JSON.stringify({ ...doc, owner: app.user.name })
  const rows = await app.q(
    existing
      ? 'UPDATE galactique_config SET doc=$2 WHERE id=$1 RETURNING id'
      : 'INSERT INTO galactique_config VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id',
    [config, data],
  )
  check(rows.length, 'Refresh before saving', 409)
  await app.log(id, 'Protection', 'Protected note revision ' + doc.version, true)
  return { version: doc.version }
}
