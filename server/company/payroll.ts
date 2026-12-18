import {
  admin,
  act,
  check,
  define,
  f,
  independent,
  month,
  money,
  panel,
  person,
  positive,
  prorate,
  ref,
  row,
  usd,
  worker,
  cents,
  select,
} from './core.ts'
import type { Context } from './core.ts'
import { controllerAccess } from '../../shared/ledger.ts'
import { periodEnd } from '../../shared/receivables.ts'
import { fingerprint } from '../../shared/staging.ts'
import type { Card } from '../../shared/timekeeping.ts'
import { minutes } from '../../shared/timekeeping.ts'
import { ownerBook, prepare, lines, posted } from './posting.ts'
import type { Posting } from './posting.ts'
import { currentElection } from './workforce.ts'

type Rate = { start: string; hourly: string; reason: string }
type Amounts = { gross: string; deduction: string; bonus: string; net: string }
type Pay = Amounts & {
  period: string
  minutes: number
  signature: string
  rate: string
  expected: string
  difference: string
  components?: Amounts
  posting?: Posting
  settlement?: string
  reversal?: string
  void?: boolean
}
type EmployeePay = {
  worker: string
  account: string
  owner: string
  book: string
  controller: string
  rates: Rate[]
  history: Pay[]
}
const effectiveRate = (s: EmployeePay, period: string) =>
  s.rates
    .filter((r) => r.start <= period)
    .sort((a, b) => a.start.localeCompare(b.start))
    .at(-1)
