import { ruleSchema, eventRequest, localDraft, suggestion, draftContext } from './automation-draft.ts'
import { allowance, reserveCall } from './ai-limit.ts'
import { productName } from '../shared/brand.ts'
import { draftWorkflow, workflowExample } from '../shared/draft-workflow.ts'
import { businessIntent, businessReply } from './business-agent.ts'
import { askWork, explainRecord } from './agent-questions.ts'
import type { RecordAnalysis, Analysis } from '../shared/work-analysis.ts'
import { priorityIntent } from './priorities.ts'
import { subjects } from '../shared/reviews.ts'
import { specialist, options } from './specialists.ts'
import type { UsageRecord } from '../shared/specialists.ts'
import { isExternal, participantActions, actions as participantLabels } from '../shared/participation.ts'
import { z } from 'zod'
import { base, catalog } from '../shared/catalog.ts'
import { mayWork } from '../shared/model.ts'
import type { Person, Item, Schema } from '../shared/model.ts'
import type { Message, Thread, PlanStep, Result, Source } from '../shared/agent.ts'
import type { Store, Query } from './tables.ts'
import { dispatch } from './router.ts'
import { resolveIdentity } from './directory.ts'
import type { Identity } from './directory.ts'
import { check, Fault, Platform } from './platform.ts'

export type Actor = Person | Identity
export type Brain = {
  model: string
  respond: (args: {
    trial?: boolean
    startRequest: () => Promise<(input: number, cached: number, output: number) => Promise<void>>
    user: Person
    prompt: string
    history: string
    drafting?: boolean
    read: (operation: string, args: Record<string, string>) => Promise<unknown>
    allowed: string[]
    specialist?: { name: string; instructions: string; tools: string[] }
  }) => Promise<{ answer: string; plan: unknown; usage?: UsageRecord }>
}
export async function agentEnabled(q: Query) {
  return (
    (await q<{ doc: boolean }>("SELECT doc FROM galactique_config WHERE id='agent:enabled'"))[0]?.doc !==
    false
  )
}
async function configuration(q: Query) {
  const [row] = await q<{ stamp: string }>(
    `SELECT md5(coalesce(string_agg(id||doc::text,',' ORDER BY id),'')) stamp FROM galactique_config WHERE id LIKE 'schema:%' OR id LIKE 'flow:%' OR id='service-calendar' OR (id LIKE 'auto:%' AND doc->'live'->>'active'='true')`,
  )
  return row.stamp
}
const input = z
  .object({
    prompt: z.string().trim().min(1).max(4000),
    automation: z.strictObject({ draft: ruleSchema.optional() }).optional(),
    zone: z.string().max(80).optional(),
    context: z.string().max(64).optional(),
    specialist: z.object({ id: z.uuid(), version: z.number().int().positive() }).strict().optional(),
    version: z.number().int().optional(),
    local: z.boolean().optional(),
  })
  .strict()
const steps = z
  .array(
    z
      .object({
        action: z.enum([
          'create',
          'edit',
          'order',
          'start',
          'publish',
          'flow',
          'model',
          'followup',
          'movement',
          'reconcile',
          'draftDemand',
          'submitTime',
          'requestLeave',
          'convertLead',
          'companyStep',
        ]),
        target: z
          .string()
          .max(64)
          .regex(/^[a-zA-Z0-9_-]*$/),
        data: z.record(z.string(), z.unknown()),
      })
      .strict(),
  )
  .max(6)
const account = async (q: Query, actor: Actor) =>
  'subject' in actor ? resolveIdentity(q, actor) : actor
const permissions = (u: Person) =>
  JSON.stringify([
    u.group,
    u.role,
    u.models || [],
    !!u.managed,
    u.external,
    u.duties,
    u.approvals,
    u.delegations,
  ])
