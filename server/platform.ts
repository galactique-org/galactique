import { runRules } from './automations.ts'
import type { LiveRule } from '../shared/automations.ts'
import { guideBlocker } from '../shared/guides.ts'
import { utc } from '../shared/response.ts'
import {
  participantPaths,
  matchesPath,
  isExternal,
  canRepresent,
  serviceFor,
  intake,
  hasDuty,
} from '../shared/participation.ts'
import { edges, indexLinks } from './relations.ts'
import { amount, blocker, childBlocker } from '../shared/business.ts'
import { z } from 'zod'
import { base, catalog } from '../shared/catalog.ts'
import {
  day,
  hour,
  groups,
  people,
  publicFields,
  mayWork,
  assignable,
  next,
  canApprove,
  closedStates,
  overdue,
} from '../shared/model.ts'
import type { Item, Schema, Person, Flow, Entry, Settings } from '../shared/model.ts'
import { derivePriority, matchFlow } from '../shared/logic.ts'
import type { Query } from './storage.ts'
import { servicePolicy } from './calendars.ts'
import { deadline } from '../shared/incident-clock.ts'
export class Fault extends Error {
  status: number
  constructor(message: string, status = 422) {
    super(message)
    this.status = status
  }
}
export function check(ok: unknown, msg: string, status?: number): asserts ok {
  if (!ok) throw new Fault(msg, status)
}
const name = z.string().trim().min(1).max(180),
  short = z.string().trim().max(240),
  long = z.string().trim().max(24000)
const values = z.record(name, long)
const draft = z
  .object({
    title: name,
    description: long,
    priority: z.number().int().min(1).max(4),
    owner: short,
    group: name,
    requester: name,
    fields: values,
    parent: short,
    related: z.array(name).max(100),
  })
  .partial()
  .strict()
