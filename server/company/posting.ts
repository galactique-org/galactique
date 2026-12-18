import { ledger } from '../ledger.ts'
import { decimal } from '../../shared/receivables.ts'
import type { Book, Ledger, Line } from '../../shared/ledger.ts'
import type { Platform } from '../platform.ts'
import type { Context } from './core.ts'
import { check } from './core.ts'

export async function ownerBook(app: Platform, code: string) {
  const [book] = await app.q<Book>('SELECT * FROM galactique_books WHERE code=$1 AND owner=$2', [
    code,
    app.user.name,
  ])
  check(book && book.currency === 'USD', 'Choose a USD book you prepare')
  return book
}
export async function bookView(app: Platform, code: string, period = '') {
  const state = await ledger(app, false, undefined, new URLSearchParams({ book: code, period }))
  check('current' in state, 'Select an assigned book')
  return state as Ledger
}
export type Posting = { journal: string; reference: string; period: string }
export async function prepare(
  ctx: Context,
  book: string,
  memo: string,
  command: object,
): Promise<Posting> {
  const reference = 'CO-' + crypto.randomUUID().toUpperCase()
  const { current } = await bookView(ctx.app, book)
  const out = await ledger(
    ctx.app,
    true,
    { ...command, book, period: current, reference, memo },
    new URLSearchParams(),
  )
  check('id' in out && typeof out.id === 'string', 'Journal failed')
  return { journal: out.id, reference, period: current }
}
export const lines = (items: [Line['account'], bigint][]): Line[] =>
  items
    .filter(([, v]) => v !== 0n)
    .map(([account, v]) => ({
      account,
      side: v < 0n ? 'Credit' : 'Debit',
      amount: decimal(v < 0n ? -v : v, 'USD'),
    }))
export async function posted(app: Platform, journal: string) {
  const [state] = await app.q<{ approved: boolean; reverse?: string }>(
    'SELECT d.approved,r.journal AS reverse FROM galactique_decisions d LEFT JOIN galactique_reversals r ON r.original=d.journal WHERE d.journal=$1',
    [journal],
  )
  return !state ? 'Pending' : !state.approved ? 'Declined' : state.reverse ? 'Reversed' : 'Posted'
}
