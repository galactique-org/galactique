import { initialize } from './tables.ts'
import type { Store } from './tables.ts'
export type { Store, Query } from './tables.ts'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'
import { mkdir } from 'node:fs/promises'
export async function database(location: string): Promise<Store> {
  const store = await connection(location)
  try {
    return await initialize(store)
  } catch (e) {
    await store.close()
    throw e
  }
}
export async function connection(location: string | pg.PoolConfig): Promise<Store> {
  let store: Store
  if (typeof location !== 'string' || /^postgres(ql)?:/.test(location)) {
    const pool = new pg.Pool({
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
      statement_timeout: 20000,
      idle_in_transaction_session_timeout: 30000,
      ...(typeof location === 'string' ? { connectionString: location } : location),
    })
    pool.on('error', () => console.error('PostgreSQL connection interrupted'))
    store = {
      close: () => pool.end(),
      async transaction(fn) {
        // Retrying an isolated database-only unit of work is safe. Side effects
        // are dispatched outside transactions from the committed event stream.
        for (let attempt = 0; ; attempt++) {
          const client = await pool.connect()
          try {
            await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE')
            const result = await fn(async (sql, args) => (await client.query(sql, args)).rows)
            await client.query('COMMIT')
            return result
          } catch (e) {
            await client.query('ROLLBACK')
            const code = (e as { code?: string }).code
            if (!['40001', '40P01'].includes(code || '') || attempt >= 4) throw e
          } finally {
            client.release()
          }
          await new Promise((resolve) => setTimeout(resolve, 5 * 2 ** attempt + Math.random() * 10))
        }
      },
    }
  } else {
    if (location !== 'memory://') await mkdir(location, { recursive: true })
    const db = new PGlite(location)
    store = {
      close: () => db.close(),
      transaction: (fn) =>
        db.transaction((tx) => fn(async (sql, args) => (await tx.query(sql, args)).rows as any)),
    }
  }
  return store
}
