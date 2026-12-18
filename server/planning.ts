import { z } from 'zod'
import { mayWork, canApprove } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'
import { check, Platform } from './platform.ts'
import { ReadModel } from './read.ts'
const ref = z.object({ id: z.string().max(64), version: z.number().int().positive() }).strict()
const draft = z
  .object({
    action: z.literal('save'),
    title: z.string().trim().min(1).max(90),
    year: z.number().int().min(2000).max(2200),
    goal: ref,
    limit: z.number().positive().max(1e11).multipleOf(0.01),
    items: z.array(ref).min(1).max(50),
  })
  .strict()
const confirm = z.object({ action: z.literal('fund'), id: z.uuid() }).strict()
type Line = { id: string; version: number; title: string; cost: number; benefit: number }
export type Scenario = {
  id: string
  title: string
  year: number
  goal: { id: string; title: string; version: number }
  limit: number
  items: Line[]
  cost: number
  benefit: number
  creator: string
  created: number
  funded?: number
  approver?: string
  projects?: string[]
}
const money = (value: string) => {
  const num = Number(value)
  check(
    Number.isFinite(num) && num >= 0 && num <= 1e11 && /^\d+(\.\d{1,2})?$/.test(value),
    'Use a positive amount or zero with up to two decimal places',
  )
  return Math.round(num * 100)
}
function line(r: Item): Line {
  check(
    r.table === 'demand' && r.approval === 'Approved' && r.state === 'Approved' && !r.ended,
    'Only approved demands can be planned',
  )
  check(r.fields.Budget, 'Set the demand budget before planning')
  return {
    id: r.id,
    title: r.title,
    version: r.version,
    cost: money(r.fields.Budget),
    benefit: money(r.fields.Benefit || '0'),
  }
}
export class Planning {
  app: Platform
  constructor(app: Platform) {
    this.app = app
    check(
      ['goal', 'project', 'demand'].every((k) => mayWork(app.schema(k), app.user)),
      'Portfolio access required',
      403,
    )
  }
  reviewer() {
    return canApprove(this.app.schema('demand'), this.app.user)
  }
  async list() {
    const read = new ReadModel(this.app)
    const goals = await read.page(new URLSearchParams('table=goal&state=Active&limit=250'))
    const demands = await read.page(
      new URLSearchParams('table=demand&state=Approved&approval=Approved&limit=250'),
    )
    const plans = await this.app.q<{ doc: Scenario }>(
      "SELECT doc FROM galactique_config WHERE id LIKE 'scenario:%' ORDER BY (doc->>'created')::bigint DESC LIMIT 100",
    )
    return {
      goals: goals.rows,
      demands: demands.rows,
      plans: plans.map((p) => p.doc),
      reviewer: this.reviewer(),
    }
  }
  async act(body: unknown) {
    const input = z.discriminatedUnion('action', [draft, confirm]).parse(body)
    const app = this.app
    let plan: Scenario
    if (input.action === 'save') {
      check(
        new Set(input.items.map((i) => i.id)).size === input.items.length,
        'Choose each demand only once',
      )
      await app.hydrate([input.goal.id, ...input.items.map((i) => i.id)])
      const g = app.get(input.goal.id)
      check(
        g.table === 'goal' && g.state === 'Active' && g.version === input.goal.version,
        'Choose a current active goal',
      )
      const items = input.items.map((i) => {
        const r = app.get(i.id)
        check(r.version === i.version, 'Demand changed. Rebuild this scenario.', 409)
        return line(r)
      })
      plan = {
        id: crypto.randomUUID(),
        title: input.title,
        year: input.year,
        creator: app.user.name,
        created: Date.now(),
        goal: { id: g.id, title: g.title, version: g.version },
        items,
        limit: Math.round(input.limit * 100),
        cost: items.reduce((n, l) => n + l.cost, 0),
        benefit: items.reduce((n, l) => n + l.benefit, 0),
      }
      await app.set('scenario:' + plan.id, plan)
      await app.log(g.id, 'Scenario', 'Saved ' + plan.title + ' · ' + plan.year, true)
      return plan
    }
    check(this.reviewer(), 'Demand approval required', 403)
    const [row] = await app.q<{ doc: Scenario }>(
      'SELECT doc FROM galactique_config WHERE id=$1 FOR UPDATE',
      ['scenario:' + input.id],
    )
    check(row && !row.doc.funded, 'Scenario unavailable or already funded', 409)
    plan = row.doc
    check(
      !app.user.managed || plan.creator !== app.user.name,
      'Another reviewer must confirm funding',
      403,
    )
    check(plan.cost <= plan.limit, 'Scenario exceeds its budget')
    const ids = plan.items.map((l) => l.id)
    await app.q('SELECT id FROM galactique_records WHERE id=ANY($1::text[]) ORDER BY id FOR UPDATE', [
      [plan.goal.id, ...ids],
    ])
    await app.hydrate([plan.goal.id, ...ids])
    const goal = app.get(plan.goal.id)
    check(
      goal.state === 'Active' && goal.version === plan.goal.version,
      'Goal changed. Rebuild the scenario.',
      409,
    )
    check(
      !(
        await app.q(
          "SELECT 1 FROM galactique_records WHERE entity='project' AND parent_id=ANY($1::text[]) AND lifecycle<>'Canceled' LIMIT 1",
          [ids],
        )
      ).length,
      'A demand already has a project',
      409,
    )
    for (const item of plan.items) {
      const d = app.get(item.id)
      check(
        d.version === item.version && line(d).cost === item.cost,
        'Demand changed. Rebuild this scenario.',
        409,
      )
      check(await app.independent(d), 'An independent reviewer is required', 403)
    }
    const claimed = await app.q(
      'INSERT INTO galactique_config(id,doc) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id',
      ['funded:' + plan.year + ':' + goal.id, JSON.stringify(plan.id)],
    )
    check(claimed.length, 'This goal already has a funded scenario for the selected year', 409)
    plan.projects = []
    for (const item of plan.items) {
      const d = app.get(item.id)
      const project = await app.create('project', {
        title: item.title,
        parent: d.id,
        fields: {
          Goal: goal.id,
          Budget: (item.cost / 100).toFixed(2),
          Portfolio: plan.title + ' · ' + plan.year,
        },
      })
      plan.projects.push(project.id)
      await app.mutate(d.id, {
        version: d.version,
        to: 'Completed',
        note: 'Funded via ' + plan.title,
        internal: true,
      })
    }
    plan.approver = app.user.name
    plan.funded = Date.now()
    await app.set('scenario:' + plan.id, plan)
    await app.log(goal.id, 'Funding', 'Funded ' + plan.title + ' · ' + plan.projects.join(', '), true)
    return plan
  }
}
