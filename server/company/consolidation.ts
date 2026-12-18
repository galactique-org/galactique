import {
  admin,
  act,
  check,
  define,
  f,
  integer,
  month,
  money,
  panel,
  positive,
  qty,
  ref,
  row,
  select,
  usd,
} from './core.ts'
import { bookView } from './posting.ts'
import { rights, members } from './billing.ts'
import type { Control } from './billing.ts'
import { scale, chart } from '../../shared/ledger.ts'
import type { Context } from './core.ts'
import { fingerprint } from '../../shared/staging.ts'
type Balances = Record<string, string>
type Entity = { book: string; signature: string; currency: string; rate: number; accounts: Balances }
type Pair = { debit: string; credit: string; amount: string; proof: string }
type Snapshot = { entities: Entity[]; pairs: Pair[]; balances: Balances; hash: string; reason?: string }
type Group = Control & {
  period: string
  entities: Entity[]
  pairs: Pair[]
  versions: Snapshot[]
  review: boolean
}
const amount = (n: bigint, d: bigint) => String((n < 0n ? -1n : 1n) * (((n < 0n ? -n : n) + d / 2n) / d))
async function translate(ctx: Context, code: string, period: string, rate: number, controller?: string) {
  const { book, totals, signature, closes } = await bookView(ctx.app, code, period)
  check(
    book.owner === ctx.actor && (!controller || book.controller === controller),
    'Choose books with the same owner and controller',
  )
  check(
    closes.some((c) => c.period === period),
    'Close the entity first',
  )
  check(book.currency !== 'USD' || rate === 1000000, 'Use 1000000 for USD')
  const d = 10n ** BigInt(scale[book.currency]) * 10000n
  const accounts: Balances = {}
  let adjustment = 0n
  for (const a of totals.accounts) {
    const translated = amount(BigInt(a.balance) * BigInt(rate), d)
    accounts[a.account] = translated
    adjustment -= BigInt(translated)
  }
  if (adjustment) accounts.Rounding = String(adjustment)
  return {
    entity: { book: code, signature, currency: book.currency, rate, accounts },
    controller: book.controller,
  }
}
function combine(entities: Entity[], pairs: Pair[]) {
  const balance: Balances = {},
    remaining = new Map<string, bigint>()
  for (const e of entities)
    for (const [id, n] of Object.entries(e.accounts)) remaining.set(e.book + '/' + id, BigInt(n))
  for (const p of pairs) {
    const debit = remaining.get(p.debit) ?? 0n,
      credit = remaining.get(p.credit) ?? 0n,
      n = BigInt(p.amount)
    check(
      p.debit.split('/')[0] !== p.credit.split('/')[0] && debit >= n && credit <= -n,
      'Choose opposite balances in different entities within the remaining limit',
    )
    remaining.set(p.debit, debit - n)
    remaining.set(p.credit, credit + n)
  }
  for (const [key, value] of remaining) {
    const id = key.split('/')[1]
    balance[id] = String(BigInt(balance[id] ?? 0) + value)
  }
  check(Object.values(balance).reduce((n, v) => n + BigInt(v), 0n) === 0n, 'Group is out of balance')
  return { balance, remaining }
}
const field = ref('book', 'Closed entity book')
const rate = integer('rate', 'USD per unit × 1,000,000', '1000000')
const summary = (values: Balances) =>
  Object.entries(values)
    .map(([id, n]) => (chart[id as keyof typeof chart] || id) + ' ' + usd(n))
    .join(' · ')
