import {
  admin,
  act,
  cents,
  check,
  define,
  f,
  integer,
  month,
  money,
  panel,
  positive,
  prorate,
  qty,
  ref,
  requireRecord,
  row,
  select,
  usd,
} from './core.ts'
import { posted, prepare, bookView, lines } from './posting.ts'
import type { Posting } from './posting.ts'
import { control, rights, members, charges, customer } from './billing.ts'
import type { Control, Billable } from './billing.ts'
import { monthIndex } from '../../shared/receivables.ts'
import { minutes } from '../../shared/timekeeping.ts'
import type { Card } from '../../shared/timekeeping.ts'
import { receiving, claimInvoice } from './receiving.ts'
import { subscriptions } from './subscriptions.ts'
import { consolidation } from './consolidation.ts'
const book = ref('book', 'USD book')
type Batch = Control & {
  items: { id: string; purchase: string; amount: string }[]
  sealed: boolean
  attempts: { id: string; status: string; proof?: string }[]
  entries: Posting[]
}
const batches = define<Batch>({
  key: 'payments',
  section: 'Finance',
  title: 'Payment reconciliation',
  description:
    'Reconcile approved purchase invoices with simulated USD bank instructions and statements. Legacy Paid indicates review completion. No funds move.',
  canStart: admin,
  fields: () => [book],
  members,
  async create(ctx, v) {
    return { ...(await control(ctx, v.book)), items: [], sealed: false, attempts: [], entries: [] }
  },
  async render(ctx, s) {
    const { owner, controller } = rights(ctx, s)
    if (!owner && !controller) return
    const total = s.items.reduce((n, i) => n + BigInt(i.amount), 0n)
    const last = s.attempts.at(-1)
    const history = await Promise.all(
      s.entries.map(async (e) => ({ ...e, status: await posted(ctx.app, e.journal) })),
    )
    const latest = history.at(-1)?.status
    const status =
      latest === 'Posted'
        ? 'Reconciled'
        : latest === 'Pending'
          ? 'Journal in review'
          : (last?.status ?? (s.sealed ? 'Ready' : 'Draft'))
    return panel(
      s.book + ' · ' + ctx.code,
      status,
      { Invoices: s.items.length, Amount: usd(total), Reviewer: s.controller },
      [
        ...s.items.map((i) => row(i.id, i.purchase, usd(i.amount))),
        ...s.attempts.map((a) => row(a.id, a.proof || 'Awaiting statement', a.status)),
        ...history.map((e) => row(e.period, e.reference, e.status)),
      ],
      [
        owner &&
          !s.sealed &&
          act('add', 'Add reviewed invoice', [ref('invoice', 'Invoice ID')], async (v) => {
            const invoice = await requireRecord(ctx.app, v.invoice, 'invoice')
            const purchase = invoice.fields['Purchase order']
            check(
              invoice.state === 'Paid' && purchase,
              'Complete purchase matching and invoice review first',
            )
            await ctx.reserve('purchase settlement', purchase)
            s.items.push({ id: invoice.id, purchase, amount: String(positive(invoice.fields.Amount)) })
          }),
        owner &&
          !s.sealed &&
          act(
            'matched',
            'Add partial receipt invoice',
            [ref('code', 'Partial receiving record code'), ref('invoice', 'Supplier invoice code')],
            async (v) => {
              s.items.push(await claimInvoice(ctx, s.book, v.code, v.invoice))
            },
          ),
        owner &&
          !s.sealed &&
          s.items.length > 0 &&
          act('seal', 'Submit batch', [], () => {
            s.sealed = true
          }),
        controller &&
          s.sealed &&
          (!last || last.status === 'Rejected') &&
          act('release', 'Release simulation', [], () => {
            s.attempts.push({ id: crypto.randomUUID(), status: 'Released' })
          }),
        controller &&
          last?.status === 'Released' &&
          act('timeout', 'Record timeout', [], () => {
            last.status = 'Inquiry required'
          }),
        controller &&
          last &&
          ['Released', 'Inquiry required'].includes(last.status) &&
          act(
            'confirm',
            'Record bank inquiry',
            [
              f('id', 'Instruction ID'),
              select('result', 'Outcome', ['Settled', 'Rejected']),
              money('amount', 'Settled amount · USD'),
              ref('proof', 'Statement reference'),
            ],
            async (v) => {
              check(v.id === last.id, 'Check the instruction ID')
              check(
                cents(v.amount) === (v.result === 'Settled' ? total : 0n),
                'Statement amount differs',
              )
              await ctx.reserve('bank proof', v.proof)
              last.status = v.result
              last.proof = v.proof
            },
          ),
        owner &&
          last?.status === 'Settled' &&
          latest !== 'Posted' &&
          latest !== 'Pending' &&
          act('journal', 'Prepare clearing journal', [], async () => {
            s.entries.push(
              await prepare(ctx, s.book, 'Batch ' + ctx.code, {
                action: 'submit',
                lines: lines([
                  ['2000', total],
                  ['1000', -total],
                ]),
              }),
            )
          }),
      ],
    )
  },
})
type Event = Posting & {
  kind: 'Acquire' | 'Depreciate' | 'Dispose'
  amount: string
  center: string
  acc: string
}
type Equipment = Control & {
  asset: string
  start: string
  cost: string
  life: number
  salvage: string
  centers: { center: string; period: string }[]
  entries: Event[]
}
const equipment = define<Equipment>({
  key: 'equipment',
  section: 'Finance',
  title: 'Fixed assets',
  description:
    'Use the cost on a hardware record. Post straight-line depreciation in full months from service, transfers and disposal through the ledger.',
  canStart: admin,
  members,
  fields: () => [
    book,
    ref('asset', 'Hardware asset ID'),
    month('start', 'In service'),
    integer('life', 'Useful life in months'),
    money('salvage', 'Residual value · USD', '0'),
    ref('center', 'Cost center'),
  ],
  async create(ctx, v) {
    const a = await requireRecord(ctx.app, v.asset, 'asset')
    check(a.state !== 'Retired' && a.fields.Cost, 'Use an active asset with a cost')
    const cost = positive(a.fields.Cost),
      salvage = cents(v.salvage)
    check(salvage < cost, 'Residual value must be below cost')
    await ctx.reserve('asset book', v.book + '/' + v.asset)
    return {
      ...(await control(ctx, v.book)),
      asset: a.id,
      start: v.start,
      cost: String(cost),
      life: qty(v.life),
      salvage: String(salvage),
      centers: [{ center: v.center, period: v.start }],
      entries: [],
    }
  },
  async render(ctx, s) {
    const { owner, controller } = rights(ctx, s)
    if (!owner && !controller) return
    const { current } = await bookView(ctx.app, s.book)
    const history = await Promise.all(
      s.entries.map(async (e) => ({ ...e, status: await posted(ctx.app, e.journal) })),
    )
    const active = history.filter((e) => e.status === 'Posted'),
      pending = history.some((e) => e.status === 'Pending')
    const bought = active.some((e) => e.kind === 'Acquire'),
      sold = active.find((e) => e.kind === 'Dispose')
    const cost = BigInt(s.cost),
      acc = active.reduce((n, e) => (e.kind === 'Depreciate' ? n + BigInt(e.amount) : n), 0n)
    const months = Math.max(0, Math.min(s.life, monthIndex(current) - monthIndex(s.start) + 1))
    const due = prorate(cost - BigInt(s.salvage), months, s.life) - acc
    const center = s.centers.at(-1)!.center
    const conflict = (!bought && (acc > 0n || !!sold)) || !!(sold && BigInt(sold.acc) !== acc)
    const can = owner && !pending && !sold && !conflict && current >= s.start
    async function record(kind: Event['kind'], amount: bigint, accounts: Parameters<typeof lines>[0]) {
      const post = await prepare(ctx, s.book, kind + ' ' + s.asset + ' · ' + center, {
        action: 'submit',
        lines: lines(accounts),
      })
      s.entries.push({ ...post, center, kind, acc: String(acc), amount: String(amount) })
    }
    return panel(
      s.asset + ' · ' + s.book,
      conflict
        ? 'Review reversals'
        : pending
          ? 'In review'
          : sold
            ? 'Disposed'
            : bought
              ? 'In service'
              : 'Scheduled',
      {
        Cost: usd(cost),
        Residual: usd(s.salvage),
        'In service': s.start,
        Life: s.life + ' months',
        Center: center,
        Accumulated: usd(acc),
        'Carrying value': usd(bought && !sold ? cost - acc : 0n),
        ['Due through ' + current]: usd(bought && !sold ? due : 0n),
      },
      [
        ...s.centers.map((c) => row(c.period, c.center, 'Cost center')),
        ...history.map((e) =>
          row(
            e.kind + ' · ' + e.period,
            e.center + ' · ' + usd(e.amount) + ' · ' + e.reference,
            e.status,
          ),
        ),
      ],
      [
        can &&
          !bought &&
          act('acquire', 'Capitalize asset', [], () =>
            record('Acquire', cost, [
              ['1500', cost],
              ['2000', -cost],
            ]),
          ),
        can &&
          bought &&
          act('transfer', 'Transfer cost center', [ref('center', 'New center')], (v) => {
            check(center !== v.center, 'Choose a different center')
            s.centers.push({ center: v.center, period: current })
          }),
        can &&
          bought &&
          due > 0n &&
          act('depreciate', 'Post depreciation', [], () =>
            record('Depreciate', due, [
              ['6200', due],
              ['1590', -due],
            ]),
          ),
        can &&
          bought &&
          due === 0n &&
          act('dispose', 'Retire asset', [money('proceeds', 'Cash proceeds · USD')], (v) => {
            const cash = cents(v.proceeds)
            return record('Dispose', cash, [
              ['1000', cash],
              ['1590', acc],
              ['6300', cost - acc - cash],
              ['1500', -cost],
            ])
          }),
      ],
    )
  },
})
type Rate = { start: string; cost: string; fee: string }
type Project = Billable & {
  project: string
  cap: string
  capacity: number
  rates: Rate[]
  cards: string[]
}
const rate = [
  month('start', 'Effective month'),
  money('cost', 'Cost per hour · USD'),
  money('fee', 'Bill per hour · USD'),
]
const projects = define<Project>({
  key: 'projects',
  section: 'Finance',
  title: 'Project billing',
  description:
    'Link approved time to a project, calculate margin under a fee cap, then adjust receivables after corrections.',
  canStart: admin,
  members,
  fields: () => [
    book,
    ref('project', 'Project ID'),
    ref('customer', 'Active customer ID'),
    integer('capacity', 'Planned hours'),
    money('cap', 'Fee cap · USD'),
    ...rate,
  ],
  async create(ctx, v) {
    await requireRecord(ctx.app, v.project, 'project')
    await customer(ctx, v.customer)
    await ctx.reserve('project billing', v.project)
    return {
      ...(await control(ctx, v.book)),
      customer: v.customer,
      project: v.project,
      capacity: qty(v.capacity),
      cap: String(positive(v.cap)),
      rates: [{ start: v.start, cost: String(positive(v.cost)), fee: String(positive(v.fee)) }],
      cards: [],
      bills: [],
    }
  },
  async render(ctx, s) {
    const { owner, controller } = rights(ctx, s)
    if (!owner && !controller) return
    const cards = await ctx.app.q<{ doc: Card }>(
      'SELECT doc FROM galactique_timecards WHERE id=ANY($1::text[]) ORDER BY id',
      [s.cards],
    )
    let mins = 0,
      cost = 0n,
      fee = 0n,
      hold = cards.length !== s.cards.length
    const work = cards.map(({ doc: c }) => {
      const b = c.approved
      const r = s.rates
        .filter((r) => b && r.start <= b.start.slice(0, 7))
        .sort((a, b) => a.start.localeCompare(b.start))
        .at(-1)
      if (!b || !r || c.pending) hold = true
      if (b && r) {
        const time = minutes(b)
        mins += time
        cost += prorate(BigInt(r.cost), time, 60)
        fee += prorate(BigInt(r.fee), time, 60)
      }
      return row(
        c.account + ' · ' + c.id,
        b ? b.start.slice(0, 10) + ' · ' + minutes(b) + ' min · v' + c.version : 'No approved time',
        c.pending ? 'Pending' : r ? 'Approved' : 'Missing rate',
      )
    })
    const target = fee > BigInt(s.cap) ? BigInt(s.cap) : fee
    const { adjust, billed, rows, pending, open } = await charges(ctx, s)
    const delta = target - billed
    return panel(
      s.project + ' · ' + s.customer,
      hold ? 'Check time and rates' : pending ? 'In review' : delta ? 'Adjustment due' : 'Current',
      {
        Utilization: ((100 * mins) / (s.capacity * 60)).toFixed(1) + '%',
        Minutes: mins,
        Cost: usd(cost),
        Cap: usd(s.cap),
        Fees: usd(target),
        Margin: usd(target - cost),
        Invoiced: usd(billed),
        Open: usd(open),
        Adjustment: usd(delta),
      },
      [
        ...s.rates.map((r) => row(r.start, 'Cost ' + usd(r.cost) + ' · bill ' + usd(r.fee), 'Hourly')),
        ...work,
        ...rows,
      ],
      [
        owner &&
          !pending &&
          act('rate', 'Add rate', rate, (v) => {
            check(!s.rates.some((r) => r.start === v.start), 'Rate already defined')
            s.rates.push({
              start: v.start,
              cost: String(positive(v.cost)),
              fee: String(positive(v.fee)),
            })
          }),
        owner &&
          !pending &&
          act('link', 'Assign time', [f('id', 'Approved time card ID')], async (v) => {
            const [c] = await ctx.app.q<{ doc: Card }>(
              'SELECT doc FROM galactique_timecards WHERE id=$1',
              [v.id],
            )
            check(c?.doc.approved && !c.doc.pending, 'Choose an approved time card')
            await ctx.reserve('project time', v.id)
            s.cards.push(v.id)
          }),
        owner &&
          !hold &&
          !pending &&
          delta !== 0n &&
          act('bill', delta < 0n ? 'Prepare credit' : 'Prepare invoice', [], () => adjust(delta)),
      ],
    )
  },
})
export const finance = [subscriptions, receiving, batches, consolidation, equipment, projects]
