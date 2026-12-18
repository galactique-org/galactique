import {
  act,
  admin,
  check,
  define,
  f,
  integer,
  money,
  optional,
  panel,
  positive,
  qty,
  ref,
  requireRecord,
  row,
  select,
  usd,
} from './core.ts'
import { control, members, rights } from './billing.ts'
import type { Control } from './billing.ts'
import type { Posting } from './posting.ts'
import { prepare, posted, lines } from './posting.ts'
import type { Context } from './core.ts'
type Delivery = {
  receipt: string
  accepted: number
  rejected: number
  reason: string
  returns: { count: number; proof: string; reason: string }[]
}
type Invoice = Posting & { receipt: string; invoice: string; count: number; amount: string }
type Receiving = Control & {
  purchase: string
  stock: string
  product: string
  quantity: number
  price: string
  receipts: Delivery[]
  invoices: Invoice[]
  closed?: boolean
}

export async function claimInvoice(ctx: Context, book: string, code: string, id: string) {
  const [record] = await ctx.app.q<{ doc: Receiving }>(
    "SELECT doc FROM galactique_company_cases WHERE kind='receiving' AND code=$1 AND doc->>'owner'=$2 AND doc->>'book'=$3",
    [code, ctx.actor, book],
  )
  const bill = record?.doc.invoices.find((i) => i.invoice === id)
  check(
    bill && (await posted(ctx.app, bill.journal)) === 'Posted',
    'Select a posted supplier invoice in this book',
  )
  const reversal = await ctx.app.q(
    'SELECT 1 FROM galactique_journals j LEFT JOIN galactique_decisions d ON d.journal=j.id WHERE j.original=$1 AND d.journal IS NULL',
    [bill.journal],
  )
  check(!reversal.length, 'Review the pending supplier invoice reversal first', 409)
  await ctx.reserve('matched settlement', bill.journal)
  return { id: bill.invoice, purchase: record.doc.purchase, amount: bill.amount }
}
export const receiving = define<Receiving>({
  key: 'receiving',
  title: 'Partial receiving',
  section: 'Finance',
  description:
    'Use an ordered purchase and a matching stockroom. Record deliveries, returns and supplier invoices by receipt. Finish after payment reconciliation.',
  canStart: admin,
  members,
  fields: () => [
    ref('book', 'USD book'),
    ref('purchase', 'Purchase order ID'),
    ref('stock', 'Stockroom ID'),
  ],
  async create(ctx, v) {
    const order = await requireRecord(ctx.app, v.purchase, 'purchase'),
      stock = await requireRecord(ctx.app, v.stock, 'stock')
    const product = order.fields.Product
    check(
      order.state === 'Ordered' && order.approval === 'Approved',
      'Select an approved, unreceived order',
    )
    check(
      !stock.ended && stock.fields.Product === product,
      'Match the ordered product to an active stockroom',
    )
    const [reorder] = await ctx.app.q<{ source: string }>(
      "SELECT source FROM galactique_reviews WHERE rule='stock' AND followup=$1",
      [order.id],
    )
    check(!reorder || reorder.source === stock.id, 'Use the stockroom that requested replenishment')
    const price = order.fields['Unit price']
    check(
      /^\d{1,12}(\.\d{1,2})?$/.test(price),
      'Use an order price in USD with at most two decimal places',
    )
    const quantity = qty(order.fields.Quantity)
    check(
      quantity <= 9999999 && positive(price) * BigInt(quantity) <= 99999999999999n,
      'Order exceeds USD or unit limit',
    )
    await ctx.reserve('partial receiving', order.id)
    return {
      ...(await control(ctx, v.book)),
      purchase: order.id,
      stock: stock.id,
      product,
      quantity,
      price: String(positive(price)),
      receipts: [],
      invoices: [],
    }
  },
  async render(ctx, s) {
    const { owner, controller } = rights(ctx, s)
    if (!owner && !controller) return
    const history = await Promise.all(
      s.invoices.map(async (i) => {
        const status = await posted(ctx.app, i.journal)
        const [batch] = await ctx.app.q<{ journal?: string; code: string }>(
          "SELECT c.doc->'entries'->-1->>'journal' AS journal,c.code FROM galactique_company_links l JOIN galactique_company_cases c ON c.kind=l.kind AND c.code=l.code WHERE l.scope='matched settlement' AND l.source=$1",
          [i.journal],
        )
        const settled = !!batch?.journal && (await posted(ctx.app, batch.journal)) === 'Posted'
        return { ...i, status, batch: batch?.code, settled }
      }),
    )
    const active = history.filter((i) => ['Posted', 'Pending'].includes(i.status))
    const shipments = s.receipts.map((d) => {
      const count = d.accepted - d.returns.reduce((n, r) => n + r.count, 0)
      const remaining =
        count - active.filter((i) => i.receipt === d.receipt).reduce((n, i) => n + i.count, 0)
      return { ...d, count, remaining }
    })
    const available = shipments.filter((d) => d.remaining > 0)
    const accepted = shipments.reduce((n, d) => n + d.count, 0)
    const open = s.quantity - accepted
    const paid = active.filter((b) => b.settled).reduce((n, b) => n + BigInt(b.amount), 0n)
    const complete = open === 0 && !available.length && active.every((b) => b.settled)
    const editable = owner && !s.closed
    const choose = select(
      'receipt',
      'Receipt',
      available.map((d) => [d.receipt, d.receipt + ' · ' + d.remaining + ' available']),
    )
    const count = integer('count', 'Units')
    function delivery(v: { receipt: string; count: string }) {
      const d = available.find((d) => d.receipt === v.receipt)!
      check(qty(v.count) <= d.remaining, 'Quantity exceeds unbilled accepted units')
      return s.receipts.find((r) => r.receipt === v.receipt)!
    }
    async function move(delta: number, reason: string, proof: string) {
      const stock = await requireRecord(ctx.app, s.stock, 'stock')
      check(stock.fields.Product === s.product, 'Stockroom product changed')
      await ctx.app.moveStock(
        stock.id,
        {
          delta,
          version: stock.version,
          token: crypto.randomUUID(),
          reason: reason + ' ' + s.purchase + ' · ' + proof,
        },
        'receiving/' + proof,
      )
    }
    return panel(
      s.purchase + ' · ' + s.product,
      s.closed
        ? complete
          ? 'Closed'
          : 'Review clearing'
        : complete
          ? 'Ready to close'
          : open
            ? 'Awaiting delivery'
            : 'Reconciling',
      {
        Stockroom: s.stock,
        Ordered: s.quantity,
        Accepted: accepted,
        Outstanding: open,
        'Invoice basis': usd(BigInt(accepted) * BigInt(s.price)),
        Settled: usd(paid),
      },
      [
        ...shipments.flatMap((d) => [
          row(
            d.receipt,
            d.accepted + ' accepted · ' + d.rejected + ' rejected · ' + d.reason,
            d.remaining + ' unbilled',
          ),
          ...d.returns.map((r) => row(r.proof, d.receipt + ' · ' + r.reason, r.count + ' returned')),
        ]),
        ...history.map((i) =>
          row(
            i.invoice + ' · ' + usd(i.amount),
            i.receipt +
              ' · ' +
              i.count +
              ' units · ' +
              i.reference +
              (i.batch ? ' · Batch ' + i.batch : ''),
            i.settled ? 'Settled' : i.status,
          ),
        ),
      ],
      [
        editable &&
          open > 0 &&
          act(
            'receive',
            'Inspect delivery',
            [
              ref('receipt', 'Delivery reference'),
              integer('accepted', 'Accepted units'),
              integer('rejected', 'Rejected units', '0'),
              optional(f('reason', 'Rejected serials and reason')),
            ],
            async (v) => {
              const accepted = Number(v.accepted),
                rejected = Number(v.rejected)
              check(accepted + rejected > 0 && accepted <= open, 'Check remaining quantity')
              check(!rejected || v.reason, 'Record a reason for rejected units')
              await ctx.reserve('stock proof', v.receipt)
              if (accepted) await move(accepted, 'Partial receipt', v.receipt)
              s.receipts.push({ receipt: v.receipt, accepted, rejected, reason: v.reason, returns: [] })
            },
          ),
        editable &&
          !!available.length &&
          act(
            'return',
            'Return unbilled units',
            [choose, count, ref('proof', 'Return reference'), f('reason', 'Return reason')],
            async (v) => {
              const d = delivery({ receipt: v.receipt, count: v.count })
              await ctx.reserve('stock proof', v.proof)
              await move(-qty(v.count), 'Return', v.proof)
              d.returns.push({ count: qty(v.count), proof: v.proof, reason: v.reason })
            },
          ),
        editable &&
          !!available.length &&
          act(
            'match',
            'Match supplier invoice',
            [
              choose,
              count,
              ref('invoice', 'Unique supplier invoice code'),
              money('amount', 'Invoice total · USD'),
            ],
            async (v) => {
              delivery({ receipt: v.receipt, count: v.count })
              const amount = BigInt(s.price) * BigInt(v.count)
              check(positive(v.amount) === amount, 'Invoice differs from units at the approved price')
              await ctx.reserve('supplier invoice', v.invoice)
              const post = await prepare(ctx, s.book, 'Receipt ' + v.receipt + ' · ' + v.invoice, {
                action: 'submit',
                lines: lines([
                  ['1200', amount],
                  ['2000', -amount],
                ]),
              })
              s.invoices.push({
                ...post,
                receipt: v.receipt,
                invoice: v.invoice,
                count: qty(v.count),
                amount: String(amount),
              })
            },
          ),
        editable &&
          complete &&
          act('close', 'Close purchase', [], async () => {
            const order = await requireRecord(ctx.app, s.purchase, 'purchase')
            await ctx.reserve('partial receipt complete', s.purchase)
            const r = await ctx.app.mutate(s.purchase, { version: order.version, to: 'Received' })
            await ctx.app.mutate(s.purchase, { version: r.version, to: 'Closed' })
            s.closed = true
          }),
      ],
    )
  },
})
