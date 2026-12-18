import {
  act,
  admin,
  check,
  date,
  define,
  integer,
  money,
  month,
  panel,
  positive,
  qty,
  ref,
  requireRecord,
  row,
  select,
  usd,
} from './core.ts'
import type { Context } from './core.ts'
import { control, customer, members, rights } from './billing.ts'
import type { Control } from './billing.ts'
import { bookView, posted, prepare } from './posting.ts'
import type { Posting } from './posting.ts'
import { decimal, periodEnd } from '../../shared/receivables.ts'
import { amount } from '../../shared/business.ts'
type Contract = Control & {
  order: string
  quote: string
  product: string
  customer: string
  seats: number
  total: string
  entries: Posting[]
}
async function confirmed(ctx: Context, id: string) {
  const order = await requireRecord(ctx.app, id, 'order')
  check(order.parent && order.state !== 'Canceled', 'Choose a sales order backed by an accepted quote')
  const quote = await requireRecord(ctx.app, order.parent, 'quote')
  const { Account, Product, Quantity, Amount } = order.fields
  check(
    ['Accepted', 'Closed'].includes(quote.state) &&
      quote.approval === 'Approved' &&
      quote.fields.Account === Account &&
      quote.fields.Product === Product &&
      quote.fields.Quantity === Quantity &&
      String(amount(quote)) === Amount,
    'Order differs from the approved quote',
  )
  check(
    !!Account &&
      Product.length <= 120 &&
      /^\d{1,12}(?:\.\d{1,2})?$/.test(Amount) &&
      qty(Quantity) <= 1000000,
    'Use a USD order with an account and up to one million seats',
  )
  await customer(ctx, Account)
  return {
    order: id,
    quote: quote.id,
    product: Product,
    customer: Account,
    seats: qty(Quantity),
    total: String(positive(Amount)),
  }
}
export const subscriptions = define<Contract>({
  key: 'contracts',
  title: 'Sales order subscriptions',
  section: 'Finance',
  description:
    'Use the accepted quote and order as the full-term price. Track seats, amendments, partial cash and recognition through the open book month.',
  canStart: admin,
  members,
  fields: () => [ref('book', 'USD book'), ref('order', 'Sales order ID')],
  async create(ctx, v) {
    const terms = await confirmed(ctx, v.order)
    await ctx.reserve('subscription order', terms.order)
    return { ...(await control(ctx, v.book)), ...terms, entries: [] }
  },
  async render(ctx, s) {
    const { owner, controller } = rights(ctx, s)
    if (!owner && !controller) return
    const { receivables, current } = await bookView(ctx.app, s.book)
    const history = await Promise.all(
      s.entries.map(async (e) => ({ ...e, status: await posted(ctx.app, e.journal) })),
    )
    const ids = new Set(history.filter((e) => e.status === 'Posted').map((e) => e.journal))
    // A renewal can itself become the parent of another renewal or expansion.
    const byParent = new Map<string, string[]>()
    for (const i of receivables.invoices) {
      const previous = i.plan?.terms.previous
      if (previous) byParent.set(previous, [...(byParent.get(previous) || []), i.id])
    }
    for (const id of ids) for (const next of byParent.get(id) || []) ids.add(next)
    const invoices = receivables.invoices.filter((i) => ids.has(i.id) && i.plan)
    const total = (key: 'open' | 'deferred' | 'paid' | 'earned' | 'credit' | 'ready') =>
      invoices.reduce((n, i) => n + BigInt(i[key]), 0n)
    const active = invoices
      .filter((i) => current >= i.start && current < i.plan!.until)
      .reduce(
        (n, i) =>
          n +
          i.plan!.terms.seats -
          i.plan!.reductions.filter((r) => r.effective <= current).reduce((sum, r) => sum + r.seats, 0),
        0,
      )
    const ready = invoices.filter((i) => BigInt(i.ready) > 0n)
    const pending = history.some((e) => e.status === 'Pending')
    return panel(
      s.order + ' · ' + s.product,
      pending
        ? 'In review'
        : !invoices.length
          ? 'Ready to invoice'
          : active
            ? 'Active'
            : 'Outside service period',
      {
        Quote: s.quote,
        Account: s.customer,
        Ordered: s.seats,
        'Order amount': usd(s.total),
        ['Active seats · ' + current]: active,
        'Open invoices': usd(total('open')),
        Paid: usd(total('paid')),
        Credited: usd(total('credit')),
        Earned: usd(total('earned')),
        Deferred: usd(total('deferred')),
        Eligible: usd(total('ready')),
      },
      [
        ...history.map((e) => row('Original invoice · ' + e.period, e.reference, e.status)),
        ...invoices.map((i) =>
          row(
            i.plan!.terms.action + ' · ' + i.reference,
            i.plan!.terms.agreement +
              ' · ' +
              i.start +
              ' for ' +
              i.months +
              ' months · ' +
              i.plan!.remaining +
              ' remaining seats · ' +
              usd(i.open) +
              ' open',
            usd(i.amount),
          ),
        ),
        ...invoices.flatMap((i) =>
          i.plan!.reductions.map((c) =>
            row('Reduction · ' + c.effective, c.agreement + ' · ' + i.reference, c.seats + ' seats'),
          ),
        ),
      ],
      [
        owner &&
          !pending &&
          !invoices.length &&
          act(
            'invoice',
            'Prepare subscription invoice',
            [
              ref('agreement', 'Signed agreement reference'),
              month('start', 'First service month', current),
              integer('months', 'Full service months'),
              date('due', 'Due date', periodEnd(current)),
            ],
            async (v) => {
              const terms = await confirmed(ctx, s.order)
              check(
                terms.quote === s.quote &&
                  terms.total === s.total &&
                  terms.seats === s.seats &&
                  terms.customer === s.customer &&
                  terms.product === s.product,
                'Reconcile changed order terms before billing',
              )
              const months = qty(v.months),
                divisor = BigInt(s.seats) * BigInt(months),
                n = BigInt(s.total)
              check(
                months <= 120 && n % divisor === 0n,
                'Use at most 120 months and an exact monthly seat rate in cents',
              )
              const account = await customer(ctx, s.customer)
              const document = {
                kind: 'Invoice',
                account,
                amount: decimal(n, 'USD'),
                start: v.start,
                months,
                due: v.due,
                terms: {
                  action: 'New',
                  product: s.product,
                  agreement: v.agreement,
                  seats: s.seats,
                  rate: decimal(n / divisor, 'USD'),
                },
              }
              s.entries.push(
                await prepare(ctx, s.book, 'Subscription ' + s.order + ' · ' + s.quote, {
                  action: 'bill',
                  document,
                }),
              )
            },
          ),
        owner &&
          ready.length > 0 &&
          act(
            'earn',
            'Recognize eligible amount',
            [
              select(
                'invoice',
                'Invoice',
                ready.map((i) => [i.id, i.reference + ' · ' + usd(i.ready)]),
              ),
              money('amount', 'Amount to recognize · USD'),
            ],
            async (v) => {
              await prepare(ctx, s.book, 'Recognition ' + s.order, {
                action: 'bill',
                document: { kind: 'Earn', invoice: v.invoice, amount: v.amount },
              })
            },
          ),
      ],
    )
  },
})
