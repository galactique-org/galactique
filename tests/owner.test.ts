import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connection } from '../server/storage.ts'
import { migrateManaged } from '../server/directory.ts'
import { customer } from '../server/customer.ts'
import { betaDomain } from '../shared/brand.ts'
import { restricted } from './restricted.ts'
import { secret } from '../server/access.ts'
import { Sessions } from '../server/customer-auth.ts'
import { passkey } from '../server/passkeys.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'
test('Owner configuration fails closed. Challenges expire and cannot be replayed or transferred.', async () => {
  const db = await connection('memory://')
  const origin = 'https://' + betaDomain
  const config = { origin, issuer: origin, tenant: 'beta', audience: 'demo' }
  try {
    await migrateManaged(db, config)
    const runtime = await restricted(db)
    await assert.rejects(customer({ db: runtime, config }), /owner authentication is missing/)
    const s = new Sessions(runtime, config, undefined, true, { workerDigest: 'a'.repeat(64) })
    const admin = 'https://admin.galactique.org'
    const post = (action: string, data: unknown, host = admin) =>
      passkey(s, {} as IncomingMessage, {} as ServerResponse, host, action, data) as Promise<any>
    const email = 'owner@example.org'
    const options = await post('options', { email })
    assert.equal(options.userVerification, 'required')
    assert.equal(options.rpId, 'galactique.org')
    const attempt = { challenge: options.challenge, response: { id: secret() } }
    await assert.rejects(post('finish', attempt, origin), /verification failed/)
    const count = async () =>
      (await db.transaction((q) => q('SELECT id FROM galactique_passkey_challenges'))).length
    assert.equal(await count(), 1)
    await assert.rejects(post('finish', attempt), /verification failed/)
    assert.equal(await count(), 0)
    await assert.rejects(post('finish', attempt), /verification failed/)
    const stale = await post('options', { email })
    await db.transaction((q) => q('UPDATE galactique_passkey_challenges SET expires=0'))
    await assert.rejects(
      post('finish', { ...attempt, challenge: stale.challenge }),
      /verification failed/,
    )
    assert.equal((await db.transaction((q) => q('SELECT 1 FROM galactique_sessions'))).length, 0)
  } finally {
    await db.close()
  }
})
