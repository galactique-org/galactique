import {
  act,
  admin,
  check,
  date,
  define,
  f,
  money,
  panel,
  positive,
  ref,
  row,
  select,
  usd,
} from './core.ts'
import { control, charges, customer, members, rights } from './billing.ts'
import type { Billable } from './billing.ts'
import type { Claim } from '../../shared/expenses.ts'
type Amendment = { amount: string; reason: string; decision?: string }
type Allocation = { id: string; amount: string; journal: string; removed?: string }
type Grant = Billable & {
  purpose: string
  start: string
  end: string
  budget: string
  allocations: Allocation[]
  amendments: Amendment[]
  receipt?: string
}
export const grants = define<Grant>({
  key: 'grants',
  section: 'Programs',
  title: 'Restricted awards',
  description:
    'Assign eligible posted business expenses to sponsor budgets. Split across awards, amend limits, invoice and close after payment.',
  canStart: admin,
  members,
  fields: () => [
    ref('book', 'USD book'),
    ref('customer', 'Sponsor account ID'),
    f('purpose', 'Eligible expense purpose · exact match'),
    date('start', 'Start'),
    date('end', 'End'),
    money('budget', 'Award limit · USD'),
  ],
  async create(ctx, v) {
    await customer(ctx, v.customer)
    check(v.start <= v.end, 'Check the award dates')
    return {
      ...(await control(ctx, v.book)),
      customer: v.customer,
      bills: [],
      purpose: v.purpose,
      start: v.start,
      end: v.end,
      budget: String(positive(v.budget)),
      allocations: [],
      amendments: [],
    }
  },
  async render(ctx, s) {
    const { owner, controller } = rights(ctx, s)
    if (!owner && !controller) return
    const { app } = ctx
    const { adjust, billed, rows, pending, open } = await charges(ctx, s)
    const last = s.amendments.at(-1),
      review = last && !last.decision
    const budget = s.amendments.reduce(
      (n, a) => (a.decision === 'Approved' ? n + BigInt(a.amount) : n),
      BigInt(s.budget),
    )
    const active = s.allocations.filter((a) => !a.removed)
    const claims = await app.q<{ doc: Claim }>(
      'SELECT doc FROM galactique_expenses WHERE book=$1 AND id=ANY($2::text[])',
      [s.book, active.map((a) => a.id)],
    )
    const valid = (a: Allocation) =>
      claims.some(
        (c) => c.doc.id === a.id && c.doc.status === 'Posted' && c.doc.posting?.journal === a.journal,
      )
    const invalid = active.some((a) => !valid(a)),
      spent = active.reduce((n, a) => n + BigInt(a.amount), 0n)
    const done = !!s.receipt && !invalid && billed === spent && !open && !pending
    const edit = owner && !pending && !done && !review
    return panel(
      s.customer + ' · ' + s.purpose,
      done
        ? 'Closed'
        : invalid
          ? 'Check expense reversal'
          : review
            ? 'Amendment in review'
            : pending
              ? 'In review'
              : s.receipt
                ? 'Reconciliation required'
                : 'Active',
      {
        Eligible: s.start + ' – ' + s.end,
        Budget: usd(budget),
        Assigned: usd(spent),
        Remaining: usd(budget - spent),
        Invoiced: usd(billed),
        Outstanding: usd(open),
        Closeout: s.receipt || 'Pending',
      },
      [
        ...s.allocations.map((a) =>
          row(
            a.id,
            a.removed || a.journal,
            a.removed ? 'Removed' : valid(a) ? usd(a.amount) : 'Reversed',
          ),
        ),
        ...s.amendments.map((a) => row('Increase ' + usd(a.amount), a.reason, a.decision || 'Pending')),
        ...rows,
      ],
      [
        edit &&
          act(
            'split',
            'Assign expense',
            [f('id', 'Posted expense ID'), money('amount', 'Share · USD')],
            async (v) => {
              const [c] = await app.q<{ doc: Claim }>(
                'SELECT doc FROM galactique_expenses WHERE book=$1 AND id=$2 FOR UPDATE',
                [s.book, v.id],
              )
              const claim = c?.doc
              check(
                claim?.status === 'Posted' &&
                  claim.posting &&
                  claim.purpose === s.purpose &&
                  claim.date >= s.start &&
                  claim.date <= s.end,
                'Expense is ineligible for this award',
              )
              const amount = positive(v.amount)
              check(amount + spent <= budget, 'Insufficient award budget')
              const existing = await app.q<{ amount: string }>(
                "SELECT a->>'amount' AS amount FROM galactique_company_cases g CROSS JOIN LATERAL jsonb_array_elements(g.doc->'allocations') a WHERE g.kind='grants' AND a->>'id'=$1 AND a->>'removed' IS NULL",
                [v.id],
              )
              check(
                existing.reduce((n, a) => n + BigInt(a.amount), amount) <= BigInt(claim.net),
                'Combined allocations exceed the business share',
              )
              check(!active.some((a) => a.id === v.id), 'Expense already assigned to this award')
              s.allocations.push({ id: v.id, amount: String(amount), journal: claim.posting.journal })
            },
          ),
        edit &&
          active.length > 0 &&
          act(
            'remove',
            'Remove allocation',
            [
              select(
                'id',
                'Expense',
                active.map((a) => a.id),
              ),
              f('reason', 'Reason'),
            ],
            (v) => {
              active.find((a) => a.id === v.id)!.removed = v.reason
            },
          ),
        edit &&
          act(
            'amend',
            'Request increase',
            [money('amount', 'Increase · USD'), f('reason', 'Sponsor amendment')],
            (v) => {
              s.amendments.push({ amount: String(positive(v.amount)), reason: v.reason })
            },
          ),
        controller &&
          review &&
          act(
            'review',
            'Review amendment',
            [select('decision', 'Decision', ['Approved', 'Rejected'])],
            (v) => {
              last.decision = v.decision
            },
          ),
        edit &&
          !invalid &&
          spent !== billed &&
          act('bill', spent > billed ? 'Bill sponsor' : 'Credit sponsor', [], () =>
            adjust(spent - billed),
          ),
        !done &&
          controller &&
          !invalid &&
          !review &&
          !pending &&
          spent > 0n &&
          spent === billed &&
          open === 0n &&
          act('close', 'Confirm closeout', [ref('proof', 'Sponsor closeout reference')], async (v) => {
            await ctx.reserve('award closeout', v.proof)
            s.receipt = v.proof
          }),
      ],
    )
  },
})