const tx = (q: Query): Store => ({ transaction: (fn) => fn(q), close: async () => {} })
const address = (path: string) => new URL('/api/' + path, 'http://localhost')
function allowed(user: Person) {
  if (isExternal(user)) return ['create', 'edit']
  const out = ['create', 'edit', 'order']
  if (user.role !== 'employee') out.push('start', 'followup', 'movement', 'draftDemand')
  if (['admin', 'developer'].includes(user.role)) out.push('publish')
  if (user.role === 'admin') out.push('model', 'flow', 'reconcile')
  return out
}
async function perform(q: Query, actor: Actor, plan: PlanStep[]) {
  const user = await account(q, actor)
  const results: Result[] = []
  for (const step of plan) {
    const { action, target, data } = step
    if (action === 'companyStep') {
      check(
        !isExternal(user) &&
          target === data.code &&
          ((data.kind === 'production' && data.action === 'receive') ||
            (data.kind === 'admissions' && data.action === 'apply')),
        'Unsupported company action',
        403,
      )
      await dispatch(tx(q), actor, address('company'), 'POST', data)
      results.push({ label: 'Open workflow', route: 'company?kind=' + data.kind + '&code=' + target })
      continue
    }
    if (action === 'submitTime') {
      check(!isExternal(user) && data.action === 'submit', 'Unsupported time entry', 403)
      await dispatch(tx(q), actor, address('timekeeping'), 'POST', data)
      results.push({ label: 'View time entries', route: 'staffing/time' })
      continue
    }
    if (action === 'requestLeave' || action === 'convertLead') {
      check(
        !isExternal(user) && data.action === (action === 'requestLeave' ? 'request' : 'convert'),
        'Unsupported business action',
        403,
      )
      const result = await dispatch(
        tx(q),
        actor,
        address(action === 'requestLeave' ? 'staffing' : 'revenue'),
        'POST',
        data,
      )
      if (action === 'requestLeave') results.push({ label: 'View leave requests', route: 'staffing' })
      else {
        results.push({ label: result.account, record: result.account })
        if (result.deal) results.push({ label: result.deal, record: result.deal })
      }
      continue
    }
    check(allowed(user).includes(action), 'Action unavailable to this role', 403)
    const routes: Record<string, string> = {
      create: 'records/' + target,
      edit: 'records/' + target,
      order: 'orders',
      start: 'apps/' + target + '/start',
      publish: 'apps',
      model: 'tables',
      flow: 'flows',
      followup: 'attention',
      movement: 'movements/' + target,
      reconcile: 'reconcile',
      draftDemand: 'reviews/application',
    }
    if (action === 'edit')
      check(
        (!('participate' in data) ||
          ['reply', 'travel', 'arrive', 'finish', 'checkin', 'acknowledge'].includes(
            String(data.participate),
          )) &&
          !('decision' in data) &&
          !('cancel' in data) &&
          !['Paid', 'Rejected', 'Canceled', 'Approved'].includes(String(data.to)),
        'Review approvals and cancellations directly on the record',
      )
    if (action === 'flow') check(!data.id, 'Edit existing automations in Platform studio')
    if (action === 'model')
      check(
        !(await q('SELECT 1 FROM galactique_config WHERE id=$1', ['schema:' + data.key])).length,
        'Edit existing models in Platform studio',
      )
    const r = await dispatch(
      tx(q),
      actor,
      address(routes[action]),
      action === 'edit' ? 'PATCH' : 'POST',
      data,
    )
    if (action === 'publish') results.push({ label: r.name + ' v' + r.revision, route: 'app/' + r.slug })
    else if (action === 'model') results.push({ label: r.label, route: 'table/' + r.key })
    else if (action === 'flow') results.push({ label: r.name, route: 'studio/flows' })
    else if (action === 'start')
      results.push({ label: r.name, route: 'app/' + target + '/runs/' + r.id })
    else {
      const id = action === 'movement' ? target : r.record?.id || r.id
      results.push({ label: id || 'Review deferred', record: id })
    }
  }
  return results
}
// Re-check cited records before returning a saved answer or passing it back
// to the model. A request can change owners after the conversation was saved.
async function checkSources(q: Query, user: Person, messages: Message[]) {
  if (user.role === 'admin') return
  const ids = [
    ...new Set(
      messages.flatMap((m) => [
        ...m.sources.map((s) => s.id),
        ...(m.results || []).flatMap((r) => (r.record ? [r.record] : [])),
      ]),
    ),
  ]
  if (!ids.length) return
  const app = await new Platform(q, user).load()
  await app.hydrate(ids)
  check(
    ids.length === app.items.length && app.items.every((r) => app.readable(r)),
    'Conversation unavailable',
    404,
  )
}
async function load(q: Query, user: Person, id: string, lock = false) {
  const [row] = await q<{ doc: Thread }>(
    'SELECT doc FROM galactique_threads WHERE id=$1 AND owner=$2 AND permissions=$3' +
      (lock ? ' FOR UPDATE' : ''),
    [id, user.name, permissions(user)],
  )
  check(row, 'Conversation unavailable', 404)
  await checkSources(q, user, row.doc.messages)
  return row.doc
}
async function save(q: Query, user: Person, t: Thread, action: string, actor: Actor) {
  const prior = t.version
  t = { ...t, version: prior + 1 }
  const changed = await q(
    `INSERT INTO galactique_threads(id,owner,permissions,updated,version,doc) VALUES($1,$2,$3,$4,$5,$6)
 ON CONFLICT(id) DO UPDATE SET updated=EXCLUDED.updated,version=EXCLUDED.version,doc=EXCLUDED.doc
 WHERE galactique_threads.owner=EXCLUDED.owner AND galactique_threads.permissions=EXCLUDED.permissions AND galactique_threads.version=$7 RETURNING id`,
    [t.id, user.name, permissions(user), Date.now(), t.version, JSON.stringify(t), prior],
  )
  check(changed.length, 'Conversation changed. Refresh and try again.', 409)
  if (user.managed)
    await q(
      "INSERT INTO galactique_audit(at_ms,request,actor,verb,route,administrator) VALUES($1,$2,$3,$4,'agent',$5)",
      [
        Date.now(),
        t.id,
        user.name,
        action,
        'subject' in actor ? (actor.impersonation?.administrator ?? null) : null,
      ],
    )
  return t
}
function brief(r: Item) {
  return {
    id: r.id,
    title: r.title,
    state: r.state,
    table: r.table,
    version: r.version,
    priority: r.priority,
    owner: r.owner,
    group: r.group,
    due: r.due,
    approval: r.approval,
  }
}
async function local(
  prompt: string,
  user: Person,
  read: (op: string, p: Record<string, string>) => Promise<any>,
) {
  const p = prompt.toLowerCase()
  const one = (answer: string, action: string, target: string, data: Record<string, unknown>) => ({
    answer,
    plan: [{ action, target, data }],
  })
  const say = (answer: string) => ({ answer, plan: [] })
  if (migrationRequest(p)) {
    if (user.role !== 'admin')
      return say(
        'Ask a workspace administrator to review a synthetic incident snapshot in Platform studio.',
      )
    return {
      ...say(
        'Start with a synthetic snapshot in Platform studio. I can point you to local checks for missing references, journal visibility, mappings and service clocks. Keep files out of the conversation. A clean check still requires a migration rehearsal.',
      ),
      handoff: { kind: 'migration' as const },
    }
  }
  const lists: Record<string, Record<string, string>> = {
    'show room bookings': { table: 'reservation', state: 'Booked' },
    'show sent quotes': { table: 'quote', state: 'Sent' },
    'show accepted quotes': { table: 'quote', state: 'Accepted' },
    'show open orders': { table: 'order', status: 'open' },
    'show open incidents': { table: 'incident', status: 'open' },
    'show fulfillment tasks': { table: 'catalog_task', status: 'open' },
    'show my company profile': { table: 'supplier' },
    'show profile changes': { table: 'supplier_update' },
    'show my quotes': { table: 'quote' },
    'show my sales orders': { table: 'order' },
    'show open cases': { table: 'case', status: 'open' },
    'cases waiting for my reply': { table: 'case', state: 'Awaiting customer' },
    'show my purchase orders': { table: 'purchase' },
    'show my invoices': { table: 'invoice' },
    'show my visits': { table: 'visit', owner: user.name, status: 'open' },
    'show visits on site': { table: 'visit', state: 'On site', owner: user.name },
    'show assigned visits': { table: 'visit', state: 'Assigned' },
    'find visits to dispatch': { table: 'visit', state: 'Pending' },
    'show hr cases': { table: 'hr_case', status: 'open' },
    'show workplace requests': { table: 'workplace', status: 'open' },
  }
  if (Object.hasOwn(lists, p)) {
    const result = await read('find', lists[p])
    return say(
      result.total +
        ' matching records. ' +
        (result.total ? 'Open a result to see available actions.' : 'There is nothing in this queue.'),
    )
  }
  const approval = prompt.match(/^summarize approval ([a-z]+[0-9]+)$/i)
  if (approval) {
    const result = await read('approval', { id: approval[1].toUpperCase() })
    return say([result.summary, result.history, ...result.flags].join('\n'))
  }
  const demand = prompt.match(
    /^draft demand for ([a-z]+\d+) budget \$?(\d+(?:\.\d{1,2})?) because (.+)$/i,
  )
  if (demand) {
    const r = await read('record', { id: demand[1].toUpperCase() })
    check(r.table === 'application', 'Choose a business application')
    return one(
      'Create a draft demand to ' +
        String(r.fields.Disposition).toLowerCase() +
        ' ' +
        r.title +
        '. This does not approve or fund it.',
      'draftDemand',
      '',
      { id: r.id, version: r.version, budget: demand[2], reason: demand[3] },
    )
  }
  const reportTable = Object.entries(subjects).find(([, s]) => s[1].toLowerCase() === p)?.[0]
  if (reportTable) {
    const data = await read('review', { table: reportTable })
    return say(
      [
        data.title +
          ' · ' +
          data.reviewed +
          ' of ' +
          data.total +
          ' records' +
          (data.partial ? ' · Partial results' : '') +
          (data.excluded ? ' · ' + data.excluded + ' excluded from totals' : ''),
        Object.entries(data.totals)
          .map(([k, v]) => k + ' · ' + v)
          .join(' / '),
        ...data.entries.slice(0, 5).map((r: any) => r.id + ' · ' + r.title + ' · ' + r.detail),
      ].join('\n'),
    )
  }
  if (p === 'check service health') {
    const list = await read('health', {})
    return say(
      list.length
        ? list
            .map(
              (s: any) =>
                s.title +
                ' · ' +
                (s.invalid ? 'Incomplete outage data' : s.percent.toFixed(3) + '% availability') +
                (s.remaining !== null && !s.invalid
                  ? ' · ' +
                    (Math.abs(s.remaining) / 60000).toFixed(1) +
                    ' min ' +
                    (s.remaining < 0 ? 'over budget' : 'remaining')
                  : ''),
            )
            .join('\n')
        : 'No active services.',
    )
  }
  if (p === 'who is on call?') {
    const result = await read('roster', { group: 'Service Desk' })
    const people = result.windows[0].people
    return say(
      'Service Desk · ' +
        (people.length === 1 ? people[0].name : people.length ? 'Overlapping shifts' : 'No coverage') +
        ' · ' +
        result.total +
        ' unassigned incidents.',
    )
  }
  if (p === 'compare portfolio scenarios') {
    const plans = await read('scenarios', {})
    return say(
      plans.length
        ? plans
            .map(
              (s: any) =>
                s.title +
                ' · ' +
                s.year +
                ' · $' +
                (s.cost / 100).toFixed(2) +
                ' planned · $' +
                (s.benefit / 100).toFixed(2) +
                ' benefit · ' +
                (s.funded ? 'funded' : s.cost > s.limit ? 'over budget' : 'within budget'),
            )
            .join('\n')
        : 'No saved scenarios yet.',
    )
  }
  if (p === 'report a product issue')
    return say('Describe the problem by typing “Report a product issue: ” followed by the issue.')
  if (p.startsWith('report a product issue: '))
    return one('Send a new case to customer support.', 'create', 'case', {
      title: prompt.slice(24, 204),
      description: prompt.slice(24),
    })
  const id = prompt.match(/\b[A-Za-z]{2,8}\d{5,}\b/)?.[0].toUpperCase()
  if (id) {
    const r = await read('record', { id })
    const schema = base.find((s) => s.key === r.table)
    if (schema && mayWork(schema, user) && !isExternal(user)) {
      if (/\b(calendar|ical|ics)\b/.test(p))
        return {
          ...say(
            'Review the current schedule. You can import the private event into a calendar when a time range is available.',
          ),
          handoff: { kind: 'calendar' as const, id },
        }
      if (r.table === 'task' && /\b(delegate|reassign|transfer|redistribute)\b/.test(p))
        return {
          ...say(
            'Review the team member with the fewest open tasks. A separate approver must authorize the transfer.',
          ),
          handoff: { kind: 'transfer' as const, id },
        }
    }
    if (
      !isExternal(user) &&
      /\b(connected|links|related|relationships|similar|triage|route|routing|customer overview|customer history|who should handle)\b/.test(
        p,
      ) &&
      !/(saying|comment|reply to)/.test(p)
    ) {
      const a: RecordAnalysis = await read('record', { id, analysis: 'connections' })
      return say([r.id + ' · ' + r.title, explainRecord(a)].join('\n'))
    }
    if (
      r.table === 'contract' &&
      /\b(renew|renewal|expire|expires|expiration|obligations|terms|summary|summarize|brief)\b/.test(p)
    ) {
      const f = r.fields
      return say(
        [
          r.id + ' · ' + r.title + ' · ' + r.state,
          'Counterparty · ' + (f.Counterparty || 'Unspecified'),
          'Effective · ' + (f.Start || 'Unspecified'),
          'End date · ' + (f.End || 'Unspecified'),
          f.Value ? 'Value · $' + f.Value : '',
          'Recorded terms · ' + (f.Terms?.slice(0, 1400) || 'None entered'),
          'Review the signed agreement for notice and renewal requirements.',
        ]
          .filter(Boolean)
          .join('\n'),
      )
    }
    if (r.table === 'case' && /\b(brief|summary|summarize|handoff)\b/.test(p)) {
      return say(
        [
          r.id + ' · ' + r.title + ' · ' + r.state,
          r.fields.Product,
          r.description,
          r.fields.Resolution || r.resolution,
          r.ended
            ? 'Case closed.'
            : r.state === 'Awaiting customer'
              ? 'Awaiting customer reply.'
              : r.state === 'Solution proposed'
                ? 'Review the proposed solution.'
                : r.owner
                  ? 'Assigned to ' + r.owner
                  : 'Awaiting assignment.',
        ]
          .filter(Boolean)
          .join('\n'),
      )
    }
    for (const [prefix, action] of [
      ['start travel for ', 'travel'],
      ['arrive on site for ', 'arrive'],
      ['check in for ', 'checkin'],
      ['acknowledge order ', 'acknowledge'],
    ] as const) {
      if (p === prefix + id.toLowerCase())
        return one(participantLabels[action] + ' · ' + r.title, 'edit', id, {
          version: r.version,
          participate: action,
        })
    }
    if (p === 'help me reply to ' + id.toLowerCase())
      return say(
        'Type “Reply to ' +
          id +
          ' saying ” followed by the information the team requested. You can review it before sending.',
      )
    if (p === 'help me complete ' + id.toLowerCase())
      return say(
        'Enter the actual hours and work performed. For example, “Complete ' +
          id +
          ' in 1.5 hours saying Replaced the cable and tested the connection.” You can review it before saving.',
      )
    const finish = prompt.match(/^complete [a-z]+[0-9]+ in (\d+(?:\.\d+)?) hours? saying (.+)$/i)
    if (finish)
      return one('Record the work and complete this visit.', 'edit', id, {
        version: r.version,
        participate: 'finish',
        hours: Number(finish[1]),
        note: finish[2],
      })
    const reply = prompt.match(/reply to [a-z]+[0-9]+ saying (.+)/i)?.[1]
    if (reply)
      return one('Send your response to the service team.', 'edit', id, {
        version: r.version,
        participate: 'reply',
        note: reply,
      })
    if (/assign.*to me/.test(p))
      return one('Assign this work to you.', 'edit', id, {
        version: r.version,
        patch: { owner: user.name },
      })
    const note = prompt.match(/(?:saying |comment.*?:\s*)(.+)/i)?.[1]
    if (note) return one('Post this public comment.', 'edit', id, { version: r.version, note })
    return say(
      [
        r.id + ' · ' + r.title,
        r.state + ' · ' + (r.owner || r.group),
        r.description,
        r.resolution,
        ...Object.entries(r.fields)
          .filter(([, v]) => v)
          .slice(0, 8)
          .map(([key, v]) => key + ' · ' + String(v).slice(0, 150)),
        ...r.availableResponses.map((k: keyof typeof participantLabels) => participantLabels[k]),
      ]
        .filter(Boolean)
        .join('\n'),
    )
  }
  if (p.includes('laptop') && /^(please )?(request|order) /i.test(p))
    return one(
      'Request a laptop refresh. Review the model and quantity before submitting.',
      'order',
      '',
      {
        name: 'Laptop refresh',
        ...(prompt.match(/refresh for (.+)$/i)
          ? { requestedFor: prompt.match(/refresh for (.+)$/i)![1] }
          : {}),
        quantity: 1,
        option: 'MacBook Air',
        details: 'Requested through ' + productName,
      },
    )
  if (p.startsWith('report an issue'))
    return one('Create a support incident.', 'create', 'incident', {
      title: prompt.slice(16).replace(/^with /i, '') || 'Help requested',
      description: prompt,
    })
  if (/^(build|draft|design|create) (an? )?(workflow|playbook)\b/.test(p)) {
    if (!['admin', 'developer'].includes(user.role))
      return say('Application authoring requires a developer or administrator.')
    const draft = draftWorkflow(prompt)
    if (!draft)
      return say(
        'Use then for the next step and alongside for parallel steps. Try “' + workflowExample + '”.',
      )
    return one(
      'Review this ' +
        draft.steps.length +
        '-step workflow. Steps without a record type use Tasks. Applying publishes the application. Launch it separately when ready.\n' +
        draft.steps
          .map(
            (s, i) =>
              i +
              1 +
              '. ' +
              s.title +
              ' · ' +
              s.model +
              (s.after.length ? ' · after ' + s.after.map((j) => j + 1).join(', ') : ' · start'),
          )
          .join('\n'),
      'publish',
      '',
      { ...draft },
    )
  }
  if (p.startsWith('build a site opening'))
    return one('Publish an application with a shared view and two parallel steps.', 'publish', '', {
      name: 'Site opening',
      slug: 'dev-site-opening',
      purpose: 'Prepare a site and confirm readiness.',
      revision: 1,
      views: [{ name: 'Active work', models: ['task', 'workplace'], filter: 'Open' }],
      steps: [
        { title: 'Prepare equipment', model: 'task', after: [] },
        { title: 'Prepare site', model: 'workplace', after: [] },
      ],
      dependencies: [],
    })
  if (p.startsWith('create an equipment loans'))
    return one('Register an equipment loan model.', 'model', '', {
      key: 'equipment_loans',
      label: 'Equipment loans',
      prefix: 'LOAN',
      group: 'Operations',
      states: ['New', 'In progress', 'Completed'],
      fields: [{ label: 'Equipment', type: 'text', required: true }],
    })
  if (p.startsWith('start employee onboarding'))
    return one('Launch the onboarding playbook.', 'start', 'first-day', {
      name: prompt.split(/ for /i).at(-1),
      revision: (await read('app', { id: 'first-day' })).revision,
    })
  if (p.includes('application versions'))
    return say((await read('apps', {})).map((a: any) => a.name + ' · v' + a.revision).join('\n'))
  if (p.includes('incident model')) {
    const m = await read('model', { id: 'incident' })
    return say(m.states.join(' → ') + '\n' + m.fields.map((f: any) => f.label).join(', '))
  }
  if (
    !isExternal(user) &&
    /^(how do (i|we)|how can (i|we)|where (do|can) i|help me (find|get)|find (an? )?article|search knowledge|i need (a|an|help)|learn about|find a service)\b/.test(
      p,
    )
  ) {
    const hits = await read('find', { queue: 'answers', q: prompt.slice(0, 300) })
    const result = [
      ...hits.rows.map((x: any) => x.id + ' · ' + x.title + '\n' + x.excerpt),
      hits.services.length ? 'Service catalog · ' + hits.services.join(', ') : '',
      hits.partial ? 'Search covers the latest 1,000 accessible articles.' : '',
    ].filter(Boolean)
    return say(
      result.length
        ? result.join('\n\n')
        : 'I couldn’t find a matching article or service. Try fewer keywords or open Support chat.',
    )
  }
  if (p.includes('exceptions')) {
    const a = await read('attention', {})
    return say(
      a.total +
        ' current findings.\n' +
        a.rows.map((r: any) => r.title + ' · ' + r.record.id).join('\n'),
    )
  }
  if (!isExternal(user)) {
    const answer = await askWork(prompt, user, read)
    if (answer) return say(answer)
  }
  const intent = priorityIntent(prompt)
  if (intent && !isExternal(user)) {
    if (intent.scope === 'team' && user.role === 'employee')
      return say('Team queues require staff access. Ask about your own priorities instead.')
    const result = await read('find', { queue: 'priorities', ...intent })
    return say(result.answer)
  }
  if (isExternal(user) && (intent || /my work|overdue|urgent|approvals|requests/.test(p))) {
    const result = await read('find', { status: 'open' })
    return say(
      result.total
        ? 'You have ' + result.total + ' open portal records. Open a result to see available actions.'
        : 'You have no open portal records.',
    )
  }
  if (/requests|my work|overdue|urgent|approvals/.test(p)) {
    const filters: Record<string, string> = p.includes('approvals')
      ? { queue: 'approvals' }
      : p.includes('requests')
        ? { queue: 'personal', status: 'open' }
        : p.includes('overdue')
          ? { status: 'overdue' }
          : p.includes('urgent')
            ? { status: 'open', priority: '1', owner: '-' }
            : { queue: 'mine' }
    const a = await read('find', filters)
    return say(
      a.total +
        ' matching records. ' +
        (a.total ? 'Open any of the results below to continue.' : 'Your queue is clear.'),
    )
  }
  return say(
    isExternal(user)
      ? 'I couldn’t match that request. Try a record number or ask about your open work.'
      : 'I couldn’t match that request. Try “What should I work on today?”, “Show my requests”, or a record number.',
  )
}
const migrationRequest = (prompt: string) =>
  /^(assess|check|review) (an? |our |the )?(incident|service desk|servicenow) migration[?.!]?$/i.test(
    prompt.trim(),
  )

