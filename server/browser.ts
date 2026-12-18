import { productExamples } from './product-examples.ts'
import { practiceCompany } from './practice.ts'
import { agent } from './agent.ts'
import { Apps } from './apps.ts'
import { migrateLinks } from './relations.ts'
import { PGlite } from '@electric-sql/pglite'
import { initialize } from './tables.ts'
import type { Store } from './tables.ts'
import { dispatch } from './router.ts'
import { seed } from './seed.ts'
import { people } from '../shared/model.ts'
import { Platform } from './platform.ts'
declare const bundles: string[]
async function extract(data: string) {
  const packed = new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))])
  return new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
const practice = new URLSearchParams(location.search).get('practice') === 'company'
async function launch() {
  const [postgres, init, fs] = await Promise.all(bundles.map(extract))
  // Keep the original database and lock names so existing portable workspaces stay accessible.
  const db = new PGlite(
    practice ? 'idb://servicetomorrow-practice-v1' : 'idb://servicetomorrow-local-v1',
    {
      pgliteWasmModule: await WebAssembly.compile(postgres),
      initdbWasmModule: await WebAssembly.compile(init),
      fsBundle: new Blob([fs]),
    },
  )
  const store: Store = {
    close: () => db.close(),
    async transaction(fn) {
      const result = await db.transaction((tx) =>
        fn(async (sql, args) => (await tx.query(sql, args)).rows as any),
      )
      // The embedded transaction can resolve before its WAL has reached IndexedDB.
      // A tab reload or demo identity switch may follow immediately after this call.
      await db.syncToFs()
      return result
    },
  }
  await initialize(store)
  await store.transaction(async (q) => {
    await seed(q, !practice)
    if (!practice) await productExamples(q)
    await migrateLinks(q)
  })
  if (practice) await practiceCompany(store)
  setInterval(
    () =>
      store
        .transaction(async (q) => {
          const runtime = await new Platform(q, people[0]).load()
          await runtime.tick()
          await new Apps(runtime).timers()
        })
        .catch(console.error),
    60000,
  )
  return store
}
const ready = navigator.locks
  ? new Promise<Store>((resolve, reject) => {
      navigator.locks
        .request(
          practice ? 'servicetomorrow-practice' : 'servicetomorrow-db',
          { ifAvailable: true },
          async (lock) => {
            if (!lock) throw Error('Workspace open in another tab. Close that tab and reload.')
            resolve(await launch())
            await new Promise(() => {})
          },
        )
        .catch(reject)
    })
  : launch()
Object.assign(window, {
  portable: async (route: string, method: string, body: unknown, persona: string) => {
    const user = people.find((p) => p.name === persona) || people[0]
    if (practice && route === 'practice' && method === 'GET' && user.role !== 'external')
      return (await ready).transaction(async (q) => {
        const [{ doc }] = await q<{
          doc: { month: string; lead: string; account: string; incident: string }
        }>("SELECT doc FROM st_config WHERE id='practice-links'")
        return {
          month: doc.month,
          ...(user.role === 'admin' || user.group === 'Sales'
            ? { lead: doc.lead, account: doc.account }
            : {}),
          ...(user.role === 'admin' || user.name === 'James Wilson' ? { incident: doc.incident } : {}),
        }
      })
    if (route.split('/')[0] === 'agent')
      return agent(await ready, user, new URL('/api/' + route, 'http://localhost'), method, body)
    return dispatch(await ready, user, new URL('/api/' + route, 'http://localhost'), method, body)
  },
})
