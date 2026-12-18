import { z } from 'zod'
import { Platform, check } from './platform.ts'
import { ReadModel } from './read.ts'
import { availability, coverage, tabsFor } from '../shared/response.ts'
import type { View } from '../shared/response.ts'
import { day, groups, mayWork } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'

const ref = z.object({ id: z.string().min(1).max(64), version: z.number().int().positive() }).strict()
const text = z.string().trim().min(1).max(2000)
const command = z.discriminatedUnion('action', [
  z
    .object({ action: z.literal('route'), incident: ref, shift: ref, backup: z.boolean().optional() })
    .strict(),
  z
    .object({
      action: z.literal('link'),
      cases: z.array(ref).min(1).max(50),
      problem: ref.optional(),
      title: text.max(180).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal('update'),
      cases: z.array(ref).min(1).max(50),
      problem: ref,
      message: text,
    })
    .strict(),
  z
    .object({
      action: z.literal('exercise'),
      plan: ref,
      hours: z.number().nonnegative().max(8760),
      loss: z.number().nonnegative().max(8760),
      notes: text,
    })
    .strict(),
])
export class ResponseDesk {
  app: Platform
  read: ReadModel
  constructor(app: Platform) {
    this.app = app
    this.read = new ReadModel(app)
  }
  allow(view: View) {
    check(tabsFor(this.app.user, this.app.schemas).includes(view), 'Response view unavailable', 403)
  }
  async records(table: string, filter: Record<string, string> = {}) {
    return this.read.page(new URLSearchParams({ table, limit: '250', ...filter }))
  }
  async services(days: number, now = Date.now()) {
    this.allow('services')
    check([7, 30, 90].includes(days), 'Choose a 7, 30 or 90 day period')
    const from = now - days * day
    const list = await this.records('service', { state: 'Active' })
    const data = await this.app.q<{ doc: Item }>(
      "SELECT doc FROM galactique_records WHERE entity='outage' AND doc->'fields'->>'Service'=ANY($1::text[]) AND lifecycle<>'Canceled' AND (nullif(doc->'fields'->>'End','') IS NULL OR left(doc->'fields'->>'End',10)>=$2) ORDER BY updated DESC LIMIT 5001",
      [list.rows.map((r) => r.id), new Date(from - day).toISOString().slice(0, 10)],
    )
    check(data.length <= 5000, 'More than 5,000 matching outages. Choose a shorter period.')
    return {
      from,
      now,
      total: list.total,
      services: list.rows
        .map((r) =>
          availability(
            r,
            data.map((d) => d.doc),
            from,
            now,
          ),
        )
        .sort((a, b) => (a.remaining ?? Infinity) - (b.remaining ?? Infinity)),
      outages: data
        .map(({ doc: o }) => ({
          id: o.id,
          title: o.title,
          service: o.fields.Service,
          start: o.fields.Start,
          end: o.fields.End,
          state: o.state,
        }))
        .filter((o) => !o.start || o.start <= new Date(now + day).toISOString())
        .slice(0, 100),
    }
  }
  async roster(group: string, now: number, lock = false) {
    check(groups.includes(group), 'Unknown team')
    const shifts = await this.app.q<{ doc: Item }>(
      "SELECT doc FROM galactique_records WHERE entity='rotation' AND team=$1 AND ended=0 AND lifecycle IN ('Active','Scheduled') AND left(doc->'fields'->>'End',10)>=$2 AND left(doc->'fields'->>'Start',10)<=$3 ORDER BY id LIMIT 1001" +
        (lock ? ' FOR UPDATE' : ''),
      [
        group,
        new Date(now - day).toISOString().slice(0, 10),
        new Date(now + 2 * day).toISOString().slice(0, 10),
      ],
    )
    check(shifts.length <= 1000, 'Too many shifts in this window')
    return coverage(
      shifts.map((x) => x.doc),
      now,
      now + day,
    )
  }
  async shifts(group: string, now = Date.now()) {
    this.allow('shifts')
    const windows = await this.roster(group, now)
    const issues = await this.records('incident', { group, status: 'open', owner: '-' })
    return { group, windows, issues }
  }
  async problems(q: string) {
    this.allow('problems')
    const cases = await this.records('case', { status: 'open', q })
    const problems = await this.records('problem', { status: 'open' })
    return { cases, problems }
  }
  async drills() {
    this.allow('drills')
    return await this.records('continuity', { state: 'Approved' })
  }
  async get(view: string, p: URLSearchParams) {
    if (view === 'services') return this.services(Number(p.get('days') || 30))
    if (view === 'shifts') return this.shifts(p.get('group') || 'Service Desk')
    if (view === 'problems') return this.problems(p.get('q') || '')
    if (view === 'drills') return this.drills()
    check(false, 'Unknown view', 404)
  }
  async current(input: z.infer<typeof ref>, table: string) {
    const r = await this.app.require(input.id)
    check(
      r.table === table && !r.ended && input.version === r.version,
      'Record changed or closed. Refresh to continue.',
      409,
    )
    return r
  }
  async act(body: unknown) {
    const input = command.parse(body)
    const app = this.app
    if (input.action === 'route') {
      this.allow('shifts')
      const r = await this.current(input.incident, 'incident')
      check(!r.owner, 'Incident already assigned', 409)
      const [now] = await this.roster(r.group, Date.now(), true)
      check(now.people.length === 1, 'Resolve gaps or overlaps before dispatch', 409)
      const shift = now.people[0]
      check(shift.id === input.shift.id && shift.version === input.shift.version, 'Shift changed', 409)
      const name = input.backup ? shift.backup : shift.name
      const person = await app.member(name)
      check(person && mayWork(app.schema('incident'), person), 'Responder needs incident access')
      await app.mutate(r.id, {
        version: r.version,
        patch: { owner: name },
        internal: true,
        note: 'Routed by ' + shift.id + (input.backup ? ' · escalation' : ' · primary'),
      })
      check(r.owner === name, 'A routing rule changed the selected responder', 409)
      return { id: r.id }
    }
    if (input.action === 'exercise') {
      this.allow('drills')
      const plan = await this.current(input.plan, 'continuity')
      check(
        plan.state === 'Approved' && plan.approval === 'Approved',
        'An approved recovery plan is required',
      )
      const f = plan.fields
      check(
        f['Recovery time (hours)'] && f['Recovery point (hours)'] && f['Recovery steps'],
        'Add recovery targets and steps before approval',
      )
      const passed =
        input.hours <= Number(f['Recovery time (hours)']) &&
        input.loss <= Number(f['Recovery point (hours)'])
      const at = Date.now()
      let risk = ''
      if (!passed) {
        const open = await app.q<{ id: string }>(
          "SELECT id FROM galactique_records WHERE entity='risk' AND parent_id=$1 AND ended=0 ORDER BY id LIMIT 1",
          [plan.id],
        )
        risk =
          open[0]?.id ||
          (
            await app.create('risk', {
              title: ('Recovery target missed · ' + plan.title).slice(0, 180),
              parent: plan.id,
              description: input.notes,
            })
          ).id
      }
      plan.exercise = { at, passed, hours: input.hours, loss: input.loss }
      f['Last exercise'] = new Date(at).toISOString().slice(0, 10)
      await app.log(
        plan.id,
        'Recovery exercise',
        (passed ? 'Passed' : 'Target missed') +
          ' · ' +
          input.hours +
          ' h recovery · ' +
          input.loss +
          ' h data loss\n' +
          input.notes,
        true,
      )
      await app.save(plan)
      return { id: plan.id, passed, risk }
    }
    this.allow('problems')
    check(new Set(input.cases.map((x) => x.id)).size === input.cases.length, 'Select each case once')
    await app.hydrate(input.cases.map((x) => x.id))
    const cases = await Promise.all(input.cases.map((c) => this.current(c, 'case')))
    const problem = input.problem ? await this.current(input.problem, 'problem') : undefined
    if (input.action === 'link') {
      check(problem || input.title, 'Name the new problem or select an existing one')
      const source = problem || (await app.create('problem', { title: input.title! }))
      for (const r of cases) {
        check(!r.related.includes(source.id), 'A case is already linked', 409)
        check(r.related.length < 100, 'Too many related records')
        r.related.push(source.id)
        await app.log(r.id, 'Problem', 'Linked ' + source.id, true)
        await app.save(r)
      }
      await app.log(source.id, 'Case linkage', cases.map((c) => c.id).join(', '), true)
      await app.save(source)
      return { id: source.id }
    }
    check(
      problem && cases.every((c) => c.related.includes(problem.id)),
      'Only linked cases can receive this update',
      403,
    )
    for (const r of cases) await app.mutate(r.id, { version: r.version, note: input.message })
    await app.log(
      problem.id,
      'Public update',
      'Published to ' + cases.map((c) => c.id).join(', ') + '\n' + input.message,
      true,
    )
    await app.save(problem)
    return { id: problem.id }
  }
}
