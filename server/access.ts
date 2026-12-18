import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { people } from '../shared/model.ts'
import { check } from './platform.ts'
import { initialize } from './tables.ts'
import type { Store } from './tables.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'

export const workspaceName = z.string().regex(/^[a-z][a-z0-9_]{0,35}$/)
const grant = z
  .object({
    workspace: workspaceName,
    person: z.string().refine((name) => people.some((p) => p.name === name)),
    digest: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict()
const grants = z.array(grant).min(1).max(10000)
export type Grant = z.infer<typeof grant>
export const secret = () => randomBytes(32).toString('base64url')
export const digest = (token: string) => createHash('sha256').update(token).digest('hex')

export function accessList(input: unknown) {
  const list = grants.parse(input)
  check(new Set(list.map((g) => g.digest)).size === list.length, 'Duplicate access key')
  return list
}

// All application statements, including upgrades, run within the selected
// namespace. SET LOCAL expires on either commit or rollback before pool reuse.
export async function namespace(root: Store, name: string) {
  const schema = 'galactique_ws_' + workspaceName.parse(name)
  await root.transaction((q) => q('CREATE SCHEMA IF NOT EXISTS "' + schema + '"'))
  return initialize({
    async close() {},
    transaction: (fn) =>
      root.transaction(async (q) => {
        await q('SET LOCAL search_path TO "' + schema + '"')
        return fn(q)
      }),
  })
}

export class Access {
  keys: Map<string, Grant>
  sessions = new Map<string, { expires: number; grant: Grant }>()
  constructor(input: unknown) {
    this.keys = new Map(accessList(input).map((g) => [g.digest, g]))
  }
  key(value: string) {
    const entry = this.keys.get(digest(value))
    check(entry, 'Sign in with a valid workspace key', 401)
    return entry
  }
  token(req: IncomingMessage) {
    return digest(req.headers.cookie?.match(/(?:^|;\s*)galactique_session=([\w-]+)/)?.[1] || '')
  }
  enter(req: IncomingMessage, res: ServerResponse, input: unknown) {
    const { key } = z.object({ key: z.string().trim().max(128) }).parse(input)
    const grant = this.key(key)
    const session = secret(),
      now = Date.now()
    this.sessions.delete(this.token(req))
    for (const [id, s] of this.sessions) if (s.expires <= now) this.sessions.delete(id)
    check(this.sessions.size < 10000, 'Session limit reached', 503)
    this.sessions.set(digest(session), { grant, expires: now + 8 * 3600000 })
    res.setHeader(
      'Set-Cookie',
      'galactique_session=' + session + '; Path=/api; Max-Age=28800; HttpOnly; SameSite=Strict',
    )
    return { workspace: grant.workspace }
  }
  leave(req: IncomingMessage, res: ServerResponse) {
    this.sessions.delete(this.token(req))
    res.setHeader('Set-Cookie', 'galactique_session=; Path=/api; Max-Age=0; HttpOnly; SameSite=Strict')
    return { ok: true }
  }
  identify(req: IncomingMessage) {
    if (req.headers.authorization) {
      const match = /^Bearer (\S+)$/i.exec(req.headers.authorization)
      check(match, 'Bearer key required', 401)
      return this.key(match[1])
    }
    const saved = this.sessions.get(this.token(req))
    check(saved && saved.expires > Date.now(), 'Sign in to your workspace', 401)
    return saved.grant
  }
}
