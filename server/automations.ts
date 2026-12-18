import { z } from 'zod'
import { amount } from '../shared/business.ts'
import {
  automationCatalog,
  condition,
  effects,
  events,
  examples,
  isIncident,
  matches,
} from '../shared/automations.ts'
import type {
  Automation,
  AutomationDesk,
  LiveRule,
  Rule,
  EventKey,
  RunEvidence,
  Sample,
  TestResult,
} from '../shared/automations.ts'
import type { Flow, Item } from '../shared/model.ts'
import { Platform, check } from './platform.ts'
import { ruleSchema } from './automation-draft.ts'

function eventFor(r: Item, when: Flow['when']): EventKey | undefined {
  if (when === 'created') {
    if (r.table === 'incident') return 'incident.created'
    if (r.table === 'invoice') return 'invoice.received'
    if (r.table === 'journey' && r.fields.Event === 'Onboarding') return 'journey.onboarding'
  }
  if (when === 'transition') {
    if (r.table === 'purchase' && r.state === 'Review') return 'purchase.review'
    if (r.table === 'purchase' && r.state === 'Received') return 'purchase.received'
    if (r.table === 'incident' && r.state === 'Resolved') return 'incident.resolved'
  }
}
function total(r: Item) {
  if (r.table === 'purchase') return amount(r)
  if (r.table === 'invoice' && r.fields.Amount?.trim()) return Number(r.fields.Amount)
  return null
}
// A run and all of its effects commit with the source record. Re-entry, including
// a second resolution, must not duplicate work for the same rule and trigger.
export async function runRules(app: Platform, r: Item, when: Flow['when']) {
  const event = eventFor(r, when)
  if (!event) return
  const sample = { event, priority: r.priority, amount: total(r) }
  for (const live of app.automations) {
    const { spec, id, revision } = live
    if (!live.active || !matches(spec, sample)) continue
    if (
      (
        await app.q(
          "SELECT 1 FROM galactique_events WHERE record=$1 AND doc->>'automation'=$2 AND doc->>'trigger'=$3 LIMIT 1",
          [r.id, id, event],
        )
      ).length
    )
      continue
    const outputs: string[] = []
    if (spec.route) r.group = spec.route
    for (const t of spec.tasks) {
      const privateTask = event === 'journey.onboarding'
      const child = await app.create(
        privateTask ? 'hr_task' : 'task',
        {
          title: t.title,
          parent: r.id,
          priority: r.priority,
          group: t.team,
          requester: r.requester,
          fields: privateTask ? { 'Due date': r.fields.Start || '' } : {},
        },
        true,
      )
      outputs.push(child.id)
    }
    if (spec.notice) await app.log(r.id, 'Notification', spec.notice, true)
    const text =
      spec.name +
      ' · v' +
      revision +
      ' · ' +
      [spec.route && 'Routed to ' + spec.route, ...outputs, spec.notice && 'Notification posted']
        .filter(Boolean)
        .join(' · ')
    const entry = {
      record: r.id,
      actor: app.user.name,
      kind: 'Automation',
      at: Date.now(),
      internal: true,
      text,
      automation: id,
      revision,
      trigger: event,
      outputs,
    }
    await app.q('INSERT INTO galactique_events(record,doc) VALUES ($1,$2)', [
      r.id,
      JSON.stringify(entry),
    ])
  }
}