const config = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/),
  label: name,
  prefix: z.string().regex(/^[A-Z]{2,8}$/),
  group: name,
  states: z.array(name).min(2).max(15),
  fields: z
    .array(
      z.object({
        label: name,
        type: z.enum([
          'text',
          'textarea',
          'date',
          'datetime-local',
          'number',
          'select',
          'email',
          'money',
          'reference',
          'url',
        ]),
        options: z.array(name).optional(),
        required: z.boolean().optional(),
        ref: short.optional(),
      }),
    )
    .max(50),
  gate: short.optional(),
  private: z.boolean().optional(),
  sla: z.number().int().min(1).max(8760).optional(),
})
const rule = z.object({
  id: short.optional(),
  name,
  table: name,
  when: z.enum(['created', 'updated', 'transition', 'breached']),
  condition: short,
  equals: short,
  active: z.boolean(),
  actions: z
    .array(
      z.object({
        kind: z.enum(['route', 'assign', 'priority', 'create', 'note', 'notify', 'decide']),
        value: name,
        title: short.optional(),
        rows: z
          .array(
            z.object({
              equals: name,
              group: name,
              priority: z.enum(['', '1', '2', '3', '4']).optional(),
            }),
          )
          .max(50)
          .optional(),
      }),
    )
    .min(1)
    .max(10),
})
const prefs = z.object({
  read: z.number().int(),
  favorites: z.array(name).max(100),
  views: z
    .array(
      z.object({
        name,
        route: z
          .string()
          .regex(/^#[a-zA-Z0-9_/?&=.%+~-]+$/)
          .max(1000),
      }),
    )
    .max(100),
})
const json = JSON.stringify
export class Platform {
  q: Query
  user: Person
  members: Person[]
  schemas: Schema[] = []
  items: Item[] = []
  originalOwners = new Map<string, string>()
  originalRequesters = new Map<string, string>()
  changed = new Set<string>()
  flows: Flow[] = []
  automations: LiveRule[] = []
  settings: Settings = { favorites: [], read: 0, views: [] }
  constructor(q: Query, user: Person) {
    this.q = q
    this.user = user
    this.members = user.managed ? [user] : people
  }
  async member(name: string) {
    let person = this.members.find((p) => p.name === name)
    if (!person && name && this.user.managed) {
      const [row] = await this.q<Person>(
        `SELECT account AS name,team AS "group",role,models,true AS managed,profile->'approvals' AS approvals,profile->'duties' AS duties,profile->'external' AS external FROM galactique_principals WHERE active AND account=$1`,
        [name],
      )
      if (row) {
        this.members.push(row)
        person = row
      }
    }
    return person
  }
  async directory() {
    if (
      isExternal(this.user) ||
      this.user.role === 'employee' ||
      (!this.user.models?.length && this.user.duties?.every((d) => d === 'technician'))
    )
      return [this.user]
    const all = this.user.managed
      ? await this.q<Person>(
          `SELECT account AS name,team AS "group",role,models,true AS managed,profile->'duties' AS duties,profile->'external' AS external FROM galactique_principals WHERE active ORDER BY account LIMIT 500`,
        )
      : people
    return all
      .filter(
        (p) =>
          !isExternal(p) ||
          (mayWork(this.schema('case'), this.user) && p.external?.kind !== 'supplier') ||
          (mayWork(this.schema('quote'), this.user) && p.external?.purchasing),
      )
      .map(({ delegations: _d, approvals: _a, ...p }) => p)
  }
  paths() {
    return participantPaths(
      this.user,
      this.user.managed || this.user.duties || this.user.delegations
        ? Object.keys(publicFields)
        : this.schemas.map((s) => s.key),
    )
  }
  async delegate(key: string, person: string) {
    const service = serviceFor(key)
    check(
      service && canRepresent(this.user, person, service),
      'Delegation is not authorized for this person and service',
      403,
    )
    const target = await this.member(person)
    check(target && !isExternal(target), 'Recipient unavailable', 403)
  }
  async contribute(id: string) {
    if (this.user.managed)
      await this.q(
        'INSERT INTO galactique_authors(record,account) VALUES ($1,$2) ON CONFLICT DO NOTHING',
        [id, this.user.name],
      )
  }
  async independent(r: Item) {
    return (
      !this.user.managed ||
      (r.requester !== this.user.name &&
        r.openedBy !== this.user.name &&
        !(
          await this.q('SELECT 1 FROM galactique_authors WHERE record=$1 AND account=$2', [
            r.id,
            this.user.name,
          ])
        ).length)
    )
  }
  async load() {
    this.schemas = [...base]
    const config = await this.q<{ id: string; doc: any }>(
      "SELECT * FROM galactique_config WHERE id LIKE 'schema:%' OR id LIKE 'flow:%' OR (id LIKE 'auto:%' AND doc->'live'->>'active'='true') OR id=$1 ORDER BY id",
      ['prefs:' + this.user.name],
    )
    for (const { id, doc } of config) {
      if (id.startsWith('schema:')) this.schemas.push(doc)
      if (id.startsWith('flow:')) this.flows.push(doc)
      if (id.startsWith('auto:')) this.automations.push(doc.live)
      if (id === 'prefs:' + this.user.name) this.settings = doc
    }

    return this
  }

  // A transaction-local identity map. A second query may not replace an object
  // with unsaved edits (a rule can create work referring to its own parent).
  async collect(where: string, args: unknown[] = []) {
    const rows = await this.q<{ doc: Item }>('SELECT doc FROM galactique_records WHERE ' + where, args)
    const ids = new Set(this.items.map((r) => r.id))
    for (const row of rows)
      if (!ids.has(row.doc.id)) {
        this.originalOwners.set(row.doc.id, row.doc.owner)
        this.originalRequesters.set(row.doc.id, row.doc.requester)
        this.items.push(row.doc)
      }
  }
  async hydrate(ids: string[]) {
    const missing = [...new Set(ids.filter((id) => id && !this.items.some((r) => r.id === id)))]
    if (missing.length) await this.collect('id=ANY($1::text[])', [missing])
  }
  async require(id: string) {
    await this.hydrate([id])
    return this.get(id)
  }
  async context(s: Schema, r: Item) {
    await this.member(r.owner)
    await this.member(r.requester)
    await this.hydrate(edges(s, r).map((e) => e.target))
    const f = r.fields
    if (s.key === 'ci' && f['Serial number'])
      await this.collect("entity='ci' AND doc->'fields'->>'Serial number'=$1", [f['Serial number']])
    if (s.key === 'invoice' && f['Purchase order'])
      await this.collect(
        "entity='invoice' AND lifecycle='Paid' AND doc->'fields'->>'Purchase order'=$1",
        [f['Purchase order']],
      )
    if (['request', 'request_item', 'journey', 'work_order', 'project'].includes(r.table) && r.version)
      await this.collect('parent_id=$1', [r.id])
    if (
      f.Start &&
      f.End &&
      ['reservation', 'change', 'visit', 'rotation', 'work_order'].includes(s.key)
    ) {
      const constraint =
        s.key === 'reservation' ? 'Space' : s.key === 'change' ? 'Configuration item' : ''
      const key = constraint ? f[constraint] : r.owner
      if (key)
        await this.collect(
          "entity=$1 AND ended=0 AND doc->'fields'->>'Start'<$2 AND doc->'fields'->>'End'>$3 AND " +
            (constraint ? "doc->'fields'->>$5=$4" : 'assignee=$4'),
          [s.key, f.End, f.Start, key, ...(constraint ? [constraint] : [])],
        )
    }
  }
  schema(key: string) {
    const s = this.schemas.find((s) => s.key === key)
    check(s, 'Unknown record type', 404)
    return s
  }
  readable(r: Item) {
    const s = this.schema(r.table)
    if (mayWork(s, this.user)) return true
    return matchesPath(r, this.paths())
  }
  get(id: string) {
    const r = this.items.find((r) => r.id === id)
    check(r && this.readable(r), 'Record unavailable', 404)
    return r
  }
  admin() {
    check(this.user.role === 'admin', 'Administrator access required', 403)
  }
  async log(record: string, kind: string, text: string, internal = false, file?: string) {
    const event = { record, at: Date.now(), actor: this.user.name, kind, text, internal, file }
    await this.q('INSERT INTO galactique_events(record,doc) VALUES ($1,$2)', [record, json(event)])
  }
  async history(id: string) {
    const r = await this.require(id),
      staff = mayWork(this.schema(r.table), this.user)
    const events = (
      await this.q<{ id: number; doc: Entry }>(
        'SELECT id,doc FROM galactique_events WHERE record=$1 ORDER BY id DESC',
        [id],
      )
    )
      .map((e) => ({ ...e.doc, id: e.id }))
      .filter((e) => staff || !e.internal)
    const versions = staff
      ? (
          await this.q<{ doc: Item }>(
            'SELECT doc FROM galactique_versions WHERE record=$1 ORDER BY version DESC',
            [id],
          )
        ).map((e) => e.doc)
      : []
    return { events, versions }
  }
  async save(r: Item) {
    this.changed.add(r.id)
    if (
      [
        'manufacturing',
        'dispute',
        'exposure',
        'ot',
        'care',
        'dispute_appeal',
        'telecom',
        'retail',
      ].includes(r.table)
    ) {
      const s = this.schema(r.table),
        f = r.fields
      if (s.states.indexOf(r.state) > 0) {
        if (r.table === 'care' || r.table === 'retail')
          check(r.owner, 'Assign an eligible owner before starting this work.')
        const same = async (labels: string[], activeOnly = false) => {
          const matches = await this.q(
            "SELECT 1 FROM galactique_records WHERE id<>$1 AND entity=$2 AND lifecycle NOT IN ('Canceled','Rejected',$3) " +
              (activeOnly ? 'AND ended=0 ' : '') +
              'AND ' +
              labels
                .map(
                  (_, i) =>
                    "lower(trim(doc->'fields'->>$" +
                    (i * 2 + 4) +
                    '))=lower(trim($' +
                    (i * 2 + 5) +
                    '::text))',
                )
                .join(' AND ') +
              ' LIMIT 1',
            [r.id, r.table, s.states[0], ...labels.flatMap((k) => [k, f[k]])],
          )
          check(
            !matches.length,
            'This report already exists. Open the original record to continue.',
            409,
          )
        }
        if (r.table === 'manufacturing') await same(['Serial number', 'Component', 'Failure date'])
        if (r.table === 'dispute') await same(['Transaction reference', 'Account reference'])
        if (r.table === 'exposure' && !r.ended) await same(['Configuration item', 'Advisory'], true)
        if (r.table === 'dispute_appeal') {
          const parent = await this.require(f['Original dispute'])
          check(
            parent.state === 'Closed' && parent.approval === 'Approved' && !!parent.fields.Credit,
            'Link a completed, reviewed dispute.',
          )
          check(!r.parent || r.parent === parent.id, 'The appeal must match the linked dispute.')
          await same(['Original dispute'])
          check(
            +(f['Additional credit'] || 0) + Number(parent.fields.Credit) <= +parent.fields.Amount,
            'Credit exceeds the disputed balance.',
          )
        }
        if (
          r.table === 'telecom' &&
          ['Activate', 'Closed'].includes(r.state) &&
          f.Interruption === 'Restored'
        ) {
          const outage = await this.require(f.Outage)
          check(
            ['Restored', 'Closed'].includes(outage.state),
            'Confirm restoration of the linked outage first.',
          )
        }
        if (!r.ended && (r.table === 'care' || r.table === 'ot')) {
          const care = r.table === 'care'
          const [site, unit, start, end] = care
            ? ['Facility', 'Room', 'Scheduled start', 'Scheduled end']
            : ['Plant', 'Production line', 'Window', 'Window end']
          const conflict = await this.q(
            "SELECT 1 FROM galactique_records WHERE id<>$1 AND entity=$2 AND ended=0 AND lifecycle<>$3 AND ( (lower(trim(doc->'fields'->>$4))=lower(trim($5::text)) AND lower(trim(doc->'fields'->>$6))=lower(trim($7::text))) OR ($8::text<>'' AND doc->'fields'->>'Asset'=$8)) AND doc->'fields'->>$9<$10 AND doc->'fields'->>$11>$12 LIMIT 1",
            [
              r.id,
              r.table,
              s.states[0],
              site,
              f[site],
              unit,
              f[unit],
              f.Asset || '',
              start,
              f[end],
              end,
              f[start],
            ],
          )
          check(
            !conflict.length,
            care
              ? 'Room already scheduled for service.'
              : 'Maintenance window overlaps another reservation.',
            409,
          )
        }
      }
    }
    // PostgreSQL serializable transactions retry competing reservations.
    if (r.table === 'product_offer' && ['Review', 'Active'].includes(r.state)) {
      const conflict = await this.q(
        "SELECT 1 FROM galactique_records WHERE entity='product_offer' AND lifecycle IN ('Review','Active') AND id<>$1 AND lower(trim(doc->'fields'->>'SKU'))=lower(trim($2)) LIMIT 1",
        [r.id, r.fields.SKU],
      )
      check(!conflict.length, 'SKU already active or in review', 409)
    }
    if (r.table === 'rack' && ['Installed', 'Planned'].includes(r.state)) {
      const f = r.fields
      const occupied = await this.q<{ fields: Item['fields'] }>(
        "SELECT doc->'fields' AS fields FROM galactique_records WHERE entity='rack' AND id<>$1 AND lifecycle IN ('Installed','Planned') AND (doc->'fields'->>'Configuration item'=$2 OR (lower(trim(doc->'fields'->>'Site'))=lower(trim($3)) AND lower(trim(doc->'fields'->>'Rack'))=lower(trim($4))))",
        [r.id, f['Configuration item'], f.Site, f.Rack],
      )
      for (const { fields: b } of occupied) {
        check(f['Configuration item'] !== b['Configuration item'], 'Device already allocated', 409)
        check(+f['Rack units'] === +b['Rack units'], 'Use the same rack capacity', 409)
        check(
          +f['First unit'] >= +b['First unit'] + +b.Height ||
            +b['First unit'] >= +f['First unit'] + +f.Height,
          'Rack positions overlap',
          409,
        )
      }
    }
    r.updated = Date.now()
    r.version++
    const updated =
      r.version === 1
        ? await this.q(
            'INSERT INTO galactique_records(id,doc) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id',
            [r.id, json(r)],
          )
        : await this.q('UPDATE galactique_records SET doc=$2 WHERE id=$1 AND version=$3 RETURNING id', [
            r.id,
            json(r),
            r.version - 1,
          ])
    check(updated.length === 1, 'Record changed. Refresh before saving.', 409)
    if (r.version > 1) await this.q('DELETE FROM galactique_edges WHERE source=$1', [r.id])
    await indexLinks(this.q, edges(this.schema(r.table), r))
    await this.q(
      `WITH event AS (
      INSERT INTO galactique_stream(record,revision,topic,at_ms) VALUES ($1,$2,$3,$4) RETURNING seq
    ) INSERT INTO galactique_deliveries(feed,seq) SELECT f.name,event.seq FROM galactique_feeds f CROSS JOIN event
    WHERE $5=ANY(f.models)`,
      [r.id, r.version, r.table + (r.version === 1 ? '.created' : '.changed'), r.updated, r.table],
    )
    await this.q('INSERT INTO galactique_versions VALUES ($1,$2,$3)', [r.id, r.version, json(r)])
  }
  async set(key: string, obj: unknown) {
    await this.q(
      'INSERT INTO galactique_config VALUES ($1,$2) ON CONFLICT(id) DO UPDATE SET doc=EXCLUDED.doc',
      [key, json(obj)],
    )
    return obj
  }
  async preferences(data: unknown) {
    return this.set('prefs:' + this.user.name, prefs.parse(data))
  }
  async configure(data: unknown) {
    this.admin()
    const spec = config.parse(data)
    const existing = this.schemas.find((s) => s.key === spec.key)
    check(!['constructor', 'prototype', '__proto__'].includes(spec.key), 'Reserved table key')
    check(!existing || existing.custom, 'That model key is already in use')
    check(
      !this.schemas.some((s) => s.prefix === spec.prefix && s.key !== spec.key),
      'Number prefix is in use',
    )
    check(!existing || existing.prefix === spec.prefix, 'Cannot change the number prefix')
    check(groups.includes(spec.group), 'Unknown team')
    check(
      new Set(spec.states).size === spec.states.length &&
        !spec.states.slice(0, -1).some((s) => closedStates.includes(s)),
      'Use unique steps and reserve closing states for the end',
    )
    check(
      !spec.gate || spec.states.slice(0, -1).includes(spec.gate),
      'Approval step must precede completion',
    )
    check(
      new Set(spec.fields.map((f) => f.label)).size === spec.fields.length,
      'Field names must be unique',
    )
    for (const f of spec.fields) {
      check(!['constructor', '__proto__', 'prototype'].includes(f.label), 'Reserved field name')
      if (f.type === 'select') check(f.options?.length, 'Provide choices')
      if (f.type === 'reference') this.schema(f.ref || '')
    }
    const bound =
      existing &&
      (
        await this.q(`SELECT 1 FROM galactique_packages WHERE doc->'steps' @> $1::jsonb LIMIT 1`, [
          json([{ model: spec.key }]),
        ])
      ).length
    if (bound)
      check(
        !spec.fields.some((f) => f.required),
        'Published playbooks require automatic creation without required fields',
      )
    if (
      existing &&
      (bound ||
        (await this.q('SELECT 1 FROM galactique_records WHERE entity=$1 LIMIT 1', [spec.key])).length)
    ) {
      check(
        spec.fields.every(
          (f) => !f.required || existing.fields.some((old) => old.label === f.label && old.required),
        ),
        'Backfill required fields before changing existing models',
      )
      check(
        json(existing.states) === json(spec.states) && existing.gate === spec.gate,
        'Existing records require the original lifecycle',
      )
      check(
        existing.fields.every((f) =>
          spec.fields.some(
            (n) =>
              n.label === f.label &&
              n.type === f.type &&
              n.ref === f.ref &&
              f.options?.every((v) => n.options?.includes(v)) !== false,
          ),
        ),
        'Keep existing fields, types and options',
      )
    }
    const s: Schema = { ...spec, kind: 'task', area: 'Custom apps', links: ['task'], custom: true }
    await this.log('', 'Studio', 'Saved model ' + s.label, true)
    return this.set('schema:' + spec.key, s)
  }
  async install(input: unknown) {
    this.admin()
    const pack = z
      .object({ tables: z.array(config).max(100), flows: z.array(rule).max(250) })
      .parse(input)
    check(pack.tables.length || pack.flows.length, 'The package is empty')
    check(new Set(pack.tables.map((t) => t.key)).size === pack.tables.length, 'Duplicate table keys')
    check(
      pack.tables.every((t) => !this.schemas.some((s) => s.key === t.key)),
      'An application key already exists. Import into a fresh workspace.',
    )
    const pending = pack.tables.slice()
    while (pending.length) {
      const i = pending.findIndex((t) =>
        t.fields.every((f) => !f.ref || this.schemas.some((s) => s.key === f.ref)),
      )
      check(i !== -1, 'Missing or circular table references')
      const [spec] = pending.splice(i, 1)
      const schema = await this.configure(spec)
      this.schemas.push(schema as Schema)
    }
    for (const f of pack.flows) {
      const existing = this.flows.find((x) => x.id === f.id)
      if (existing) {
        const same = json(rule.parse(existing)) === json(f)
        check(same, 'Flow ID conflict • ' + existing.name)
        continue
      }
      await this.flow({ ...f, id: undefined })
    }
    await this.log('', 'Studio', 'Imported configuration package', true)
    return { count: pack.tables.length + pack.flows.length }
  }
  async flow(data: unknown) {
    this.admin()
    const f = rule.parse(data),
      s = this.schema(f.table)
    check(!f.id || this.flows.some((v) => v.id === f.id), 'Unknown flow')
    check(
      !this.flows.some((existing) => existing.name === f.name && existing.id !== f.id),
      'Flow name already in use',
    )
    check(
      ['', 'group', 'owner', 'priority', 'state', ...s.fields.map((v) => v.label)].includes(f.condition),
      'Unknown condition',
    )
    for (const a of f.actions) {
      if (a.kind === 'decide') {
        check(
          ['priority', 'group', 'state', 'owner', ...s.fields.map((f) => f.label)].includes(a.value),
          'Unknown decision input',
        )
        check(
          a.rows?.length && a.rows.every((row) => groups.includes(row.group)),
          'Provide decision rows with valid teams',
        )
        check(
          new Set(a.rows.map((row) => row.equals)).size === a.rows.length,
          'Decision inputs must be unique',
        )
      }
      if (a.kind === 'assign') {
        await this.member(a.value)
        check(
          this.members.some((p) => p.name === a.value && mayWork(s, p)),
          'Unknown assignee',
        )
      }
      if (a.kind === 'route') check(groups.includes(a.value), 'Unknown team')
      if (a.kind === 'priority') check(/^[1-4]$/.test(a.value), 'Unknown priority')
      if (a.kind === 'create') {
        const target = this.schema(a.value)
        check(
          !s.private || (target.private && s.group === target.group),
          'Restricted records must stay within their team',
        )
        check(
          target.kind === 'task' &&
            !target.fields.some((x) => x.required) &&
            !['request', 'request_item'].includes(a.value),
          'Choose a task with no required inputs',
        )
      }
    }
    const id = f.id || crypto.randomUUID()
    await this.log('', 'Studio', 'Saved flow ' + f.name, true)
    return this.set('flow:' + id, { ...f, id })
  }
  validate(s: Schema, r: Item, preserved = new Set<string>()) {
    check(groups.includes(r.group), 'Unknown team')
    const incomplete = guideBlocker(s.key, r.state, r.fields)
    check(!incomplete, incomplete)
    check(
      !r.owner ||
        (!this.user.managed && this.originalOwners.get(r.id) === r.owner) ||
        this.members.some((p) => p.name === r.owner && assignable(s, p)),
      'Select an eligible assignee',
    )
    check(
      this.originalRequesters.get(r.id) === r.requester ||
        this.members.some((p) => p.name === r.requester),
      'Unknown requester',
    )
    for (const key in r.fields)
      check(
        s.fields.some((f) => f.label === key),
        'Unknown field ' + key,
      )
    for (const f of s.fields) {
      const v = r.fields[f.label]
      check(!f.required || v, 'Required field • ' + f.label)
      if (!v) continue
      if (f.options) check(f.options.includes(v), 'Invalid choice for ' + f.label)
      if (f.ref && !preserved.has(v))
        check(this.get(v).table === f.ref, 'Invalid reference for ' + f.label)
      if (['money', 'number'].includes(f.type))
        check(
          Number.isFinite(+v) && +v >= 0 && (!f.label.includes('%') || +v <= 100),
          'Invalid number for ' + f.label,
        )
      if (f.type === 'date' || f.type === 'datetime-local')
        check(Number.isFinite(Date.parse(v)), 'Invalid date')
      if (f.type === 'email') check(z.email().safeParse(v).success, 'Invalid email')
      if (f.type === 'url') check(/^https?:\/\//.test(v), 'Invalid URL')
    }
    for (const id of r.related) {
      check(id !== r.id, 'A record cannot reference itself')
      if (!preserved.has(id)) this.get(id)
    }
    const f = r.fields
    if (f.Start && f.End) {
      check(
        s.key === 'outage' || s.key === 'rotation' ? utc(f.End) > utc(f.Start) : f.End > f.Start,
        'End must follow start',
      )
      if (['reservation', 'change', 'visit', 'rotation', 'work_order'].includes(s.key)) {
        const resource =
          s.key === 'reservation' ? f.Space : s.key === 'change' ? f['Configuration item'] : r.owner
        if (resource && !r.ended)
          check(
            !this.items.some(
              (a) =>
                a.id !== r.id &&
                a.table === r.table &&
                !a.ended &&
                resource ===
                  (s.key === 'reservation'
                    ? a.fields.Space
                    : s.key === 'change'
                      ? a.fields['Configuration item']
                      : a.owner) &&
                a.fields.Start < f.End &&
                a.fields.End > f.Start,
            ),
            'This time slot is already booked',
          )
      }
    }
    if (s.key === 'stock')
      for (const key of ['On hand', 'Reorder point']) {
        if (f[key])
          check(
            Number.isSafeInteger(Number(f[key])) && Number(f[key]) <= 2147483647,
            'Invalid stock quantity',
          )
      }
    if (s.key === 'event' && f.Occurrences)
      check(Number.isInteger(+f.Occurrences) && +f.Occurrences >= 1, 'Invalid occurrences')
    if (s.key === 'risk')
      for (const k of ['Likelihood', 'Impact'])
        if (f[k]) check(+f[k] >= 1 && +f[k] <= 5, 'Risk scale is 1 to 5')
    if (s.key === 'ci' && f['Serial number'])
      check(
        !this.items.some(
          (a) => a.id !== r.id && a.table === 'ci' && a.fields['Serial number'] === f['Serial number'],
        ),
        'Serial number already exists',
      )
  }
  async automate(r: Item, when: Flow['when']) {
    for (const flow of this.flows.filter(
      (f) => f.active && f.table === r.table && f.when === when && matchFlow(r, f.condition, f.equals),
    )) {
      for (const a of flow.actions) {
        if (a.kind === 'decide') {
          const row = a.rows?.find((test) => matchFlow(r, a.value, test.equals))
          if (row) {
            r.group = row.group
            if (row.priority) r.priority = Number(row.priority)
            await this.log(
              r.id,
              'Decision',
              a.value + ' matched ' + row.equals + ' → ' + row.group,
              true,
            )
          }
        }
        if (a.kind === 'route') r.group = a.value
        if (a.kind === 'assign') r.owner = a.value
        if (a.kind === 'priority') r.priority = Number(a.value)
        if (a.kind === 'note' || a.kind === 'notify')
          await this.log(r.id, a.kind === 'note' ? 'Work note' : 'Notification', a.value, true)
        if (a.kind === 'create')
          await this.create(
            a.value,
            {
              title: a.title?.replaceAll('{id}', r.id).slice(0, 180) || r.title,
              parent: r.id,
              priority: r.priority,
              requester: r.requester,
            },
            true,
          )
      }
      await this.log(r.id, 'Flow', flow.name, true)
    }
    if (this.automations.length) await runRules(this, r, when)
  }
  async create(key: string, input: unknown, system = false): Promise<Item> {
    const s = this.schema(key),
      d = draft.required({ title: true }).parse(input)
    const portal = !mayWork(s, this.user)
    const outside = isExternal(this.user)
    let buyer: string | undefined
    let delegatedBy: string | undefined
    const preserved = new Set<string>()
    const profileIntake = outside && this.user.external?.kind === 'supplier' && key === 'supplier_update'
    if (!system && outside)
      check(
        profileIntake ||
          (key === 'case' && this.user.external && this.user.external.kind !== 'supplier'),
        'Invalid portal request',
        403,
      )
    if (
      !system &&
      key === 'visit' &&
      hasDuty(this.user, 'technician') &&
      !hasDuty(this.user, 'dispatcher')
    )
      check(false, 'Dispatchers schedule visits', 403)
    if (!system && portal) {
      check(profileIntake || intake.includes(key), 'Cannot create this type', 403)
      if (this.user.managed || outside || this.user.duties || this.user.delegations)
        check(
          Object.keys(d.fields || {}).every((k) =>
            outside
              ? profileIntake
                ? ['Contact', 'Email', 'Country'].includes(k)
                : k === 'Product'
              : publicFields[key].includes(k) || (key === 'hr_case' && k === 'Employee'),
          ),
          'Staff-only field',
          403,
        )
      if (outside) {
        check(!d.requester || d.requester === this.user.name, 'Use your own contact', 403)
        d.requester = this.user.name
        if (profileIntake) d.fields = { ...d.fields, Supplier: this.user.external!.organization! }
      } else if (key === 'hr_case') {
        const subject = d.fields?.Employee || this.user.name
        await this.delegate('hr_case', subject)
        d.fields = { ...d.fields, Employee: subject }
        d.requester = this.user.name
      } else if (d.requester && d.requester !== this.user.name) {
        await this.delegate(key, d.requester)
        delegatedBy = this.user.name
      } else d.requester = this.user.name
      d.owner = ''
      d.group = s.group
      d.priority = 3
      d.parent = ''
      d.related = []
    }
    if (
      system &&
      ['request', 'request_item'].includes(key) &&
      d.requester &&
      d.requester !== this.user.name &&
      canRepresent(this.user, d.requester, 'catalog')
    )
      delegatedBy = this.user.name
    if (key === 'quote') {
      const recipient = await this.member(d.requester || this.user.name)
      if (recipient?.external) {
        const { organization, purchasing } = recipient.external
        check(purchasing && organization, 'An authorized buyer is required', 403)
        check(
          !d.fields?.Account || d.fields.Account === organization,
          'Buyer is outside this account',
          403,
        )
        const account = await this.require(organization)
        check(account.table === 'account' && account.state === 'Active', 'Account unavailable', 403)
        d.fields = { ...d.fields, Account: organization }
        buyer = recipient.name
      }
    }
    if (key === 'case') {
      const contact = await this.member(d.requester || this.user.name)
      if (contact?.external) {
        const { kind, organization } = contact.external
        check(kind !== 'supplier', 'Use a customer contact', 403)
        check(
          !d.fields?.Account || d.fields.Account === organization,
          'Contact is outside this account',
          403,
        )
        d.fields = {
          ...d.fields,
          Account: organization || '',
          Contact: contact.name,
          ...(outside ? { Channel: 'Portal' } : {}),
        }
        if (organization) {
          await this.hydrate([organization])
          check(
            this.items.some(
              (r) => r.id === organization && r.table === 'account' && r.state === 'Active',
            ),
            'Account unavailable',
            403,
          )
          preserved.add(organization)
        }
      }
    }
    if (
      system &&
      key === 'invoice' &&
      this.user.external?.kind === 'supplier' &&
      this.user.external.organization === d.fields?.Supplier
    )
      preserved.add(d.fields!.Supplier)
    if (d.parent) {
      const parent = await this.require(d.parent)
      if (key === 'order') await this.collect("entity='order' AND parent_id=$1", [parent.id])
      const reason = childBlocker(parent, key, this.items)
      check(!reason, reason)
      if (buyer && parent.table === 'opportunity')
        check(
          parent.fields.Account === d.fields?.Account,
          'Opportunity must belong to the buyer account',
        )
      if (key === 'order' && parent.table === 'quote') {
        if (parent.buyer) {
          buyer = parent.buyer
          d.requester = buyer
        }
        d.fields = {
          ...d.fields,
          Product: parent.fields.Product,
          Quantity: parent.fields.Quantity,
          Account: parent.fields.Account || '',
          Amount: String(amount(parent)),
        }
      }
    }
    if (key === 'order' && !buyer && d.requester)
      check(!(await this.member(d.requester))?.external, 'An accepted customer quote is required', 403)
    if (key === 'request_item' || key === 'catalog_task')
      check(
        d.parent && this.get(d.parent).table === (key === 'request_item' ? 'request' : 'request_item'),
        'Select a valid parent request',
      )
    if (d.parent && ['request_item', 'catalog_task', 'hr_task'].includes(key))
      check(!this.get(d.parent).ended, 'Parent already closed')
    if (key === 'event' && d.fields?.['Message key']) {
      await this.collect("entity='event' AND ended=0 AND doc->'fields'->>'Message key'=$1", [
        d.fields['Message key'],
      ])
      const existing = this.items.find(
        (a) =>
          a.table === 'event' &&
          !a.ended &&
          a.state !== 'Cleared' &&
          a.fields.Source === d.fields?.Source &&
          a.fields['Message key'] === d.fields?.['Message key'],
      )
      if (existing) {
        const before = existing.priority
        const fields = { ...d.fields, Occurrences: String(Number(existing.fields.Occurrences || 1) + 1) }
        const updated = await this.mutate(existing.id, {
          version: existing.version,
          patch: { fields, priority: Math.min(existing.priority, d.priority || 3) },
        })
        await this.log(existing.id, 'Correlation', 'Grouped event ' + fields.Occurrences, true)
        if (before !== 1 && updated.priority === 1)
          await this.create(
            'incident',
            {
              title: updated.title,
              priority: 1,
              parent: updated.id,
              fields: { 'Configuration item': updated.fields['Configuration item'] || '' },
            },
            true,
          )
        return updated
      }
      d.fields.Occurrences = '1'
    }
    const id = s.prefix + (await this.q<{ n: string }>("SELECT nextval('galactique_counter') AS n"))[0].n
    const now = Date.now()
    const r: Item = {
      title: d.title,
      description: d.description || '',
      priority: d.priority || 3,
      group: d.group || s.group,
      owner: d.owner || '',
      requester: d.requester || this.user.name,
      openedBy: this.user.name,
      ...(buyer ? { buyer } : {}),
      ...(delegatedBy ? { delegatedBy } : {}),
      parent: d.parent || '',
      related: d.related || [],
      fields: d.fields || {},
      id,
      table: key,
      state: s.states[0],
      created: now,
      updated: now,
      due: 0,
      paused: 0,
      ended: 0,
      version: 0,
      resolution: '',
      approval: s.gate === s.states[0] ? 'Pending' : '',
    }
    if (key === 'supplier_update') {
      const company = await this.require(r.fields.Supplier || '')
      check(company.table === 'supplier' && company.state === 'Active', 'Choose an active supplier')
      check(
        ['Contact', 'Email', 'Country'].some((k) => r.fields[k] && company.fields[k] !== r.fields[k]),
        'Enter a changed contact, email or country',
      )
      r.supplierVersion = company.version
    }
    if (key === 'incident') r.priority = derivePriority(r.fields) || r.priority
    await this.context(s, r)
    this.validate(s, r, preserved)
    this.items.push(r)
    if (!system || key === 'request' || key === 'request_item') await this.automate(r, 'created')
    else if (this.automations.length) await runRules(this, r, 'created')
    await this.context(s, r)
    this.validate(s, r, preserved)
    if (s.kind === 'task') r.due = now + (s.sla || [0, 4, 24, 72, 168][r.priority]) * hour
    if (key === 'incident') {
      const { version, calendar } = await servicePolicy(this.q)
      if (calendar) {
        r.timer = { version, calendar, holds: [] }
        r.due = deadline(r.timer, now, r.priority)
      }
    }
    await this.save(r)
    await this.contribute(id)
    await this.log(id, 'Created', 'Created ' + id)
    if (r.parent)
      await this.log(
        r.parent,
        'Related',
        s.private ? 'Restricted follow-up created' : 'Linked ' + id,
        true,
      )
    if (r.approval) await this.log(id, 'Approval', 'Approval requested')
    if (key === 'journey') {
      const labels =
        r.fields.Event === 'Offboarding'
          ? ['Collect equipment', 'Revoke access', 'Exit documents']
          : ['Prepare equipment', 'Arrange access', 'Schedule orientation']
      for (const step of labels)
        await this.create(
          'hr_task',
          {
            title: step + ' • ' + r.fields.Employee,
            parent: id,
            fields: { 'Due date': r.fields.Start || '' },
            requester: r.requester,
          },
          true,
        )
    }
    if (key === 'event' && r.priority === 1)
      await this.create(
        'incident',
        {
          title: r.title,
          priority: 1,
          parent: r.id,
          fields: { 'Configuration item': r.fields['Configuration item'] || '' },
        },
        true,
      )
    return r
  }
  async order(input: unknown) {
    const d = z
      .object({
        name,
        requestedFor: name.optional(),
        quantity: z.number().int().min(1).max(20),
        option: name,
        details: long,
      })
      .parse(input)
    const recipient = d.requestedFor || this.user.name
    await this.delegate('request', recipient)
    const c = catalog.find((x) => x.name === d.name)
    check(c && (c.options.length === 1 || c.options.slice(1).includes(d.option)), 'Invalid order')
    const fields = { Cost: String(c.cost * d.quantity) }
    const parent = await this.create(
      'request',
      {
        title: c.name,
        description: d.details,
        requester: recipient,
        fields: { ...fields, 'Requested for': recipient },
        group: c.group,
      },
      true,
    )
    await this.create(
      'request_item',
      {
        title: c.name + ' • ' + d.option,
        requester: recipient,
        parent: parent.id,
        description: d.details,
        fields: { ...fields, 'Catalog item': c.name, Quantity: String(d.quantity), Details: d.option },
        group: c.group,
      },
      true,
    )
    return parent
  }
  async mutate(id: string, body: unknown) {
    const { version, patch, to, note, internal, decision, cancel } = z
      .object({
        version: z.number().int(),
        patch: draft.optional(),
        to: name.optional(),
        note: long.optional(),
        internal: z.boolean().optional(),
        decision: z.enum(['Approved', 'Rejected']).optional(),
        cancel: z.boolean().optional(),
      })
      .strict()
      .parse(body)
    const r = await this.require(id),
      s = this.schema(r.table)
    check(r.version === version, 'Record changed. Refresh before saving.', 409)
    const staff = mayWork(s, this.user)
    check(!isExternal(this.user) || s.key === 'case', 'Use a dedicated portal action', 403)
    if (
      s.key === 'order' &&
      (cancel ||
        ['Account', 'Product', 'Quantity', 'Amount'].some(
          (k) => patch?.fields?.[k] !== undefined && patch.fields[k] !== r.fields[k],
        ))
    ) {
      const linked = await this.q(
        "SELECT 1 FROM galactique_company_links WHERE scope='subscription order' AND source=$1",
        [r.id],
      )
      check(!linked.length, 'Order terms are linked to subscription billing', 409)
    }
    if (patch && ['quote', 'order'].includes(s.key)) {
      if (patch.requester !== undefined && patch.requester !== r.requester)
        check(
          !r.buyer && !(await this.member(patch.requester))?.external,
          'Customer identity is fixed',
          403,
        )
      if (r.buyer)
        for (const k of s.key === 'quote' ? ['Account'] : ['Account', 'Product', 'Quantity', 'Amount'])
          check(
            patch.fields?.[k] === undefined || patch.fields[k] === r.fields[k],
            'Customer order terms are fixed',
            403,
          )
    }
    if (hasDuty(this.user, 'payables') && !staff && ['supplier', 'purchase'].includes(s.key))
      check(false, 'Reference only', 403)
    if (staff && s.key === 'visit' && hasDuty(this.user, 'dispatcher') && this.user.role !== 'admin') {
      if (to) check(to === 'Assigned', 'Assigned technicians progress visits', 403)
      if (patch) check(['Pending', 'Assigned'].includes(r.state), 'Visit is already in progress')
    }
    if (r.chat && patch?.requester !== undefined)
      check(
        patch.requester === r.requester,
        'Support conversations stay with the original requester',
        403,
      )
    if (patch?.requester && r.delegatedBy)
      check(patch.requester === r.requester, 'Delegated recipient cannot change')
    if (s.key === 'case' && patch) {
      const contact = await this.member(patch.requester || r.requester)
      const old = await this.member(r.requester)
      if (contact?.external || old?.external) {
        check(!patch.requester || r.requester === patch.requester, 'The customer identity is fixed', 403)
        for (const k of ['Contact', 'Account'])
          check(
            patch.fields?.[k] === undefined || patch.fields[k] === r.fields[k],
            'The customer relationship is fixed',
            403,
          )
      }
    }
    check(
      staff || (!patch && !internal && !decision && !to && !cancel && note),
      'You can only add public comments',
      403,
    )
    check([patch, to, decision, cancel].filter(Boolean).length <= 1, 'Use a single operation')
    await this.context(s, r)
    // Edits to a visible record cannot remove or reveal links to restricted work.
    const hidden = new Set(
      edges(s, r)
        .map((e) => e.target)
        .filter((id) => {
          const linked = this.items.find((x) => x.id === id)
          return linked && !this.readable(linked)
        }),
    )
    if (patch) {
      for (const f of s.fields)
        if (f.ref && hidden.has(r.fields[f.label]))
          check(patch.fields?.[f.label] === undefined, 'Restricted reference', 403)
      if (patch.related) {
        check(!patch.related.some((id) => hidden.has(id)), 'Restricted reference', 403)
        patch.related.push(...r.related.filter((id) => hidden.has(id)))
      }
      for (const f of s.fields)
        if (f.ref) check(!hidden.has(patch.fields?.[f.label] || ''), 'Restricted reference', 403)
    }
    const oldState = r.state,
      oldPriority = r.priority
    const originalFields = r.fields
    const now = Date.now()
    if (patch) {
      if ((this.user.managed || s.key === 'supplier_update') && s.gate && r.approval === 'Pending')
        check(
          !patch.fields && !patch.title && patch.description === undefined && !patch.requester,
          'Approval details are frozen during review',
        )
      check(!r.ended, 'Closed records are read-only')
      check(patch.parent === undefined, 'Parent cannot change')
      if (r.approval === 'Approved' && s.gate)
        check(
          patch.title === undefined &&
            patch.description === undefined &&
            !patch.fields &&
            !patch.requester,
          'Approved details are locked',
        )
      if (s.key === 'change' && r.state !== 'New' && patch.fields?.Type !== undefined)
        check(patch.fields.Type === r.fields.Type, 'Change type is locked after submission')
      if (s.key === 'stock' && patch.fields?.['On hand'] !== undefined)
        check(
          patch.fields['On hand'] === r.fields['On hand'],
          'Use a stock movement to update inventory',
        )
      const fields = { ...r.fields, ...patch.fields }
      const changed = Object.keys(patch).filter((k) => json((r as any)[k]) !== json((patch as any)[k]))
      Object.assign(r, patch, { fields })
      if (s.key === 'incident') r.priority = derivePriority(fields) || r.priority
      if (changed.length) await this.log(id, 'Updated', 'Changed ' + changed.join(', '), true)
    }
    if (cancel) {
      check(!r.ended && note, 'Cancellation reason required')
      r.state = 'Canceled'
      r.approval = ''
    }
    if (decision) {
      check(canApprove(s, this.user), 'Approval role required', 403)
      check(r.approval === 'Pending', 'No pending approval')
      check(await this.independent(r), 'A different reviewer is required', 403)
      if (decision === 'Rejected') check(note, 'Add a rejection reason')
      else {
        const problem = blocker(r, s.states[s.states.indexOf(r.state) + 1], this.items)
        check(!problem, problem)
      }
      r.approval = decision
      r.state = decision === 'Approved' ? s.states[s.states.indexOf(r.state) + 1] : 'Rejected'
      await this.log(id, 'Approval', decision)
      if (r.table === 'supplier_update' && decision === 'Approved') {
        const supplier = await this.require(r.fields.Supplier)
        check(
          supplier.table === 'supplier' &&
            supplier.state === 'Active' &&
            supplier.version === r.supplierVersion,
          'Supplier changed during review. Reject this request and ask for a new one.',
          409,
        )
        check(mayWork(this.schema('supplier'), this.user), 'Supplier management required', 403)
        for (const key of ['Contact', 'Email', 'Country'])
          if (r.fields[key]) supplier.fields[key] = r.fields[key]
        await this.log(supplier.id, 'Updated', 'Profile change approved via ' + id, true)
        await this.automate(supplier, 'updated')
        await this.context(this.schema('supplier'), supplier)
        this.validate(this.schema('supplier'), supplier)
        await this.save(supplier)
      }
      if (r.table === 'request_item' && decision === 'Approved') {
        await this.create(
          'catalog_task',
          {
            title: 'Fulfill ' + r.title,
            description: r.description,
            parent: id,
            requester: r.requester,
            group: r.group,
            fields: { Instructions: r.fields.Details || '' },
          },
          true,
        )
        if (r.parent) await this.moveParent(r, 'In fulfillment')
      }
    }
    if (to) {
      check(next(s, r).includes(to), 'Invalid transition')
      const problem = blocker(r, to, this.items)
      check(!problem, problem)
      if (s.key === 'outage' && to === 'Restored') {
        check(utc(r.fields.Start) < now, 'Enter the UTC outage start before restoring service')
        if (!r.fields.End) r.fields.End = new Date(now).toISOString().slice(0, -1)
        check(utc(r.fields.End) <= now, 'Restoration time cannot be in the future')
      }
      if (s.key === 'incident' && to === 'On hold')
        check(note || r.fields['Hold reason'], 'Add a hold reason')
      if (
        to === 'Resolved' ||
        (to === 'Closed' && !r.resolution && ['case', 'change', 'security'].includes(r.table))
      ) {
        check(note, 'Add resolution notes')
        r.resolution = note
      }

      if (s.key === 'case' && to === 'Solution proposed' && (await this.member(r.requester))?.external) {
        check((note && !internal) || r.fields.Resolution, 'Provide a public resolution for the customer')
        r.resolution = r.fields.Resolution || note!
      }
      if (to === 'In progress' && r.state === 'Resolved') r.resolution = ''
      if (to === s.gate) r.approval = 'Pending'
      if (to === s.states[0]) r.approval = ''
      r.state = to
    }
    if (r.state !== oldState) {
      if (r.table === 'purchase') {
        const [partial] = await this.q<{ done: boolean }>(
          "SELECT EXISTS(SELECT 1 FROM galactique_company_links WHERE scope='partial receipt complete' AND source=$1) AS done FROM galactique_company_links WHERE scope='partial receiving' AND source=$1",
          [id],
        )
        if (partial)
          check(
            partial.done && ['Received', 'Closed'].includes(r.state),
            'Finish this purchase in Partial receiving',
            409,
          )
        else if (r.state === 'Received') await this.receiveStock(r)
      }
      if (r.table === 'invoice' && ['Review', 'Paid'].includes(r.state)) {
        const match = await this.q(
          "SELECT 1 FROM galactique_company_links WHERE scope='partial receiving' AND source=$1",
          [r.fields['Purchase order']],
        )
        check(!match.length, 'Match supplier invoices in Partial receiving', 409)
      }
      if (r.table === 'control' && r.state === 'Monitor' && r.fields['Test result'] === 'Fail') {
        await this.create(
          'issue',
          {
            title: 'Remediate ' + r.id,
            parent: id,
            fields: { Control: id },
            group: r.group,
            priority: r.priority,
          },
          true,
        )
      }
      if (r.table === 'quote' && r.state === 'Accepted') await this.winOpportunity(r, now)

      if (r.timer) {
        const last = r.timer.holds.at(-1)
        if (last && !last.end && !(oldState === 'Resolved' && r.state === 'Closed')) last.end = now
        if (r.state === 'On hold' || r.state === 'Resolved')
          r.timer.holds.push({ start: now, reason: r.state })
        const latest = r.timer.holds.at(-1)
        r.paused = latest && !latest.end ? latest.start : 0
      } else if (r.paused) {
        r.due += now - r.paused
        r.paused = 0
      }
      if (['On hold', 'Awaiting customer', 'Awaiting information'].includes(r.state)) r.paused = now
      r.ended = closedStates.includes(r.state) || r.state === s.states.at(-1) ? now : 0
      if (r.ended && ['request', 'request_item', 'journey', 'work_order', 'project'].includes(r.table)) {
        const children = this.items.filter((child) => child.parent === id)
        check(!children.some((child) => !child.ended), 'Complete all child records first')
        if (r.state === 'Fulfilled')
          check(
            children.length && children.every((c) => !['Rejected', 'Canceled'].includes(c.state)),
            'Fulfillment requires completed items',
          )
      }
      await this.log(id, 'State', oldState + ' → ' + r.state)
    }
    if (note) await this.log(id, internal ? 'Work note' : 'Comment', note, internal)
    if (
      r.confirmation &&
      (r.state !== 'In use' ||
        ['Assigned to', 'Serial number', 'Model'].some((key) => originalFields[key] !== r.fields[key]))
    ) {
      delete r.confirmation
      await this.log(id, 'Equipment', 'Confirmation cleared after a device or assignment change', true)
    }
    if (s.gate && (patch || to)) await this.contribute(id)
    if (patch || to || decision) await this.automate(r, patch ? 'updated' : 'transition')
    if (r.timer && (oldPriority !== r.priority || oldState !== r.state))
      r.due = deadline(r.timer, r.created, r.priority)
    else if (oldPriority !== r.priority && r.due && !s.sla)
      r.due += ([0, 4, 24, 72, 168][r.priority] - [0, 4, 24, 72, 168][oldPriority]) * hour
    if (staff) {
      await this.context(s, r)
      this.validate(s, r, hidden)
    }
    await this.save(r)
    if (r.ended && r.parent && ['catalog_task', 'request_item'].includes(r.table))
      await this.moveParent(r)
    return r
  }
  async movements(id: string) {
    const stock = await this.require(id)
    check(stock.table === 'stock' && mayWork(this.schema('stock'), this.user), 'Stock unavailable', 404)
    return this.q(
      'SELECT version,actor,delta,balance,reason,receipt,at_ms::float8 AS at FROM galactique_movements WHERE source=$1 ORDER BY version DESC LIMIT 100',
      [id],
    )
  }
  async moveStock(id: string, input: unknown, receipt?: string) {
    const { token, delta, version, reason } = z
      .object({
        token: z.uuid(),
        delta: z
          .number()
          .int()
          .min(-1000000000)
          .max(1000000000)
          .refine((v) => v !== 0),
        version: z.number().int(),
        reason: name,
      })
      .parse(input)
    const r = await this.require(id),
      s = this.schema('stock')
    check(r.table === 'stock' && mayWork(s, this.user), 'Stock unavailable', 404)
    const [prior] = await this.q<{
      actor: string
      delta: number
      version: number
      reason: string
      balance: number
    }>('SELECT * FROM galactique_movements WHERE source=$1 AND token=$2', [id, token])
    if (prior) {
      check(
        prior.actor === this.user.name &&
          prior.delta === delta &&
          prior.reason === reason &&
          prior.version === version + 1,
        'Movement token already used',
        409,
      )
      return { balance: prior.balance, version: prior.version, replayed: true }
    }
    check(r.version === version, 'Stock count changed. Reload first.', 409)
    check(!r.ended, 'Stock has been retired')
    const balance = Number(r.fields['On hand'] || 0) + delta
    check(
      balance >= 0 && Number.isSafeInteger(balance) && balance <= 2147483647,
      'Invalid resulting stock count',
    )
    r.fields['On hand'] = String(balance)
    await this.automate(r, 'updated')
    await this.context(s, r)
    this.validate(s, r)
    await this.save(r)
    await this.q('INSERT INTO galactique_movements VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
      id,
      r.version,
      token,
      this.user.name,
      delta,
      balance,
      reason,
      receipt || null,
      r.updated,
    ])
    await this.log(
      id,
      'Inventory',
      (delta > 0 ? '+' : '') + delta + ' • ' + reason + ' • Balance ' + balance,
      true,
    )
    return { balance, version: r.version, replayed: false }
  }
  async receiveStock(order: Item) {
    const [link] = await this.q<{ source: string }>(
      "SELECT source FROM galactique_reviews WHERE rule='stock' AND followup=$1",
      [order.id],
    )
    if (!link) return
    const stock = await this.require(link.source)
    check(
      !stock.fields.Product || stock.fields.Product === order.fields.Product,
      'Product differs from the stockroom item',
    )
    await this.moveStock(
      stock.id,
      {
        version: stock.version,
        token: crypto.randomUUID(),
        delta: Number(order.fields.Quantity),
        reason: 'Received ' + order.id,
      },
      order.id,
    )
  }
  async moveParent(child: Item, stage?: string) {
    const r = await this.require(child.parent)
    await this.context(this.schema(r.table), r)
    if (r.ended) return
    const siblings = this.items.filter((c) => c.parent === r.id && c.table === child.table)
    if (!stage && siblings.some((c) => !c.ended)) return
    const state =
      stage ||
      (siblings.some((c) => ['Rejected', 'Canceled'].includes(c.state)) ? 'Rejected' : 'Fulfilled')
    if (r.state === state) return
    r.state = state
    if (!stage) r.ended = Date.now()
    await this.log(r.id, 'State', state + ' via ' + child.id)
    await this.automate(r, 'transition')
    this.validate(this.schema(r.table), r)
    await this.save(r)
    if (r.parent && r.ended && r.table === 'request_item') await this.moveParent(r)
  }
  async winOpportunity(r: Item, now: number) {
    if (!r.parent) return
    await this.hydrate([r.parent])
    const opp = this.items.find((o) => o.id === r.parent && o.table === 'opportunity')
    if (!opp || opp.ended) return
    if (r.buyer) check(r.fields.Account === opp.fields.Account, 'Opportunity account changed', 409)
    else this.get(opp.id)
    opp.state = 'Won'
    opp.ended = now
    opp.fields.Amount = String(amount(r))
    opp.fields['Probability (%)'] = '100'
    await this.log(opp.id, 'State', 'Won via ' + r.id)
    await this.automate(opp, 'transition')
    await this.save(opp)
  }
  async attach(id: string, body: unknown) {
    const r = await this.require(id)
    if (hasDuty(this.user, 'payables') && ['supplier', 'purchase'].includes(r.table))
      check(mayWork(this.schema(r.table), this.user), 'Reference only', 403)
    check(
      !isExternal(this.user) || r.table === 'case',
      'File uploads are available on support cases only',
      403,
    )
    const file = z
      .object({
        name,
        data: z
          .string()
          .min(1)
          .max(2800000)
          .regex(/^[A-Za-z0-9+/]+={0,2}$/),
      })
      .parse(body)
    const key = crypto.randomUUID()
    await this.q('INSERT INTO galactique_files VALUES ($1,$2,$3,$4)', [
      key,
      id,
      file.name,
      Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0)),
    ])
    await this.log(id, 'Attachment', file.name, false, key)
    await this.save(r)
    return { id: key }
  }
  async planReconciliation(input: unknown, now = Date.now()) {
    this.admin()
    const { serial, source, fields, title } = z
      .object({
        serial: name,
        source: z.enum(['Manual', 'Inventory', 'Discovery']),
        fields: values,
        title: name,
      })
      .parse(input)
    const priority = ['Manual', 'Inventory', 'Discovery']
    await this.collect("entity='ci' AND doc->'fields'->>'Serial number'=$1", [serial])
    let r = this.items.find((x) => x.table === 'ci' && x.fields['Serial number'] === serial)
    const changes: Record<string, string> = {},
      ignored: string[] = []
    const recent = r
      ? await this.q<{ source: string; attr: string; stamp: string }>(
          'SELECT * FROM galactique_sources WHERE record=$1',
          [r.id],
        )
      : []
    for (const [attr, v] of Object.entries({ ...fields, Title: title })) {
      if (['Source', 'Serial number'].includes(attr)) continue
      const prev = recent.find((p) => p.attr === attr)
      if (
        prev &&
        priority.indexOf(prev.source) > priority.indexOf(source) &&
        now - Number(prev.stamp) < 7 * day
      )
        ignored.push(attr)
      else changes[attr] = v
    }
    return { r, serial, title, source, changes, ignored }
  }
  async reconcile(input: unknown, now = Date.now()) {
    const plan = await this.planReconciliation(input, now)
    let r = plan.r
    const { serial, title, source, changes, ignored } = plan
    const { Title, ...attrs } = changes
    if (!r)
      r = await this.create('ci', {
        title,
        fields: { ...attrs, 'Serial number': serial, Source: source },
      })
    else if (Object.keys(changes).length)
      await this.mutate(r.id, {
        version: r.version,
        patch: { title: Title || r.title, fields: { ...attrs, Source: source } },
      })
    for (const attr of Object.keys(changes))
      await this.q(
        'INSERT INTO galactique_sources VALUES ($1,$2,$3,$4) ON CONFLICT(record,attr) DO UPDATE SET source=EXCLUDED.source, stamp=EXCLUDED.stamp',
        [r.id, attr, source, now],
      )
    await this.log(
      r.id,
      'Reconciliation',
      source + ' • ' + Object.keys(changes).length + ' applied, ' + ignored.length + ' ignored',
      true,
    )
    return { record: r, ignored }
  }
  async tick() {
    this.admin()
    const rules = this.flows.filter((f) => f.active && f.when === 'breached')
    if (!rules.length) return
    await this.collect(
      `ended=0 AND due>0 AND due < COALESCE(NULLIF(paused,0),$1) AND entity=ANY($2::text[])
        AND NOT EXISTS(SELECT 1 FROM galactique_config WHERE galactique_config.id='breach:'||galactique_records.id||':'||(galactique_records.doc->>'due'))
        ORDER BY due,id LIMIT 100 FOR UPDATE SKIP LOCKED`,
      [Date.now(), rules.map((f) => f.table)],
    )
    for (const r of this.items.filter(
      (r) => !r.ended && overdue(r) && rules.some((f) => f.table === r.table),
    )) {
      const key = 'breach:' + r.id + ':' + r.due
      if ((await this.q('SELECT id FROM galactique_config WHERE id=$1', [key])).length) continue
      await this.automate(r, 'breached')
      await this.context(this.schema(r.table), r)
      this.validate(this.schema(r.table), r)
      await this.save(r)
      await this.set(key, true)
    }
  }
}
