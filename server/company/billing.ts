import { decimal, periodEnd } from '../../shared/receivables.ts'
import { controllerAccess } from '../../shared/ledger.ts'
import type { Context } from './core.ts'
import { admin, check, requireRecord, row, usd } from './core.ts'
import { bookView, prepare, posted, ownerBook } from './posting.ts'
import type { Posting } from './posting.ts'
export type Control = { book: string; owner: string; controller: string }
export type Charge = Posting & { amount: string }
export type Billable = Control & { customer: string; bills: Charge[] }
export async function control({ app, actor }: Context, book: string) {
  const { controller } = await ownerBook(app, book)
  return { book, owner: actor, controller }
}
export function rights({ app, actor }: Context, s: Control) {
  return {
    owner: actor === s.owner && admin(app),
    controller: actor === s.controller && controllerAccess(app.user),
  }
}
export const members = (s: Control) => [s.owner, s.controller]
export async function customer(ctx: Context, id: string) {
  const account = await requireRecord(ctx.app, id, 'account')
  check(account.state === 'Active', 'Activate the customer first')
  return { id: account.id, version: account.version }
}
export async function charges(ctx: Context, s: Billable) {
  const { current, receivables } = await bookView(ctx.app, s.book)
  const invoices = receivables.invoices.filter((i) => s.bills.some((b) => b.journal === i.id))
  const billed = invoices.reduce((n, i) => n + BigInt(i.amount) - BigInt(i.credit), 0n)
  const open = invoices.reduce((n, i) => n + BigInt(i.open), 0n)
  const history = await Promise.all(
    s.bills.map(async (b) => ({ ...b, status: await posted(ctx.app, b.journal) })),
  )
  async function adjust(amount: bigint) {
    check(amount !== 0n, 'No remaining difference')
    const account = await customer(ctx, s.customer)
    const invoice = invoices.find((i) => BigInt(i.open) > 0n && BigInt(i.deferred) > 0n)
    let n = amount
    if (n < 0n) {
      check(invoice, 'Review earned or paid amounts with the controller first')
      for (const ceiling of [invoice.open, invoice.deferred])
        if (-n > BigInt(ceiling)) n = -BigInt(ceiling)
    }
    const document =
      n > 0n
        ? {
            kind: 'Invoice',
            account,
            amount: decimal(n, 'USD'),
            start: current,
            due: periodEnd(current),
            months: 1,
          }
        : { kind: 'Credit', invoice: invoice!.id, amount: decimal(-n, 'USD') }
    const post = await prepare(ctx, s.book, ctx.kind + ' ' + ctx.code + ' · ' + s.customer, {
      action: 'bill',
      document,
    })
    s.bills.push({ ...post, amount: String(n) })
  }
  return {
    adjust,
    billed,
    open,
    pending: history.some((b) => b.status === 'Pending'),
    rows: history.map((b) => row(b.period + ' · ' + usd(b.amount), b.reference, b.status)),
  }
}
