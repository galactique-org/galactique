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

// Use only in queue and allowance unit tests. The browser suite exercises
// real WebAuthn on the same restricted database role.
export async function signedIn(db: Store, subject: string, operator = false) {
  const token = secret()
  await db.transaction(async (q) => {
    await q(
      `INSERT INTO galactique_passkeys(subject,email,binding,id,handle,public_key,counter)
     SELECT subject,subject||'@example.org',digest,$2,$3,'fixture',0 FROM galactique_logins WHERE subject=$1
     ON CONFLICT (subject) DO NOTHING`,
      [subject, secret(), secret()],
    )
    await q(
      'INSERT INTO galactique_sessions(digest,subject,credential,expires,passkey_id) SELECT $1,subject,binding,$2,id FROM galactique_passkeys WHERE subject=$3',
      [digest(operator ? 'operator:' + token : token), Date.now() + 60000, subject],
    )
  })
  return '__Host-st=' + token
}