async function rehearse(app: Platform, spec: Rule, s: Sample) {
  // Exercise the real routing, child creation and journal paths in isolation.
  // The sample describes an event that has already occurred, never an approval.
  const test = new Platform(app.q, app.user)
  test.schemas = app.schemas
  const event = s.event === 'journey.offboarding' ? 'journey.onboarding' : s.event
  const key = events[event].table
  const fields: Record<string, string> = {}
  if (key === 'journey')
    Object.assign(fields, {
      Event: s.event === 'journey.offboarding' ? 'Offboarding' : 'Onboarding',
      Employee: app.user.name,
    })
  if (key === 'purchase')
    Object.assign(fields, { Product: 'Office chairs', Quantity: '1', 'Unit price': String(s.amount) })
  if (key === 'invoice' && s.amount !== null) fields.Amount = String(s.amount)
  await app.q('SAVEPOINT rule_rehearsal')
  try {
    const record = await test.create(key, {
      title: 'Automation rehearsal',
      priority: s.priority,
      fields,
    })
    if (s.event === 'incident.resolved') record.state = 'Resolved'
    if (s.event === 'purchase.review') record.state = 'Review'
    if (s.event === 'purchase.received') record.state = 'Received'
    test.automations = [
      { id: 'trial', revision: 1, spec, by: app.user.name, at: Date.now(), active: true },
    ]
    await runRules(test, record, events[event].when)
    const history = await test.history(record.id)
    const ran = history.events.some((e) => e.kind === 'Automation')
    check(ran === matches(spec, s), 'Unexpected automation outcome. Check the sample.')
    if (ran) {
      check(!spec.route || record.group === spec.route, 'Route did not match.')
      check(
        !spec.notice || history.events.some((e) => e.kind === 'Notification' && e.text === spec.notice),
        'Notification did not match.',
      )
      const children = test.items.filter((child) => child.parent === record.id)
      check(
        children.length === spec.tasks.length + (key === 'journey' ? 3 : 0),
        'Unexpected task count.',
      )
      for (const task of spec.tasks)
        check(
          children.some((c) => c.title === task.title && c.group === task.team),
          'Task did not match.',
        )
    }
  } finally {
    await app.q('ROLLBACK TO SAVEPOINT rule_rehearsal')
    await app.q('RELEASE SAVEPOINT rule_rehearsal')
  }
}
async function testRule(app: Platform, spec: Rule, id: string, version: number): Promise<TestResult> {
  const admin = app.user.role === 'admin'
  const warnings: string[] = [events[spec.event].context]
  const overlap = app.automations.filter(
    (l) =>
      l.id !== id &&
      l.active &&
      l.spec.event === spec.event &&
      (!spec.priority || !l.spec.priority || spec.priority === l.spec.priority),
  )
  if (admin) {
    if (overlap.length)
      warnings.push(
        'Also active on this event: ' +
          overlap.map((v) => v.spec.name).join(', ') +
          '. Check for duplicate tasks.',
      )
    if (
      app.flows.some(
        (f) => f.active && f.table === events[spec.event].table && f.when === events[spec.event].when,
      )
    )
      warnings.push(
        'Platform studio flows also run on this event. They run first. This test isolates your rule.',
      )
  }
  const cases: TestResult['cases'] = []
  for (const { label, sample } of examples(spec)) {
    const matched = matches(spec, sample)
    if (admin) await rehearse(app, spec, sample)
    cases.push({
      label,
      matched,
      reason: sample.event === spec.event ? condition(spec) : 'Trigger does not match',
      outputs: matched ? effects(spec) : [],
    })
  }
  if (!cases.some((c) => !c.matched)) {
    const otherEvent: EventKey =
      spec.event === 'invoice.received'
        ? 'purchase.review'
        : spec.event === 'purchase.received'
          ? 'purchase.review'
          : spec.event === 'purchase.review'
            ? 'purchase.received'
            : spec.event === 'incident.created'
              ? 'incident.resolved'
              : 'incident.created'
    const other: Sample = { event: otherEvent, priority: 1, amount: 100 }
    if (admin) await rehearse(app, spec, other)
    cases.push({
      label: events[otherEvent].label,
      matched: matches(spec, other),
      reason: 'Trigger does not match',
      outputs: [],
    })
  }
  check(
    cases.some((c) => c.matched),
    'Include at least one matching example.',
  )
  const [row] = await app.q<{ stamp: string }>('SELECT md5($1::text) stamp', [
    JSON.stringify([id, version, spec, app.user.name, admin && app.automations, admin && app.flows]),
  ])
  return { cases, warnings, executed: admin, stamp: row.stamp }
}
const edit = { id: z.uuid(), version: z.int().nonnegative() }
const command = z.discriminatedUnion('action', [
  z.strictObject({ ...edit, action: z.literal('test'), spec: ruleSchema }),
  z.strictObject({ ...edit, action: z.literal('save'), spec: ruleSchema }),
  z.strictObject({ ...edit, action: z.literal('submit'), spec: ruleSchema, stamp: z.string() }),
  z.strictObject({ ...edit, action: z.literal('activate'), spec: ruleSchema, stamp: z.string() }),
  z.strictObject({ ...edit, action: z.literal('pause') }),
  z.strictObject({ ...edit, action: z.literal('return'), reason: z.string().trim().min(1).max(300) }),
])
export async function automations(app: Platform, method: string, path: string, body: unknown) {
  const { user, q } = app,
    admin = user.role === 'admin'
  if (method === 'GET' && path === '/api/automations/catalog') return automationCatalog()
  const history = path.match(/^\/api\/automations\/([a-f0-9-]+)\/versions$/)
  if (method === 'GET' && history) {
    app.admin()
    const id = z.uuid().parse(history[1])
    const versions = await q<{ doc: LiveRule }>(
      "SELECT doc FROM galactique_config WHERE id LIKE $1 ORDER BY (doc->>'revision')::int DESC",
      ['auto-version:' + id + ':%'],
    )
    return versions.map((row) => row.doc)
  }
  check(path === '/api/automations', 'Unknown automation path', 404)
  if (method === 'GET') {
    const rows = await q<{ doc: Automation }>(
      `SELECT doc FROM galactique_config WHERE id LIKE 'auto:%'
 AND (doc->>'author'=$1 OR ($2 AND doc->>'state' <> 'Draft')) ORDER BY (doc->>'updated')::bigint DESC`,
      [user.name, admin],
    )
    const runs = admin
      ? (
          await q<{ id: number; doc: RunEvidence }>(
            `SELECT id,doc FROM galactique_events WHERE doc ? 'automation' ORDER BY id DESC LIMIT 80`,
          )
        ).map((row) => ({ ...row.doc, id: row.id }))
      : []
    return { admin, rules: rows.map((r) => r.doc), runs } satisfies AutomationDesk
  }
  check(method === 'POST', 'Use POST', 405)
  const cmd = command.parse(body)
  const { action, id, version } = cmd
  const key = 'auto:' + id
  if (['activate', 'pause', 'return'].includes(action)) app.admin()
  if (action === 'activate' || action === 'pause') {
    // Serialize publication across rules that might otherwise compete for routing.
    await q(
      `INSERT INTO galactique_config VALUES ('auto-lock','true') ON CONFLICT(id) DO UPDATE SET doc=EXCLUDED.doc`,
    )
    app.automations = await loadActive(app)
  }
  const [saved] = await q<{ doc: Automation }>(
    'SELECT doc FROM galactique_config WHERE id=$1 FOR UPDATE',
    [key],
  )
  const prev = saved?.doc
  check(
    !prev || prev.author === user.name || (admin && prev.state !== 'Draft'),
    'Draft unavailable',
    403,
  )
  check((prev?.version ?? 0) === version, 'This automation changed. Reopen it and test again.', 409)
  if (action === 'test') return testRule(app, cmd.spec, id, version)
  const now = Date.now()
  let item: Automation
  if (action === 'pause' || action === 'return') {
    check(prev, 'Automation unavailable', 404)
    item = prev
    if (action === 'pause') {
      check(item.live?.active, 'Already paused', 409)
      item.live.active = false
    } else {
      check(item.state === 'Submitted', 'Submission changed', 409)
      item.state = 'Returned'
      item.feedback = cmd.reason
    }
  } else {
    check(
      !prev ||
        action === 'activate' ||
        (prev.author === user.name && prev.state !== 'Submitted' && !prev.live),
      'Use the submitted or published version.',
      409,
    )
    const { spec } = cmd
    item = {
      id,
      author: prev?.author ?? user.name,
      updated: now,
      version,
      state: action === 'save' ? 'Draft' : 'Submitted',
      spec,
    }
    if (action !== 'save') {
      const test = await testRule(app, spec, id, version)
      check(test.stamp === cmd.stamp, 'The draft or workspace changed. Test this version again.', 409)
    }
    if (action === 'activate') {
      if (prev?.state === 'Submitted')
        check(
          JSON.stringify(ruleSchema.parse(prev.spec)) === JSON.stringify(spec),
          'Return the request before changing the submitted plan.',
          409,
        )
      check(
        !prev || prev.author === user.name || prev.state === 'Submitted' || prev.state === 'Published',
        'Return this to the author.',
        409,
      )
      for (const l of app.automations.filter(
        (x) => x.id !== id && x.active && x.spec.event === spec.event,
      )) {
        check(
          !(
            l.spec.route &&
            spec.route &&
            isIncident(spec.event) &&
            (!spec.priority || !l.spec.priority || l.spec.priority === spec.priority)
          ),
          'Another routing rule matches this priority. Pause it or narrow the condition.',
          409,
        )
        check(
          JSON.stringify({ ...ruleSchema.parse(l.spec), name: '' }) !==
            JSON.stringify({ ...spec, name: '' }),
          'An identical rule is already active.',
          409,
        )
      }
      item.state = 'Published'
      item.live = {
        id,
        revision: (prev?.live?.revision ?? 0) + 1,
        active: true,
        spec,
        at: now,
        by: user.name,
      }
      await q('INSERT INTO galactique_config VALUES ($1,$2)', [
        'auto-version:' + id + ':' + item.live.revision,
        JSON.stringify(item.live),
      ])
    }
  }
  item.updated = now
  item.version = version + 1
  if (prev) await app.set(key, item)
  else
    check(
      (
        await q('INSERT INTO galactique_config VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id', [
          key,
          JSON.stringify(item),
        ])
      ).length,
      'Already saved. Reopen the draft.',
      409,
    )
  if (action !== 'save')
    await app.log('', 'Automation review', action + ' · ' + item.spec.name + ' · ' + id, true)
  return item
}
export async function loadActive(app: Platform) {
  const rows = await app.q<{ live: LiveRule }>(
    `SELECT doc->'live' AS live FROM galactique_config WHERE id LIKE 'auto:%' AND doc->'live'->>'active'='true' ORDER BY id`,
  )
  return rows.map((row) => row.live)
}