async function calculate({ app }: Context, s: EmployeePay, period: string) {
  const rate = effectiveRate(s, period)
  check(rate, 'No rate covers this period')
  const cards = await app.q<{ doc: Card }>(
    "SELECT doc FROM galactique_timecards WHERE worker=$1 AND (left(doc->'approved'->>'start',7)=$2 OR left(doc->'pending'->>'start',7)=$2) ORDER BY id",
    [s.worker, period],
  )
  check(
    cards.length && !cards.some((c) => c.doc.pending),
    'Resolve pending corrections and approve time first',
    409,
  )
  const mins = cards.reduce((n, c) => n + minutes(c.doc.approved!), 0)
  const gross = prorate(BigInt(rate.hourly), mins, 60)
  const plans = await app.q<{ doc: Parameters<typeof currentElection>[0] }>(
    "SELECT doc FROM galactique_company_cases WHERE kind='benefits' AND doc->>'account'=$1 ORDER BY code",
    [s.account],
  )
  const deduction = plans.reduce(
    (sum, p) =>
      sum +
      BigInt(
        currentElection({ ...p.doc, history: p.doc.history.filter((e) => e.date <= periodEnd(period)) })
          ?.amount ?? 0,
      ),
    0n,
  )
  const awards = await app.q<{ amount: string }>(
    "SELECT a->>'bonus' AS amount FROM galactique_company_cases c CROSS JOIN LATERAL jsonb_array_elements(c.doc->'lines') a WHERE kind='awards' AND c.doc->>'status'='Published' AND left(c.doc->>'end',7)=$1 AND a->>'account'=$2",
    [period, s.account],
  )
  const bonus = awards.reduce((n, a) => n + BigInt(a.amount), 0n)
  const net = gross + bonus - deduction
  check(net >= 0n, 'Deductions exceed gross pay. Resolve the exception first')
  const input = {
    gross: String(gross),
    bonus: String(bonus),
    deduction: String(deduction),
    net: String(net),
  }
  const history = s.history.filter((h) => h.settlement && !h.reversal && h.period === period)
  const delta = (key: keyof Amounts) =>
    String(BigInt(input[key]) - history.reduce((n, h) => n + BigInt(h[key]), 0n))
  return {
    input,
    period,
    minutes: mins,
    rate: rate.hourly,
    gross: delta('gross'),
    deduction: delta('deduction'),
    bonus: delta('bonus'),
    net: delta('net'),
    expected: String(net),
    signature: await fingerprint({
      input,
      rate,
      cards: cards.map((c) => [c.doc.id, c.doc.version]),
      period,
    }),
  }
}
const pay = define<EmployeePay>({
  key: 'pay',
  section: 'People',
  title: 'Pay reconciliation',
  description:
    'Compare monthly USD pay with a supplied result. Reconcile late corrections and record settlement after ledger approval. Synthetic inputs only. Excludes statutory taxes.',
  canStart: admin,
  fields: () => [
    person('account', 'Worker'),
    ref('book', 'USD book'),
    month('start', 'Rate begins'),
    money('hourly', 'Hourly rate · USD'),
  ],
  async create({ app, actor, reserve }, v) {
    const w = await worker(app, v.account),
      b = await ownerBook(app, v.book)
    independent(w.account, actor)
    independent(w.account, b.controller)
    await reserve('pay profile', w.id)
    return {
      account: w.account,
      worker: w.id,
      owner: actor,
      controller: b.controller,
      book: v.book,
      rates: [{ start: v.start, hourly: String(positive(v.hourly)), reason: 'Initial' }],
      history: [],
    }
  },
  members: (s) => [s.owner, s.account, s.controller],
  async render(ctx, s) {
    const { actor, app, reserve } = ctx
    const owner = s.owner === actor && admin(app),
      controller = actor === s.controller && controllerAccess(app.user),
      mine = actor === s.account
    if (!owner && !controller && !mine) return
    const last = s.history.at(-1)
    const pending = last && !last.void && !last.settlement ? last : undefined
    const decision = pending?.posting ? await posted(app, pending.posting.journal) : undefined
    const paid = s.history.filter((h) => h.settlement && !h.reversal)
    const history = mine ? s.history.filter((h) => h.settlement) : s.history
    const year = history.at(-1)?.period.slice(0, 4) ?? ctx.today.slice(0, 4)
    const net = paid.filter((p) => p.period.startsWith(year)).reduce((t, p) => t + BigInt(p.net), 0n)
    const reversed = await app.q<{ original: string }>(
      'SELECT original FROM galactique_reversals WHERE original=ANY($1::text[])',
      [paid.map((p) => p.posting!.journal)],
    )
    const canReverse = paid.findLast((h) => reversed.some((r) => r.original === h.posting?.journal))
    const held =
      !!pending &&
      (pending.difference !== '0' ||
        !pending.components ||
        Object.values(pending.components).some((v) => v !== '0'))
    const affected = Array.from(new Set(paid.map((h) => h.period))).filter(
      (month) => paid.findLast((h) => h.period === month)?.rate !== effectiveRate(s, month)?.hourly,
    )
    return panel(
      s.account + ' · ' + s.book,
      mine
        ? 'Statements'
        : canReverse
          ? 'Reversal pending'
          : pending
            ? (decision ?? (held ? 'Hold' : 'Matched'))
            : 'Ready',
      {
        ['Net in ' + year]: usd(net),
        'Settled runs': paid.length,
        ...(!mine && pending
          ? { 'Parallel variance': usd(pending.difference), 'Recomputed net': usd(pending.expected) }
          : {}),
      },
      [
        ...(!mine && affected.length
          ? [row('Recheck settled months', affected.join(', '), 'Rate changed')]
          : []),
        ...(!mine && pending?.components
          ? [
              row(
                'Parallel differences',
                Object.entries(pending.components)
                  .map(([k, n]) => k + ' ' + usd(n))
                  .join(' · '),
                held ? 'Hold' : 'Matched',
              ),
            ]
          : []),
        ...(!mine
          ? s.rates.map((r) => row('Rate from ' + r.start, usd(r.hourly) + ' · ' + r.reason))
          : []),
        ...history.map((h) =>
          row(
            h.period + ' · ' + usd(h.net),
            h.minutes +
              ' min at ' +
              usd(h.rate) +
              ' · Wage change ' +
              usd(h.gross) +
              ' · Bonus ' +
              usd(h.bonus) +
              ' · Deduction ' +
              usd(h.deduction) +
              (h.posting ? ' · ' + h.posting.reference : ''),
            h.reversal ? 'Reversed' : (h.settlement ?? (h.void ? 'Voided' : 'In review')),
          ),
        ),
      ],
      [
        owner &&
          !pending &&
          act(
            'rate',
            'Set effective rate',
            [
              month('start', 'Effective month'),
              money('hourly', 'New hourly rate · USD'),
              f('reason', 'Reason'),
            ],
            (v) => {
              s.rates.push({ start: v.start, hourly: String(positive(v.hourly)), reason: v.reason })
            },
          ),
        owner &&
          !pending &&
          !canReverse &&
          act(
            'calculate',
            'Calculate difference',
            [
              month('period', 'Work month'),
              money('gross', 'Parallel wages · USD'),
              money('bonus', 'Parallel bonus · USD', '0'),
              money('deduction', 'Parallel deductions · USD', '0'),
              money('expected', 'Parallel full net · USD'),
            ],
            async (v) => {
              const { input, ...p } = await calculate(ctx, s, v.period)
              check(
                [p.gross, p.bonus, p.deduction].some((n) => n !== '0'),
                'No remaining pay difference',
                409,
              )
              const diff = (key: keyof Amounts) =>
                String(cents(key === 'net' ? v.expected : v[key]) - BigInt(input[key]))
              s.history.push({
                ...p,
                difference: diff('net'),
                components: {
                  net: diff('net'),
                  gross: diff('gross'),
                  deduction: diff('deduction'),
                  bonus: diff('bonus'),
                },
              })
            },
          ),
        owner &&
          !!pending &&
          (!decision || decision === 'Declined' || decision === 'Reversed') &&
          act('void', 'Void calculation', [], () => {
            pending.void = true
          }),
        owner &&
          !!pending &&
          !pending.posting &&
          !held &&
          !canReverse &&
          act('journal', 'Prepare payroll journal', [], async () => {
            const p = await calculate(ctx, s, pending.period)
            check(p.signature === pending.signature, 'Inputs changed. Void and recalculate.', 409)
            pending.posting = await prepare(ctx, s.book, 'Pay ' + ctx.code + ' · ' + p.period, {
              action: 'submit',
              lines: lines([
                ['6100', BigInt(p.gross) + BigInt(p.bonus)],
                ['2300', -BigInt(p.deduction)],
                ['1000', -BigInt(p.net)],
              ]),
            })
          }),
        controller &&
          !canReverse &&
          !!pending &&
          decision === 'Posted' &&
          act(
            'settle',
            'Record settlement',
            [
              ref('proof', 'Settlement reference'),
              select('direction', 'Direction', ['Pay', 'Recover', 'No cash']),
              money('amount', 'Absolute amount · USD'),
            ],
            async (v) => {
              const p = await calculate(ctx, s, pending.period)
              check(
                p.signature === pending.signature,
                'Inputs changed. Reverse the journal before recalculating.',
                409,
              )
              const net = BigInt(p.net)
              check(
                v.direction === (net > 0n ? 'Pay' : net < 0n ? 'Recover' : 'No cash') &&
                  cents(v.amount) === (net < 0n ? -net : net),
                'Settlement differs from the net change',
              )
              await reserve('pay settlement', v.proof)
              pending.settlement = v.proof
            },
          ),
        controller &&
          !pending &&
          !!canReverse &&
          act(
            'reverse',
            'Reconcile reversal ' + canReverse.period,
            [ref('proof', 'Reversal reference')],
            async (v) => {
              check(
                (await posted(app, canReverse.posting!.journal)) === 'Reversed',
                'Post the linked reversal in the ledger first',
                409,
              )
              await reserve('pay settlement', v.proof)
              canReverse.reversal = v.proof
            },
          ),
      ],
    )
  },
})
export const payroll = [pay]
