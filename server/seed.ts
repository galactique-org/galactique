import { samples } from './examples.ts'
import { base } from '../shared/catalog.ts'
import { day, hour, people, closedStates, mayWork } from '../shared/model.ts'
import type { Item, Flow, Schema } from '../shared/model.ts'
import type { Query } from './storage.ts'
const examples: Record<string, string[]> = {
  incident: [
    'VPN connection dropping intermittently',
    'Unable to sign in to employee portal',
    'Email delivery delays for external recipients',
    'Slow response times on production API',
    'Print queue stuck on the third floor',
    'Conference room display unavailable',
    'Analytics dashboard fails to refresh',
    'SSO login loop on mobile',
    'Payroll export timed out',
    'Call routing outage',
    'Intermittent DNS resolution errors',
    'File sync stalled after update',
    'Reporting database unavailable',
    'Teams audio cuts out',
    'Cannot access shared project drive',
    'Wi-Fi unavailable in north wing',
    'Expense reports missing receipts',
    'Customer portal returns 503',
    'Desktop client fails to launch',
    'Missing group membership',
  ],
  change: [
    'Upgrade production database cluster',
    'Migrate internal DNS to new region',
    'Roll out endpoint protection update',
    'Rotate service credentials',
    'Increase capacity on order service',
    'Update firewall policy for office move',
    'Patch customer portal dependencies',
    'Deploy billing service v4.2',
  ],
  request: [
    'Software license for design team',
    'New laptop for engineering hire',
    'Access to finance reporting workspace',
    'Enroll mobile device',
    'Replace external display',
    'Remote access for vendor',
  ],
  problem: [
    'Recurring authentication failures',
    'High CPU on reporting cluster',
    'Intermittent order sync failure',
    'Slow transaction log backups',
  ],
  task: [
    'Review quarterly access list',
    'Document support handoff',
    'Update service ownership directory',
    'Validate disaster recovery plan',
    'Reconcile inventory exceptions',
    'Prepare on-call handover',
  ],
  case: [
    'Invoice total differs from estimate',
    'Add contacts to enterprise subscription',
    'Confirm delivery timeline',
    'Subscription renewal question',
    'Missing order confirmation',
    'Data export not received',
  ],
  work_order: [
    'Replace access point in Building B',
    'Service lobby kiosk',
    'Install conference room equipment',
  ],
  project: [
    'Customer portal redesign',
    'Consolidate regional data centers',
    'Employee experience refresh',
  ],
  hr_case: ['Benefits enrollment inquiry', 'Update payroll information', 'Parental leave documentation'],
  risk: ['Business continuity for payment processing', 'Third-party data retention review'],
  quote: ['Enterprise support renewal', 'Additional licenses for Northwind'],
  event: ['High latency on checkout service', 'Disk utilization above threshold'],
  workplace: ['Move design team to level 4', 'Replace standing desk controller'],
  purchase: ['New monitors for design studio', 'Network switches for Berlin office'],
  security: ['Review unusual account activity', 'Investigate suspicious email report'],
}
const articles = [
  [
    'Troubleshoot a remote VPN connection',
    'IT support',
    'Before you begin, confirm you have a working internet connection.\n\n1. Open the corporate VPN client and disconnect any active session.\n2. Select the gateway nearest to your location.\n3. Sign in with your work email and approve the prompt.\n\nIf the connection still drops, open an incident with the time and error message.',
  ],
  [
    'Request access to a shared drive',
    'IT support',
    'Ask the folder owner for the exact path. Include the path and whether you need read or edit access in a service request. Your manager will receive the approval.',
  ],
  [
    'Set up your new laptop',
    'Getting started',
    'Connect the charger and join a trusted network. Sign in with your work account and complete device enrollment. Use the service catalog for additional software.',
  ],
  [
    'Book a meeting room',
    'Facilities',
    'Open Reservations in People & workplace. Enter the room name, start and end time, and attendee count. Check in at the start of your meeting.',
  ],
  [
    'Submit a benefits question',
    'People',
    'Open an HR case and select Benefits. Add your question and the date of the qualifying event. Keep personal documents out of public comments.',
  ],
  [
    'Plan a production change',
    'Policy',
    'Identify the affected configuration item and owners. Document the test result, maintenance window and backout plan before requesting authorization.',
  ],
]
export async function seed(q: Query, withExamples: boolean) {
  if (
    !(
      await q(
        "INSERT INTO galactique_config VALUES ('installed','true') ON CONFLICT DO NOTHING RETURNING id",
      )
    ).length
  )
    return

  if (!withExamples) return
  const now = Date.now(),
    rows: Item[] = []
  let seed = 7644
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
  function make(s: Schema, title: string, age: number, opts: Partial<Item> = {}) {
    const created = now - age
    const priority = opts.priority || pick([1, 2, 2, 3, 3, 3, 3, 4, 4])
    const r: Item = {
      id: s.prefix + (1000001 + rows.length),
      table: s.key,
      title,
      description: '',
      state: s.states[0],
      priority,
      owner: pick([...people.slice(0, 6).map((p) => p.name), '', '']),
      group: s.group,
      requester: pick(people.slice(0, 14)).name,
      created,
      updated: created,
      version: 1,
      due: s.kind === 'task' ? created + [0, 4, 24, 72, 168][priority] * hour : 0,
      paused: 0,
      ended: 0,
      fields: {},
      parent: '',
      related: [],
      approval: '',
      resolution: '',
      ...opts,
    }
    if (r.owner && !people.some((p) => p.name === r.owner && mayWork(s, p)))
      r.owner = people.find((p) => p.group === s.group && mayWork(s, p))?.name || ''
    if (r.state === s.gate) r.approval = 'Pending'
    if (closedStates.includes(r.state)) r.ended = r.updated
    if (r.state === 'On hold') r.paused = r.updated
    rows.push(r)
    return r
  }
  const of = (key: string) => base.find((s) => s.key === key)!
  const data = (k: string, t: string, fields: Item['fields'], related: string[] = []) =>
    make(of(k), t, 60 * day, { fields, related, state: of(k).states[1], owner: 'Maya Chen' })
  const db = data('ci', 'orders-db-01', {
    Class: 'Database',
    Environment: 'Production',
    'Serial number': 'DB-001',
  })
  const app = data('ci', 'Checkout API', { Class: 'Application', Environment: 'Production' }, [db.id])
  const vpn = data('ci', 'VPN gateway – West', {
    Class: 'Network device',
    Environment: 'Production',
    'Serial number': 'GW-538',
  })
  data('service', 'Online ordering', { 'Root item': app.id, Tier: 'Critical' })
  const org = data('account', 'Northwind Labs', { Industry: 'Technology', Region: 'North America' })
  data('asset', 'MacBook Pro 14″', {
    'Serial number': 'LT-8824',
    Model: 'M4 Pro',
    Cost: '1999',
    Location: 'San Francisco',
  })
  data('license', 'Design team • Figma', {
    Publisher: 'Figma',
    'Purchased seats': '50',
    'Assigned seats': '43',
  })
  Object.assign(data('supplier', 'Alpine Electronics', { Contact: 'Grace Lee', Country: 'USA' }), {
    state: 'Active',
    approval: 'Approved',
  })
  for (const [title, Category, description] of articles)
    make(of('knowledge'), title, (10 + rand() * 30) * day, {
      description,
      state: 'Published',
      approval: 'Approved',
      fields: {
        Category,
        Audience: 'Everyone',
        Format:
          Category === 'IT support' ? 'Lesson' : Category === 'Policy' ? 'Announcement' : 'Reference',
      },
      owner: 'James Wilson',
    })
  const pool = [
    'incident',
    'incident',
    'incident',
    'incident',
    'change',
    'problem',
    'request',
    'task',
    'task',
    'case',
    'work_order',
    'hr_case',
    'event',
    'workplace',
    'purchase',
    'quote',
  ]
  for (let d = 68; d >= 0; d--) {
    const amount =
      d === 0 ? 0 : Math.floor(11 + 5 * rand() + 4 * Math.sin(d * 1.14) + 3 * Math.cos(d * 0.46))
    for (let j = 0; j < amount; j++) {
      const key = pick(pool),
        s = of(key),
        title = pick(examples[key])
      const age = (d + rand()) * day,
        created = now - age
      const duration = (1 + rand() ** 2 * 46) * hour
      if (age < duration + hour) continue
      const finish = created + duration
      const priority =
        duration < 5 * hour
          ? pick([1, 1, 2, 3])
          : duration < 28 * hour
            ? pick([2, 2, 3, 3, 4])
            : pick([2, 3, 3, 4])
      make(s, title, age, {
        priority,
        state: s.states.at(-1)!,
        ended: finish,
        updated: finish,
        approval: s.gate ? 'Approved' : '',
        resolution: 'Completed and confirmed with the requester.',
      })
    }
  }
  // Longer-running, already completed work populates historical backlogs.
  for (let i = 0; i < 95; i++) {
    const key = pick(['change', 'purchase', 'project', 'quote', 'problem', 'task'])
    const age = (4 + rand() * 62) * day,
      duration = (3 + rand() * 11) * day
    if (duration >= age) continue
    const end = now - age + duration
    make(of(key), pick(examples[key]), age, {
      state: of(key).states.at(-1)!,
      priority: 4,
      due: now - age + 14 * day,
      ended: end,
      updated: end,
      approval: of(key).gate ? 'Approved' : '',
      resolution: 'Reviewed and completed.',
    })
  }
  const top = [
    'incident',
    'request',
    'change',
    'case',
    'incident',
    'problem',
    'work_order',
    'task',
    'hr_case',
    'incident',
    'purchase',
    'security',
    'event',
    'quote',
    'project',
    'risk',
    'workplace',
  ]
  for (const key of new Set(top)) {
    const s = of(key)
    examples[key].forEach((title, i) => {
      const state =
        key === 'request'
          ? 'In fulfillment'
          : key === 'change' && i % 2 === 0
            ? 'Authorize'
            : key === 'incident' && i % 4 === 3
              ? 'On hold'
              : s.states[i % 3 === 0 ? 1 : 0]
      const fields: Item['fields'] = {}
      if (key === 'incident' && [0, 3, 9, 10, 12, 17].includes(i))
        fields['Configuration item'] = [0, 10].includes(i) ? vpn.id : i === 12 ? db.id : app.id
      if (key === 'case' || key === 'quote') fields.Account = org.id
      if (key === 'change')
        Object.assign(fields, {
          Type: 'Normal',
          Risk: 'Moderate',
          'Implementation plan': 'Apply the validated release during the maintenance window.',
          'Backout plan': 'Restore the previous deployment and verify service health.',
          Start: new Date(now + (i + 1) * day).toISOString().slice(0, 16),
          End: new Date(now + (i + 1) * day + hour).toISOString().slice(0, 16),
        })
      if (key === 'project') Object.assign(fields, { Budget: '85000', Spend: '42300' })
      if (key === 'risk') Object.assign(fields, { Likelihood: '3', Impact: '4' })
      if (key === 'quote' || key === 'purchase')
        Object.assign(fields, { Quantity: '10', 'Unit price': '120' })
      if (state === 'On hold') fields['Hold reason'] = 'Awaiting caller'
      const lead = top.indexOf(key)
      const age = (i === 0 ? 2 + lead * 4.3 : 24 + rand() * 680) * hour
      make(s, title, age, {
        state,
        fields,
        ...(age > 7 * day ? { due: now - age + 28 * day } : {}),
        updated:
          now -
          (i === 0
            ? [2, 8, 14, 21, 27, 32, 43, 52, 62, 69, 80, 90, 110, 115, 129, 135, 156][lead]
            : 180 + rand() * (Math.min(5600, age / 60000) - 180)) *
            60000,
        ...(i === 0
          ? {
              priority: [1, 3, 2, 2, 1, 3, 4, 3, 2, 1, 3, 2, 2, 3, 4, 3, 4][lead],
              owner: [
                'Maya Chen',
                'Alex Morgan',
                'James Wilson',
                '',
                '',
                'Priya Shah',
                'Daniel Kim',
                'Alex Morgan',
                'Owen Reed',
                '',
                'Zoe Brooks',
                'Leo Silva',
                'Maya Chen',
                'June Patel',
                'Anya Patel',
                'Leo Silva',
                'Ada Young',
              ][lead],
            }
          : {}),
        ...(key === 'incident' && i === 0
          ? {
              description:
                'Several people in the West region report that remote sessions disconnect every few minutes. The issue started after the morning gateway update.',
              group: 'Infrastructure',
              requester: 'Sam Taylor',
            }
          : {}),
      })
    })
  }
  const example = (table: string) => rows.find((a) => a.table === table && !a.ended)!
  const request = example('request')
  make(of('request_item'), 'Activate design tools', day, {
    state: 'In fulfillment',
    approval: 'Approved',
    parent: request.id,
  })
  const parentFor: Record<string, string> = {
    hr_task: 'journey',
    catalog_task: 'request_item',
    visit: 'work_order',
    project_task: 'project',
    story: 'epic',
    security_task: 'security',
  }
  for (const [index, [key, title, fields]] of samples(now).entries()) {
    const s = of(key)
    const team = people.find((p) => p.group === s.group && p.role !== 'employee')
    const parent = parentFor[key] ? example(parentFor[key]).id : ''
    for (const [name, value] of Object.entries(fields))
      if (value.startsWith('@')) fields[name] = example(value.slice(1)).id
    make(s, title, (12 + ((index * 71) % 350)) * hour, {
      ...(key === 'supplier_update'
        ? { supplierVersion: example('supplier').version, requester: 'Grace Lee' }
        : {}),
      owner: team?.name || '',
      parent,
      fields,
      state: s.kind === 'data' ? s.states[1] : s.states[0],
      due: s.kind === 'task' ? now + ((index % 9) + 1) * day : 0,
    })
  }
  for (const c of rows.filter((a) => !a.ended && a.table === 'purchase'))
    Object.assign(c.fields, { Supplier: example('supplier').id, Product: 'Studio equipment' })
  for (const c of rows.filter((a) => !a.ended && a.table === 'quote'))
    Object.assign(c.fields, { Product: 'Support subscription' })
  example('quote').parent = example('opportunity').id
  example('project').fields.Goal = example('goal').id
  for (const [i, name] of [
    'Laptop refresh',
    'Finance workspace access',
    'Mobile enrollment',
    'External display',
    'Vendor access',
  ].entries()) {
    make(of('request_item'), name, (5 + i) * hour, {
      parent: rows.filter((r) => r.table === 'request' && !r.ended)[i + 1].id,
    })
  }
  const versions: Item[] = []
  for (const r of rows) {
    if (r.table === 'incident' && r.ended) {
      const duration = r.ended - r.created
      for (const [i, state] of ['New', 'In progress', 'Resolved'].entries()) {
        versions.push({
          ...r,
          state,
          version: i + 1,
          ended: 0,
          resolution: i === 2 ? r.resolution : '',
          updated: Math.round(r.created + [0, 0.1, 0.87][i] * duration),
        })
      }
      r.version = 4
    }
    versions.push(r)
  }
  await q(
    "INSERT INTO galactique_records(id,doc) SELECT x->>'id',x FROM jsonb_array_elements($1::jsonb) x",
    [JSON.stringify(rows)],
  )
  await q(
    "INSERT INTO galactique_versions SELECT x->>'id',(x->>'version')::int,x FROM jsonb_array_elements($1::jsonb) x",
    [JSON.stringify(versions)],
  )
  for (const r of rows.filter((r) => !r.ended && of(r.table).kind === 'task')) {
    await q('INSERT INTO galactique_events(record,doc) VALUES ($1,$2)', [
      r.id,
      JSON.stringify({
        at: r.created,
        actor: r.requester,
        record: r.id,
        text: 'Created ' + r.id,
        kind: 'Created',
        internal: false,
      }),
    ])
  }
  const flow: Flow = {
    id: 'critical-routing',
    name: 'Route critical incidents',
    table: 'incident',
    when: 'created',
    condition: 'priority',
    equals: '1',
    actions: [
      { kind: 'route', value: 'Infrastructure' },
      { kind: 'notify', value: 'Critical incident requiring immediate attention.' },
    ],
    active: true,
  }
  await q('INSERT INTO galactique_config VALUES ($1,$2)', ['flow:' + flow.id, JSON.stringify(flow)])
}
