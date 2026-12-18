import type { Store } from '../server/tables.ts'
import { assertRuntime, grants } from '../server/postgres.ts'
import { digest, secret } from '../server/access.ts'
// PGlite connects as the owner. Run each request under the production grants.
export async function restricted(db: Store): Promise<Store> {
  await grants(db, digest(secret()))
  const runtime: Store = {
    close: () => db.close(),
    transaction: (fn) =>
      db.transaction(async (q) => {
        await q('SET LOCAL ROLE galactique_runtime')
        return fn(q)
      }),
  }
  await assertRuntime(runtime)
  return runtime
}