export async function agent(
  db: Store,
  actor: Actor,
  url: URL,
  method: string,
  body: unknown,
  brain?: Brain,
  trial = false,
) {
  const [, , route, id, extra] = url.pathname.split('/')
  check(
    route === 'agent' && !extra && (!id || z.uuid().safeParse(id).success),
    'Unknown conversation',
    404,
  )
  const user = await db.transaction((q) => account(q, actor))
  if (method === 'GET')
    return db.transaction(async (q) => {
      const current = await account(q, actor)
      if ('subject' in actor && actor.impersonation)
        await q(
          "INSERT INTO galactique_audit(at_ms,request,actor,verb,route,administrator) VALUES($1,$2,$3,'GET','agent',$4)",
          [Date.now(), actor.request, current.name, actor.impersonation.administrator],
        )
      if (id) return load(q, current, id)
      const remaining =
        trial && brain && 'subject' in actor ? await allowance(q, actor.subject) : undefined
      const paused = !!brain && !(await agentEnabled(q))
      return {
        specialists: await options(q, current),
        connected:
          !!brain && !paused && (!remaining || (remaining.personal > 0 && remaining.monthly > 0)),
        remaining,
        paused,
        model: brain?.model,
        threads: await q(
          "SELECT id,doc->>'title' AS title,updated::float8 AS updated FROM galactique_threads WHERE owner=$1 AND permissions=$2 ORDER BY updated DESC LIMIT 30",
          [current.name, permissions(current)],
        ),
      }
    })
  check(method === 'POST', 'Unsupported method', 405)
  if (id && typeof body === 'object' && body && 'action' in body) {
    const { action, version } = z
      .object({ action: z.enum(['apply', 'dismiss']), version: z.number().int() })
      .strict()
      .parse(body)
    return db.transaction(async (q) => {
      const current = await account(q, actor)
      const t = await load(q, current, id, true),
        m = t.messages.at(-1)!
      check(
        version === t.version && m.status === 'proposed',
        'The proposal was already handled or changed',
        409,
      )
      if (action === 'apply') {
        check(Date.now() - m.at <= 15 * 60000, 'Proposal expired. Dismiss and request a new one.', 409)
        if (m.provider === 'OpenAI')
          check(await agentEnabled(q), 'The administrator has paused OpenAI', 409)
        check(
          m.configuration === (await configuration(q)),
          'Workflow or model configuration changed. Request a new proposal.',
          409,
        )
        const profile = await specialist(q, current, t.specialist, true)
        if (profile)
          check(
            m.plan.every((step) => profile.actions.includes(step.action)),
            'Specialist action disabled',
            403,
          )
        m.results = await perform(q, actor, m.plan)
        m.status = 'applied'
      } else m.status = 'dismissed'
      return save(q, current, t, action, actor)
    })
  }
  const {
    prompt,
    context,
    version,
    zone,
    local: offline,
    specialist: requested,
    automation,
  } = input.parse(body)
  check(!id || !requested, 'Start a new conversation to change specialists')
  const t: Thread = id
    ? await db.transaction(async (q) => {
        const current = await account(q, actor)
        check(permissions(current) === permissions(user), 'Permissions changed', 409)
        return load(q, current, id)
      })
    : { id: crypto.randomUUID(), context, title: prompt.slice(0, 70), version: 0, messages: [] }
  const profile = await db.transaction((q) => specialist(q, user, t.specialist || requested))
  if (profile) t.specialist = { id: profile.id, version: profile.version, name: profile.name }
  const grants = allowed(user).filter((a) => !profile || profile.actions.includes(a))
  check(!id || version === t.version, 'Conversation changed', 409)
  check(t.messages.at(-1)?.status !== 'proposed', 'Review or dismiss the current proposal first', 409)
  check(t.messages.length < 20, 'This conversation is full. Start a new conversation.')
  const tools: string[] = [],
    sources = new Map<string, Source>(),
    versions = new Map<string, number>()
  function cite(r: Item) {
    versions.set(r.id, r.version)
    sources.set(r.id, { id: r.id, title: r.title, state: r.state })
    return brief(r)
  }
  const get = (path: string) =>
    db.transaction(async (q) => {
      const current = await account(q, actor)
      check(permissions(current) === permissions(user), 'Permissions changed during lookup', 409)
      if (t.specialist) await specialist(q, current, t.specialist, true)
      return dispatch(tx(q), actor, address(path), 'GET', null)
    })
  async function read(operation: string, args: Record<string, string>) {
    if (profile) check(profile.tools.includes(operation), 'Lookup disabled for this specialist', 403)
    check(tools.length < 12, 'Agent read limit reached')
    tools.push(operation)
    if (isExternal(user))
      check(
        ['record', 'model', 'find'].includes(operation),
        'This lookup is unavailable in the portal',
        403,
      )
    const key = args.id || ''
    check(/^[A-Za-z0-9_-]{0,80}$/.test(key), 'Invalid lookup')
    switch (operation) {
      case 'find': {
        if (args.queue === 'answers' && !isExternal(user)) {
          const result = await get('answers?limit=3&q=' + encodeURIComponent(args.q || ''))
          for (const x of result.rows)
            sources.set(x.id, { id: x.id, title: x.title, state: 'Published' })
          return result
        }
        if (args.queue === 'priorities' && !isExternal(user)) {
          const result = await get(
            'priorities?' +
              new URLSearchParams({
                scope: args.scope || 'personal',
                window: args.window || 'top',
                zone: zone || 'UTC',
                limit: args.limit || '5',
              }),
          )
          return { total: result.total, answer: result.answer, rows: result.rows.map(cite) }
        }
        const p = new URLSearchParams(
          Object.entries(args).filter(
            ([k, v]) =>
              !!v &&
              [
                'table',
                'models',
                'q',
                'queue',
                'status',
                'owner',
                'requester',
                'priority',
                'state',
                'group',
                'parent',
                'approval',
              ].includes(k),
          ),
        )
        p.set('limit', '12')
        const r = await get('query?' + p)
        return { total: r.total, rows: r.rows.map(cite) }
      }
      case 'record': {
        check(key, 'Record ID required')
        if (args.analysis === 'connections') {
          const a: RecordAnalysis = await get('connections/' + key)
          a.truncated ||= a.links.length > 10
          a.links = a.links.slice(0, 10)
          for (const x of [...a.links, ...a.examples])
            sources.set(x.id, { id: x.id, title: x.title, state: x.state })
          return a
        }
        const detail = await get('records/' + key + '/detail')
        const r = detail.current
        return {
          ...cite(r),
          availableResponses: participantActions(r, user),
          fields: r.fields,
          description: r.description.slice(0, 2500),
          resolution: r.resolution,
          activity: detail.events.slice(0, 6).map((e: any) => [e.kind, e.text.slice(0, 300)]),
          related: detail.related.slice(0, 10).map(cite),
        }
      }
      case 'model': {
        const models: Schema[] = await get('tables')
        if (!key) return models.map((s) => [s.key, s.label, mayWork(s, user) ? 'staff' : 'portal'])
        return models.find((m) => m.key === key) || null
      }
      case 'people': {
        check(user.role !== 'employee', 'Staff lookup unavailable', 403)
        const term = (args.q || '').toLowerCase().trim()
        const people: Person[] = (await get('workspace')).directory
        return people
          .filter(
            (p) => !term || p.name.toLowerCase().includes(term) || p.group.toLowerCase().includes(term),
          )
          .slice(0, 30)
          .map((p) => ({ name: p.name, group: p.group }))
      }
      case 'flows': {
        check(user.role === 'admin', 'Admin lookup unavailable', 403)
        return (await get('workspace')).flows.slice(0, 30)
      }
      case 'catalog':
        return catalog
      case 'apps':
        return (await get('apps')).map((a: any) => ({
          slug: a.slug,
          name: a.name,
          revision: a.revision,
        }))
      case 'app':
        check(key, 'Application required')
        return get('apps/' + key)
      case 'attention': {
        const r = await get('attention')
        return {
          total: r.total,
          rows: r.rows
            .slice(0, 10)
            .map((x: any) => ({ rule: x.rule, title: x.title, record: cite(x.record) })),
        }
      }
      case 'approval': {
        check(key, 'Record ID required')
        const result = await get('approval/' + key)
        const record = await get('records/' + key)
        check(record.version === result.version, 'Approval changed', 409)
        return { ...result, record: cite(record) }
      }
      case 'review': {
        check(Object.hasOwn(subjects, args.table), 'Choose a supported report')
        const data = await get(
          'reviews/' +
            args.table +
            '?' +
            new URLSearchParams({ q: args.q || '', year: args.year || '' }),
        )
        const entries = data.entries.slice(0, 10)
        for (const r of entries) sources.set(r.id, { id: r.id, title: r.title, state: r.state })
        return { ...data, entries, scope: subjects[args.table as keyof typeof subjects][2] }
      }
      case 'health': {
        const data = await get('response/services?days=' + encodeURIComponent(args.days || '30'))
        return data.services.slice(0, 20)
      }
      case 'roster': {
        const data = await get(
          'response/shifts?group=' + encodeURIComponent(args.group || 'Service Desk'),
        )
        return { windows: data.windows.slice(0, 10), total: data.issues.total }
      }
      case 'scenarios': {
        const data = await get('planning')
        return data.plans.slice(0, 12).map(({ title, year, limit, cost, benefit, funded }: any) => ({
          title,
          year,
          limit,
          cost,
          benefit,
          funded: !!funded,
        }))
      }
      case 'report':
        if (args.analysis && ['repeats', 'bursts', 'risk', 'patterns'].includes(args.analysis)) {
          const a: Analysis = await get('analysis/' + args.analysis)
          a.rows = a.rows.slice(0, 8)
          for (const x of a.rows) sources.set(x.id, { id: x.id, title: x.title, state: x.state })
          return a
        }
        return get(
          'metrics?' +
            new URLSearchParams({
              days: args.days || '30',
              table: args.table || '',
              by: args.by || 'group',
            }),
        )
      default:
        throw new Fault('Unsupported lookup', 422)
    }
  }
  const designing =
    !!automation ||
    !!t.messages.at(-1)?.designing ||
    (!profile && !context && !t.context && !isExternal(user) && eventRequest(prompt))
  if (designing)
    check(
      !isExternal(user) && !profile && !t.context && !context,
      'Start a separate automation conversation.',
      403,
    )
  const prior = automation?.draft ?? t.messages.findLast((m) => m.automation)?.automation
  const business = !designing && businessIntent(prompt)
  check(!business || !profile, 'Use the general agent for this request', 403)
  const live = brain && !offline && !business && !migrationRequest(prompt) ? brain : null
  if (live)
    await db.transaction(async (q) => {
      check(await agentEnabled(q), 'The administrator has paused OpenAI. Select local commands.', 409)
      if (trial) {
        check('subject' in actor && !actor.impersonation, 'Use your approved account for AI', 403)
        await account(q, actor)
        await allowance(q, actor.subject, true)
      }
      for (const [key, cap] of [
        [user.name, 30],
        ['*', 300],
      ] as const) {
        const quota = await q(
          'INSERT INTO galactique_agent_quota VALUES($1,$2,1) ON CONFLICT(bucket,account) DO UPDATE SET uses=galactique_agent_quota.uses+1 WHERE galactique_agent_quota.uses<$3 RETURNING uses',
          [String(Math.floor(Date.now() / 3600000)), key, cap],
        )
        check(quota.length, 'Hourly AI request limit reached', 429)
      }
    })
  const focus = context || t.context
  const contextData = focus ? await read('record', { id: focus }) : null
  const history = designing
    ? JSON.stringify({
        draft: draftContext(prior),
        previous: t.messages
          .filter((m) => m.designing)
          .slice(-2)
          .map((m) => ({ request: m.prompt, reply: m.answer.slice(0, 500) })),
      })
    : JSON.stringify({
        context: contextData,
        previous: t.messages
          .filter((m) => !businessIntent(m.prompt))
          .slice(-4)
          .map((m) => ({
            prompt: m.prompt,
            answer: m.answer.slice(0, 1500),
            status: m.status,
            results: m.results,
          })),
      })
  const result = live
    ? await live.respond({
        trial,
        startRequest: async () => {
          // Reserve the request and mark usage unknown before network I/O. A timeout,
          // process restart or missing provider counts must never appear as free use.
          const now = Date.now(),
            month = new Date(now).toISOString().slice(0, 7)
          await db.transaction(async (q) => {
            check(await agentEnabled(q), 'The administrator has paused OpenAI', 409)
            await account(q, actor)
            if (trial) await reserveCall(q, now)
            await q(
              `INSERT INTO galactique_model_usage(month,model,requests,missing) VALUES($1,$2,1,1)
              ON CONFLICT(month,model) DO UPDATE SET requests=galactique_model_usage.requests+1,missing=galactique_model_usage.missing+1`,
              [month, live.model],
            )
          })
          return async (input, cached, output) => {
            await db.transaction((q) =>
              q(
                `UPDATE galactique_model_usage SET input_tokens=input_tokens+$3,cached=cached+$4,
              output_tokens=output_tokens+$5,missing=missing-1 WHERE month=$1 AND model=$2`,
                [month, live.model, input, cached, output],
              ),
            )
          }
        },
        user,
        history,
        prompt,
        drafting: designing,
        read: designing
          ? async () => {
              throw new Fault('Record access is disabled while drafting', 403)
            }
          : read,
        allowed: designing ? ['draftAutomation'] : grants,
        specialist: profile && {
          name: profile.name,
          instructions: profile.instructions,
          tools: profile.tools,
        },
      })
    : designing
      ? localDraft(prompt, prior)
      : business
        ? await businessReply(prompt, user, get, sources, tools)
        : await local(prompt, user, read)
  // A drafting turn cannot reach perform(), even if a provider emits a write.
  const candidate =
    designing && live
      ? z
          .array(
            z.strictObject({
              action: z.literal('draftAutomation'),
              target: z.literal(''),
              data: ruleSchema,
            }),
          )
          .max(1)
          .parse(result.plan)[0]?.data
      : undefined
  const draft = candidate ? suggestion(candidate) : undefined
  const plan = designing ? [] : steps.parse(result.plan)
  check(
    business ||
      !plan.some(
        (s) =>
          s.action === 'companyStep' ||
          s.action === 'submitTime' ||
          s.action === 'requestLeave' ||
          s.action === 'convertLead',
      ),
    'Use local business commands for this action',
    403,
  )
  if (profile)
    check(
      plan.every((s) => grants.includes(s.action)),
      'Action disabled for this specialist',
      403,
    )
  for (const s of plan) {
    if (['start', 'movement'].includes(s.action)) s.data.token = crypto.randomUUID()
    if (['edit', 'movement', 'followup', 'draftDemand'].includes(s.action)) {
      const id = ['followup', 'draftDemand'].includes(s.action) ? String(s.data.id) : s.target
      check(
        versions.has(id) && versions.get(id) === s.data.version,
        'Look up the current version before proposing changes',
        409,
      )
    }
  }
  const message: Message = {
    ...(!live && !profile && 'handoff' in result
      ? { handoff: result.handoff as Message['handoff'] }
      : {}),
    ...('usage' in result && result.usage ? { usage: result.usage as UsageRecord } : {}),
    prompt,
    at: Date.now(),
    provider: live ? 'OpenAI' : 'Local',
    ...(designing
      ? {
          designing: true,
          automation:
            draft?.automation ??
            (!live && 'automation' in result
              ? ruleSchema.optional().parse(result.automation)
              : undefined),
        }
      : {}),
    answer: (draft?.answer ?? result.answer).slice(0, 8000),
    tools,
    sources: [...sources.values()],
    status: plan.length ? 'proposed' : 'answered',
    plan,
  }
  return db.transaction(async (q) => {
    const current = await account(q, actor)
    check(permissions(current) === permissions(user), 'Permissions changed', 409)
    await specialist(q, current, t.specialist, true)
    await checkSources(q, current, [...t.messages, message])
    if (live) check(await agentEnabled(q), 'The administrator has paused OpenAI', 409)
    if (plan.length) {
      message.configuration = await configuration(q)
      const [before] = await q<{ n: string }>('SELECT COALESCE(max(seq),0) n FROM galactique_stream')
      // Generate the preview with the real policy and business validators. Sequences
      // may advance during preview. All records, events and jobs are rolled back.
      await q('SAVEPOINT proposal')
      await perform(q, actor, plan)
      const changed = await q<{ record: string; created: boolean }>(
        'SELECT record,min(revision)=1 AS created FROM galactique_stream WHERE seq>$1 GROUP BY record ORDER BY min(seq) LIMIT 251',
        [before.n],
      )
      check(changed.length <= 250, 'Plan affects too many records to review')
      if (changed.length) {
        const found = await dispatch(
          tx(q),
          actor,
          address('query?limit=250&ids=' + encodeURIComponent(changed.map((c) => c.record).join(','))),
          'GET',
          null,
        )
        const created = new Set(changed.filter((c) => c.created).map((c) => c.record))
        message.impact = found.rows.map((r: Item) => ({
          ...(created.has(r.id) ? {} : { id: r.id }),
          title: r.title,
          table: r.table,
          state: r.state,
          group: r.group,
          owner: r.owner,
          approval: r.approval,
          ...(r.table === 'request' && r.fields.Cost ? { cost: Number(r.fields.Cost) } : {}),
        }))
      }
      await q('ROLLBACK TO SAVEPOINT proposal')
      await q('RELEASE SAVEPOINT proposal')
    }
    return save(q, user, { ...t, context: focus, messages: [...t.messages, message] }, 'plan', actor)
  })
}
