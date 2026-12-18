import type { Claim } from '../shared/expenses.ts'
import type { Entry } from '../shared/ledger.ts'
import type { Platform } from './platform.ts'
import { check } from './platform.ts'

export async function recordClaim(app: Platform, claim: Claim) {
  const doc = JSON.stringify(claim)
  await app.q('UPDATE galactique_expenses SET doc=$2 WHERE id=$1', [claim.id, doc])
  await app.q('INSERT INTO galactique_expense_history VALUES($1,$2,$3,$4,$5)', [
    claim.id,
    claim.version,
    app.user.name,
    Date.now(),
    doc,
  ])
  return { id: claim.id, version: claim.version }
}
export async function expenseDecision(app: Platform, entry: Entry, approved: boolean, reason: string) {
  const [row] = await app.q<{ doc: Claim }>(
    'SELECT e.doc FROM galactique_expenses e JOIN galactique_expense_postings p ON p.claim=e.id WHERE p.journal=$1 FOR UPDATE OF e',
    [entry.original ?? entry.id],
  )
  if (!row || (!approved && entry.original)) return
  const c = row.doc
  check(
    c.posting?.journal === (entry.original ?? entry.id) &&
      c.status === (entry.original ? 'Posted' : 'Pending posting'),
    'Claim posting changed',
    409,
  )
  check(app.user.name !== c.account, 'Cannot post your own claim', 403)
  c.status = entry.original || !approved ? 'Returned' : 'Posted'
  c.decision = {
    actor: app.user.name,
    at: Date.now(),
    reason: (entry.original ? 'Reversal · ' : '') + reason,
  }
  c.version++
  await recordClaim(app, c)
}