export const consolidation = define<Group>({
  key: 'group',
  section: 'Finance',
  title: 'Group consolidation',
  description:
    'Combine closed entity ledgers at supplied exchange rates. Review elimination pairs and retain each approved USD snapshot.',
  canStart: admin,
  members,
  fields: () => [month('period', 'Reporting month'), field, rate],
  async create(ctx, v) {
    const { entity, controller } = await translate(ctx, v.book, v.period, qty(v.rate))
    return {
      owner: ctx.actor,
      controller,
      period: v.period,
      book: v.book,
      entities: [entity],
      pairs: [],
      versions: [],
      review: false,
    }
  },
  async render(ctx, s) {
    const { owner, controller } = rights(ctx, s)
    if (!owner && !controller) return
    const last = s.versions.at(-1),
      locked = !!last && !last.reason,
      edit = owner && !locked && !s.review
    const { balance, remaining } = combine(s.entities, s.pairs)
    const options = (sign: bigint) =>
      Array.from(remaining)
        .filter(([k, v]) => sign * v > 0n && !k.endsWith('/Rounding'))
        .map(([k]) => k)
    const debit = options(1n),
      credit = options(-1n)
    return panel(
      ctx.code + ' · ' + s.period,
      locked ? 'Locked' : s.review ? 'In review' : 'Draft',
      { Entities: s.entities.length, Versions: s.versions.length, Controller: s.controller },
      [
        row('Consolidated balances', summary(balance) || 'No movements', 'USD'),
        ...s.entities.map((e) =>
          row(
            e.book + ' · ' + e.currency + ' × ' + e.rate / 1000000,
            summary(e.accounts) + ' · ' + e.signature,
            'Closed',
          ),
        ),
        ...s.pairs.map((p) => row(p.debit + ' ↔ ' + p.credit, p.proof, usd(p.amount))),
        ...s.versions.map((v, i) =>
          row(
            'Approved version ' + (i + 1),
            [
              summary(v.balances),
              v.hash,
              ...v.entities.map(
                (e) =>
                  e.book + ' × ' + e.rate / 1000000 + ' · ' + e.signature + ' · ' + summary(e.accounts),
              ),
              ...v.pairs.map((p) => p.debit + ' ↔ ' + p.credit + ' ' + usd(p.amount) + ' · ' + p.proof),
              v.reason,
            ]
              .filter(Boolean)
              .join('\n'),
            v.reason ? 'Reopened' : 'Locked',
          ),
        ),
      ],
      [
        edit &&
          act('entity', 'Add or retranslate entity', [field, rate], async (v) => {
            const { entity } = await translate(ctx, v.book, s.period, qty(v.rate), s.controller)
            const index = s.entities.findIndex((e) => e.book === v.book)
            if (index >= 0) s.entities[index] = entity
            else s.entities.push(entity)
            combine(s.entities, s.pairs)
          }),
        edit &&
          debit.length > 0 &&
          credit.length > 0 &&
          s.entities.length > 1 &&
          act(
            'pair',
            'Eliminate pair',
            [
              select('debit', 'Debit balance', debit),
              select('credit', 'Credit balance', credit),
              money('amount', 'Eliminate · USD'),
              f('proof', 'Intercompany reference'),
            ],
            (v) => {
              check(!s.pairs.some((p) => p.proof === v.proof), 'Duplicate elimination reference')
              s.pairs.push({
                debit: v.debit,
                credit: v.credit,
                amount: String(positive(v.amount)),
                proof: v.proof,
              })
              combine(s.entities, s.pairs)
            },
          ),
        edit &&
          s.pairs.length > 0 &&
          act('undo', 'Undo last elimination', [], () => {
            s.pairs.pop()
          }),
        edit &&
          s.entities.length > 1 &&
          act('submit', 'Request close', [], () => {
            s.review = true
          }),
        controller &&
          s.review &&
          act('return', 'Return to preparer', [], () => {
            s.review = false
          }),
        controller &&
          s.review &&
          act('approve', 'Lock consolidation', [], async () => {
            const snapshot = { entities: s.entities, pairs: s.pairs, balances: balance }
            s.versions.push({ ...snapshot, hash: await fingerprint({ ...snapshot, period: s.period }) })
            s.review = false
          }),
        controller &&
          locked &&
          act('reopen', 'Reopen group', [f('reason', 'Reason for new revision')], (v) => {
            last!.reason = v.reason
          }),
      ],
    )
  },
})
