// The public demo runs entirely in an opaque, sandboxed document. Its database,
// directory and simulated session live only until this document is unloaded.
import { PGlite } from '@electric-sql/pglite'
import { recordings } from '../shared/agent-recordings.ts'
import { agent } from '../server/agent.ts'
import { dispatch } from '../server/router.ts'
import { actingUser, impersonate } from '../server/impersonation.ts'
import { users, accountActivity } from '../server/users.ts'
import type { Identity } from '../server/directory.ts'
import type { Store } from '../server/tables.ts'

declare const bundles: string[]
async function extract(encoded: string) {
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
  return new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
}
const session = crypto.randomUUID()
async function launch(): Promise<Store> {
  const [postgres, init, fs, snapshot] = await Promise.all(bundles.map(extract))
  const db = await PGlite.create({
    pgliteWasmModule: await WebAssembly.compile(postgres),
    initdbWasmModule: await WebAssembly.compile(init),
    fsBundle: new Blob([fs]),
    loadDataDir: new Blob([snapshot]),
  })
  const store: Store = {
    close: () => db.close(),
    transaction: (fn) =>
      db.transaction((tx) => fn(async (sql, args) => (await tx.query(sql, args)).rows as any)),
  }
  await store.transaction(async (q) => {
    await q("INSERT INTO galactique_logins VALUES('admin',$1)", [session])
    await q("INSERT INTO galactique_sessions VALUES($1,'admin',$1,$2)", [session, Date.now() + 86400000])
  })
  return store
}
const ready = launch()
let selector = ''
async function request(path: string, method: string, body: unknown) {
  const id = selector
  const db = await ready
  const url = new URL('/api/' + path, 'https://demo.invalid')
  const actor: Identity = {
    tenant: 'rehearsal',
    issuer: 'demo.invalid',
    audience: 'demo',
    subject: 'admin',
    request: crypto.randomUUID(),
  }
  if (path === 'impersonation/end' && id) {
    await db.transaction((q) => impersonate(q, actor, session, 'end', { id }))
    selector = ''
    return { ok: true }
  }
  if (id) {
    const { subject, administrator } = await db.transaction((q) => actingUser(q, session, id))
    actor.subject = subject
    actor.impersonation = { id, administrator, session }
  } else {
    if (path === 'impersonation') {
      if (method === 'GET') return db.transaction((q) => impersonate(q, actor, session, 'list', null))
      const result = await db.transaction((q) => impersonate(q, actor, session, 'start', body))
      if ('id' in result && result.id) selector = result.id
      return result
    }
    if (path === 'users' && method === 'GET') return db.transaction((q) => users(q, actor, session))
    if (url.pathname === '/api/users/activity' && method === 'GET')
      return db.transaction((q) => accountActivity(q, actor, url.searchParams))
  }
  if (url.pathname.split('/')[2] === 'agent') return agent(db, actor, url, method, body)
  const result = await dispatch(db, actor, url, method, body)
  if (path === 'workspace')
    return {
      ...result,
      workspace: 'Harbor',
      model: false,
      canImpersonate: !id,
      impersonatedBy: actor.impersonation?.administrator,
    }
  return result
}
Object.assign(window, { harbor: request, agentRecordings: recordings })
