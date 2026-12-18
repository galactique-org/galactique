// Build the fictional Harbor demo or run a disposable rehearsal.
import { betaHints } from '../server/beta-hints.ts'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { migrateManaged, provision, bound } from '../server/directory.ts'
import { dispatch } from '../server/router.ts'
import { samples } from '../server/examples.ts'
import { base, catalog } from '../shared/catalog.ts'
import { day, hour, mayWork } from '../shared/model.ts'
import { duties } from '../shared/participation.ts'
import { historyExample, headerFor, fingerprint } from '../shared/staging.ts'

const id = () => crypto.randomUUID()
const name = (key) => (key === 'admin' ? key : 'demo.' + key)
const accounts = [
  // Handle, group, responsibilities, role, extra models.
  ['sam', 'Operations', '', 'employee', ''],
  ['morgan', 'Operations', '', 'employee', ''],
  ['inez', 'Operations', '', 'employee', ''],
  ['max', 'Operations', '', 'employee', ''],
  ['noah', 'Customer Care', '', 'employee', ''],
  ['james', 'Service Desk', 'service_desk fulfillment', 'agent', ''],
  ['priya', 'Business Apps', 'service_desk fulfillment operations', 'agent', ''],
  ['maya', 'Infrastructure', 'service_desk fulfillment operations', 'approver', ''],
  ['nina', 'Customer Care', 'customer_support', 'agent', ''],
  ['taylor', 'People Ops', 'people_ops workplace', 'agent', ''],
  ['owen', 'People Ops', 'people_ops workplace', 'approver', ''],
  ['ada', 'Operations', 'industry sustainability facility_services', 'agent', 'public'],
  ['ellis', 'Operations', 'assets', 'agent', ''],
  ['harper', 'Field Services', 'dispatcher warranty', 'agent', ''],
  ['kai', 'Field Services', 'technician', 'agent', ''],
  ['robin', 'Finance', 'buyer', 'agent', ''],
  ['sasha', 'Finance', 'payables disputes', 'agent', ''],
  ['zoe', 'Finance', 'buyer payables disputes', 'approver', ''],
  ['leo', 'Security', 'security', 'agent', ''],
  ['chris', 'Security', 'compliance', 'agent', ''],
  ['bea', 'Security', 'compliance security', 'approver', ''],
  ['eli', 'Legal', 'counsel', 'agent', ''],
  ['alexis', 'Business Apps', 'portfolio', 'agent', ''],
  ['riley', 'Engineering', 'delivery', 'developer', 'task incident workplace'],
  ['jordan', 'Sales', 'sales', 'agent', 'task'],
  ['june', 'Sales', 'sales', 'agent', 'task'],
  ['ruth', 'Sales', 'sales', 'approver', ''],
  ['cam', 'Northwind Labs', '', 'external', ''],
  ['avery', 'Northwind Labs', '', 'external', ''],
  ['jules', 'Personal', '', 'external', ''],
  ['grace', 'Alpine Electronics', '', 'external', ''],
]
function roster(org = {}) {
  const profiles = {
    cam: { kind: 'contact', purchasing: true, organization: org.account },
    avery: { kind: 'customer_admin', organization: org.account },
    jules: { kind: 'consumer' },
    grace: { kind: 'supplier', organization: org.supplier },
  }
  return accounts.map(([key, group, grants, role, models]) => ({
    account: name(key),
    role,
    group,
    hint: betaHints[name(key)],
    host: role === 'external' || ['sam', 'morgan'].includes(key),
    ...(grants && { duties: grants.split(' ') }),
    ...(models && { models: models.split(' ') }),
    ...(profiles[key] && { external: profiles[key] }),
    ...(key === 'morgan' && {
      delegations: [{ person: name('sam'), services: ['catalog', 'incident', 'workplace', 'hr'] }],
    }),
  }))
}
const schemas = Object.fromEntries(base.map((s) => [s.key, s]))
const marker = 'demo:harbor-v1'
const ref = ({ id, version }) => ({ id, version })
const today = new Date().toISOString().slice(0, 10)
const date = (days = 0) => new Date(Date.parse(today) + day * days).toISOString().slice(0, 10)
const at = (n, h) => date(n) + 'T' + String(h).padStart(2, '0') + ':00'
const month = today.slice(0, 7)
const prior = new Date(Date.parse(month + '-01') - day).toISOString().slice(0, 7)
const stamp = (hours) => new Date(Date.now() + hours * hour).toISOString().slice(0, 16)
const b64 = (data) => Buffer.from(data).toString('base64')
const personnel = roster()
const owners = Object.fromEntries(
  base.map((s) => [
    s.key,
    personnel.find((p) => p.role !== 'approver' && mayWork(s, { ...p, managed: true }))?.account,
  ]),
)
assert.ok(Object.values(owners).every(Boolean))
assert.deepEqual(new Set(personnel.flatMap((p) => p.duties || [])), new Set(Object.keys(duties)))
async function seed(db, binding, phase) {
  return db.transaction(async (q) => {
    await bound(q, binding)
    if (phase === 'status') {
      const [complete] = await q('SELECT 1 FROM galactique_config WHERE id=$1', [marker + ':staff'])
      return { complete: !!complete }
    }
    const [done] = await q('SELECT doc FROM galactique_config WHERE id=$1', [marker + ':' + phase])
    if (done) return done.doc
    const [initial] = await q('SELECT doc FROM galactique_config WHERE id=$1', [marker + ':organizations'])
    const org = initial?.doc
    const principals = await q(
      'SELECT account,subject,role,team,models,profile FROM galactique_principals WHERE active',
    )
    const members = Object.fromEntries(principals.map((p) => [p.account, p]))
    assert.equal(members.admin?.role, 'admin')
    for (const { account, role, group, duties, models, external, delegations, host } of roster(org)) {
      if (host && !org) continue
      const p = members[account]
      assert.equal(p?.role, role, account)
      assert.equal(p.team, group)
      assert.deepEqual(p.profile.duties, duties)
      assert.deepEqual(p.models || undefined, models)
      assert.deepEqual(p.profile.external, external)
      assert.deepEqual(p.profile.delegations, delegations)
    }
    const wallTime = Date.now
    // Keep the audit timestamp at real import time even for fictional historical work.
    const local = {
      transaction: (fn) =>
        fn((sql, args) =>
          q(
            sql,
            sql.startsWith('INSERT INTO galactique_audit(at_ms,request,actor,verb,route')
              ? [wallTime(), ...args.slice(1)]
              : args,
          ),
        ),
      close: async () => {},
    }
    const call = async (who, path, body, method = body ? 'POST' : 'GET') => {
      const account = who.startsWith('demo.') ? who : name(who)
      try {
        return await dispatch(
          local,
          { ...binding, subject: members[account].subject, request: 'demo-v1-' + id() },
          new URL('/api/' + path, 'https://demo.invalid'),
          method,
          body,
        )
      } catch (e) {
        console.error(
          'Scenario step',
          account,
          path,
          body?.title || body?.kind || '',
          body?.action || body?.to || body?.decision || '',
        )
        throw e
      }
    }
    const create = (key, title, fields = {}, extra = {}, actor = 'admin') =>
      call(actor, 'records/' + key, { title, fields, owner: owners[key], ...extra })
    const read = (key) => call('admin', 'records/' + key)
    const change = (r, body, actor = 'admin') =>
      call(actor, 'records/' + r.id, { version: r.version, ...body }, 'PATCH')
    const advance = async (r, states, actor = 'admin', reviewer = 'zoe') => {
      for (const to of states) {
        r = await change(
          r,
          r.approval === 'Pending' ? { decision: 'Approved' } : { to },
          r.approval === 'Pending' ? reviewer : actor,
        )
        assert.equal(r.state, to)
      }
      return r
    }
    const child = async (parent, table) => {
      const [r] = await q('SELECT doc FROM galactique_records WHERE parent_id=$1 AND entity=$2 ORDER BY id', [
        parent.id,
        table,
      ])
      return r.doc
    }
    const save = async (result) => {
      await q('INSERT INTO galactique_config VALUES ($1,$2)', [marker + ':' + phase, JSON.stringify(result)])
      return result
    }
    if (phase === 'staff') {
      const [scenario] = await q('SELECT doc FROM galactique_config WHERE id=$1', [marker + ':records'])
      assert.equal(scenario?.doc.today, today, 'This follow-up belongs to the initial import only')
      await teamCoverage(q, call)
      return save(await verify(q))
    }
    const [{ n }] = await q('SELECT count(*)::int n FROM galactique_records')
    assert.equal(
      n,
      org ? 2 : 0,
      'This one-time scenario requires an empty beta or its own organization records',
    )
    assert.equal(
      (
        await q(
          "SELECT 1 FROM galactique_config WHERE id LIKE 'flow:%' UNION ALL SELECT 1 FROM galactique_company_cases UNION ALL SELECT 1 FROM galactique_books UNION ALL SELECT 1 FROM galactique_positions UNION ALL SELECT 1 FROM galactique_stage UNION ALL SELECT 1 FROM galactique_feeds LIMIT 1",
        )
      ).length,
      0,
    )
    if (phase === 'organizations') {
      const a = await advance(
        await create(
          'account',
          'Northwind Labs',
          {
            Industry: 'Technology',
            Region: 'Pacific Northwest',
            Contact: 'Cameron Blake',
            Email: 'cam@example.org',
          },
          { owner: name('june') },
          'june',
        ),
        ['Active'],
        'june',
      )
      const s = await advance(
        await create(
          'supplier',
          'Alpine Electronics',
          {
            Contact: 'Grace Lee',
            Country: 'USA',
            Category: 'Office equipment',
            Email: 'grace@example.org',
          },
          {},
          'robin',
        ),
        ['Review', 'Active'],
        'robin',
        'zoe',
      )
      return save({ account: a.id, supplier: s.id })
    }
    assert.equal(phase, 'records')
    const records = { account: await read(org.account), supplier: await read(org.supplier) }
    assert.equal(records.account.state, 'Active')
    assert.equal(records.supplier.state, 'Active')
    const ctx = { q, call, create, read, change, advance, child, records }
    await service(ctx)
    await journeys(ctx)
    await library(ctx)
    await enterprise(ctx)
    await extras(ctx)
    await moreQueues(ctx)
    await studio(ctx)
    const { agent } = await import('../server/agent.ts')
    for (const [who, prompt] of [
      ['sam', 'Show my leave balance'],
      ['james', 'What should I work on today?'],
      ['jordan', 'Show sales forecast ' + month],
      ['maya', 'Review my transfer approvals'],
      ['zoe', 'Show trial balance for WEST'],
      ['ada', 'Show my company work'],
    ]) {
      const actor = { ...binding, subject: members[name(who)].subject, request: 'demo-v1-' + id() }
      const reply = await agent(local, actor, new URL('https://demo.invalid/api/agent'), 'POST', {
        prompt,
        local: true,
      })
      assert.equal(reply.messages[0].provider, 'Local')
    }
    return save(await verify(q))
  })
}

async function verify(q) {
  const types = await q('SELECT distinct entity FROM galactique_records')
  assert.deepEqual(new Set(types.map((x) => x.entity)), new Set(Object.keys(schemas)))
  assert.equal(
    (
      await q(
        `SELECT 1 FROM galactique_records r LEFT JOIN galactique_versions v ON v.record=r.id AND v.version=r.version WHERE v.doc IS DISTINCT FROM r.doc LIMIT 1`,
      )
    ).length,
    0,
  )
  assert.equal(
    (
      await q(
        'SELECT 1 FROM galactique_edges e LEFT JOIN galactique_records r ON r.id=e.target WHERE r.id IS NULL LIMIT 1',
      )
    ).length,
    0,
  )
  const [summary] = await q(`SELECT count(*)::int records,count(distinct entity)::int models,
    count(*) filter(where ended=0)::int open,count(*) filter(where doc->>'approval'='Pending')::int approvals,
    (select count(*)::int from galactique_company_cases) cases,(select count(distinct kind)::int from galactique_company_cases) workflows,
    (select count(*)::int from galactique_versions) versions,(select count(*)::int from galactique_journals) journals,
    (select count(*)::int from galactique_workers) workers,(select count(*)::int from galactique_shifts) shifts,(select count(*)::int from galactique_timecards) cards,(select count(*)::int from galactique_events) events FROM galactique_records`)
  assert.equal(summary.workflows, 18)
  return { today, ...summary }
}

async function run() {
  const phase = process.argv[2]
  if (phase === 'roster') return console.log(JSON.stringify(personnel))
  const publish = phase === 'public'
  assert.ok(!phase || publish, 'Expected public, roster or no arguments')
  const { restricted } = await import('../tests/restricted.ts')
  // Always generate public data from a new, memory-only database. This path
  // cannot accept a dump, a connection string or a workspace credential.
  const { PGlite } = await import('@electric-sql/pglite')
  const db = new PGlite()
  const root = {
    close: () => db.close(),
    transaction: (fn) =>
      db.transaction((tx) => fn(async (sql, args) => (await tx.query(sql, args)).rows)),
  }
  const binding = { tenant: 'rehearsal', issuer: 'demo.invalid', audience: 'demo' }
  try {
    await migrateManaged(root, binding)
    const profiles = [{ account: 'admin', role: 'admin', group: 'Operations', subject: 'admin' }]
    const add = async (host, org) => {
      for (const { hint, host: server, ...profile } of roster(org)) {
        if (host === server) profiles.push({ ...profile, subject: profile.account })
      }
      await provision(root, binding, profiles)
    }
    await add(false)
    const runtime = publish ? root : await restricted(root)
    assert.deepEqual(await seed(runtime, binding, 'status'), { complete: false })
    const org = await seed(runtime, binding, 'organizations')
    await add(true, org)
    const summary = await seed(runtime, binding, 'records')
    assert.deepEqual(await seed(runtime, binding, 'records'), summary)
    const complete = await seed(runtime, binding, 'staff')
    assert.deepEqual(await seed(runtime, binding, 'staff'), complete)
    assert.deepEqual(await seed(runtime, binding, 'status'), { complete: true })
    if (publish) {
      for (const table of ['galactique_logins', 'galactique_sessions', 'galactique_recovery', 'galactique_impersonations']) {
        assert.equal((await db.query('SELECT 1 FROM ' + table)).rows.length, 0)
      }
      assert.equal(complete.records, 460)
      assert.equal(personnel.length, 31)
      const snapshot = await db.dumpDataDir('none')
      await writeFile('dist/harbor.tar', new Uint8Array(await snapshot.arrayBuffer()))
    }
    console.log('Verified rehearsal and repeat run', complete)
  } finally {
    await root.close()
  }
}

async function service({ call, create, change, advance, records: r, child }) {
  const db = await advance(
    await create('ci', 'orders-db-west', {
      Class: 'Database',
      Environment: 'Production',
      'Serial number': 'NW-DB-07',
    }),
    ['Operational'],
  )
  r.ci = await advance(
    await create(
      'ci',
      'Checkout API',
      { Class: 'Application', Environment: 'Production', 'Support contact': name('priya') },
      { related: [db.id] },
    ),
    ['Operational'],
  )
  r.service = await advance(
    await create('service', 'Online ordering', {
      'Root item': r.ci.id,
      Tier: 'Critical',
      'Service owner': name('priya'),
      'Availability target (%)': '99.95',
    }),
    ['Active'],
  )
  const gateway = await advance(
    await create('ci', 'West office gateway', {
      Class: 'Network device',
      Environment: 'Production',
      Location: 'Seattle',
      'Serial number': 'NW-GW-02',
    }),
    ['Operational'],
  )
  await advance(
    await create('service', 'Remote access', {
      'Root item': gateway.id,
      Tier: 'Core',
      'Service owner': name('james'),
      'Availability target (%)': '99.9',
    }),
    ['Active'],
  )
  const incidents = [
    ['Network', 'VPN drops during a call', 'Switched to the nearby gateway and completed a test call.'],
    [
      'Software',
      'Order export is missing a column',
      'Restored the saved report layout and checked the exported totals.',
    ],
    [
      'Hardware',
      'Label printer feeds blank stock',
      'Recalibrated the tray and verified three shipping labels.',
    ],
    [
      'Access',
      'New starter cannot open the shared drive',
      'The folder owner confirmed the request and the new starter tested access.',
    ],
    [
      'Software',
      'Checkout total does not refresh',
      'Cleared the outdated cart view and verified the total with the caller.',
    ],
    [
      'Hardware',
      'Conference display loses its picture',
      'Replaced the adapter and ran a presentation from the guest laptop.',
    ],
    ['Database', 'Sales report arrives late', 'Rescheduled the report after the warehouse refresh.'],
    [
      'Network',
      'Warehouse scanner loses connection',
      'Changed the scanner network profile and confirmed a full stock count.',
    ],
  ]
  // Simulate elapsed service times only in this standalone import process.
  const real = Date.now,
    now = real()
  try {
    for (let i = 0; i < 156; i++) {
      const [category, title, solution] = incidents[(i * 5 + Math.floor(i / 9)) % incidents.length]
      const requester = ['sam', 'morgan', 'jordan', 'inez', 'noah', 'ada', 'june', 'max', 'admin'][i % 9]
      const owner = i % 3 ? 'james' : 'priya'
      const duration = (1 + ((i * 17) % 37)) * hour
      const end = now - ((155 - i) * 10 + 1 + ((i * 7) % 9)) * hour
      let clock = end - duration
      Date.now = () => clock
      const task = i % 5 === 0
      let item = await create(
        task ? 'task' : 'incident',
        task
          ? [
              'Check spare device inventory',
              'Review shift handover notes',
              'Update the support rota',
              'Reconcile equipment returns',
            ][i % 4]
          : title,
        task
          ? { 'Effort (hours)': String(1 + (i % 6)) }
          : {
              Category: category,
              'Configuration item':
                category === 'Network' ? gateway.id : category === 'Software' ? r.ci.id : '',
            },
        {
          requester: name(requester),
          owner: name(owner),
          priority: [1, 2, 3, 3, 4, 2, 3][i % 7],
          description:
            'Reported by the ' +
            ['Seattle', 'Portland', 'Boston', 'Denver', 'Austin'][i % 5] +
            ' team during the ' +
            ['morning', 'evening', 'afternoon'][i % 3] +
            ' shift.',
        },
        owner,
      )
      clock += Math.floor(duration / 9)
      item = await change(item, { to: 'In progress' }, owner)
      if (!task) {
        clock = end - 600000
        item = await change(item, { to: 'Resolved', note: solution }, owner)
      }
      clock = end
      item = await change(item, { to: task ? 'Completed' : 'Closed' }, owner)
      if (!task && i % 3 && requester !== 'admin')
        await call(requester, 'service-feedback', {
          ...ref(item),
          score: [5, 4, 5, 3, 2, 4, 5][i % 7],
          topic: ['Speed', 'Communication', 'Ease of use', 'Quality of resolution'][i % 4],
        })
    }
    for (const [age, title, owner, priority] of [
      [125, 'Checkout receipts are delayed', 'priya', 2],
      [45, 'VPN sessions drop every ten minutes', 'admin', 2],
      [9, 'Order screen freezes after payment', '', 1],
      [83, 'Printer queue stuck at the west dock', 'james', 3],
    ]) {
      Date.now = () => now - age * hour
      const item = await create(
        'incident',
        title,
        {
          Category: age === 45 ? 'Network' : 'Software',
          'Configuration item': age === 45 ? gateway.id : r.ci.id,
        },
        {
          priority,
          owner: owner ? name(owner) : '',
          requester: name('sam'),
          description:
            'The west office reported this at shift change. Please confirm a fix with the shipping desk.',
        },
        'james',
      )
      if (owner)
        await change(
          item,
          {
            to: 'In progress',
            note: 'Reproduced at the Seattle desk. Comparing with a working session.',
          },
          'james',
        )
    }
  } finally {
    Date.now = real
  }
  r.problem = await advance(
    await create(
      'problem',
      'Checkout confirmations lag at peak volume',
      {
        'Configuration item': r.ci.id,
        Workaround: 'Use order history to confirm the purchase before trying again.',
        'Known error': 'Yes',
        'Root cause': 'The notification queue waits for the hourly export.',
      },
      { owner: name('priya'), priority: 2 },
      'priya',
    ),
    ['Assess', 'Root cause analysis'],
    'priya',
  )
  for (const [i, title] of [
    'Move order exports outside the checkout peak',
    'Replace the west office uplink',
    'Increase reporting capacity',
    'Update the checkout receipt template',
  ].entries()) {
    const c = await create(
      'change',
      title,
      {
        Type: 'Normal',
        Risk: i ? 'Moderate' : 'High',
        'Configuration item': [r.ci, gateway, db, r.ci][i].id,
        Start: at(i + 2, 16),
        End: at(i + 2, 18),
        'Implementation plan': 'Run the staging checklist, switch one site and verify the order count.',
        'Backout plan': 'Restore the previous configuration and compare pending orders.',
      },
      { related: i ? [] : [r.problem.id], priority: i ? 3 : 2 },
      'james',
    )
    await advance(c, ['Assess', 'Authorize', 'Scheduled'].slice(0, [2, 3, 1, 2][i]), 'james', 'maya')
  }
  for (const [i, who] of ['sam', 'sam', 'sam', 'noah', 'morgan', 'admin'].entries()) {
    let a = await call(who, 'records/incident', {
      title: [
        'Unable to open the travel portal',
        'USB display does not wake',
        'Phone cannot join office Wi-Fi',
        'Laptop keyboard repeats letters',
        'Meeting invite missing',
        'Expense export appears blank',
      ][i],
      fields: { Category: ['Access', 'Hardware', 'Network', 'Hardware', 'Software', 'Software'][i] },
      description: 'I can reproduce this on my work laptop. Please follow up here.',
      ...(i === 4 ? { requester: name('sam') } : {}),
    })
    if (i === 2) continue
    a = await change(a, { patch: { owner: name('james') } }, 'james')
    a = await change(a, { to: 'In progress' }, 'james')
    if (i === 0 || i === 5)
      await change(
        a,
        {
          to: 'On hold',
          note: 'Can you send the time and the browser you used so I can match the request?',
        },
        'james',
      )
    if (i === 1)
      await change(
        a,
        {
          to: 'Resolved',
          note: 'The dock was replaced. Please wake the screen after five minutes of sleep and confirm.',
        },
        'james',
      )
    if (i === 3)
      await call(who, 'records/' + a.id + '/files', {
        name: 'keyboard-check.txt',
        data: b64('Demo test notes\nRepeated keys on the built-in keyboard only.'),
      })
  }
  for (const [i, product] of catalog.entries()) {
    const who = ['morgan', 'sam', 'noah', 'admin', 'inez', 'jordan', 'max', 'sam', 'june'][i]
    const order = await call(who, 'orders', {
      name: product.name,
      quantity: 1,
      option: product.options[1] || 'Dock operations',
      details: [
        'For the new support rotation in Seattle.',
        'Needed to annotate the warehouse plans.',
        'Working off-site at the end of the month.',
        'Please deliver to the dispatch desk.',
        'Share delivery exceptions with the team.',
        'First week at the new office.',
        'Needed for the on-call rotation.',
        'Please review the standing desk setup.',
        'Shared planning for the winter rollout.',
      ][i],
      ...(i === 0 ? { requestedFor: name('sam') } : {}),
    })
    const line = await child(order, 'request_item')
    if (i === 6)
      await change(
        line,
        { decision: 'Rejected', note: 'A spare handset is available from the desk.' },
        'maya',
      )
    if (![1, 2, 7, 8].includes(i)) continue
    await change(line, { decision: 'Approved' }, 'maya')
    const task = await child(line, 'catalog_task')
    const active = await change(
      await change(task, { patch: { owner: name('priya') } }, 'priya'),
      { to: 'In progress' },
      'priya',
    )
    if (i === 7 || i === 8)
      await change(
        active,
        { to: 'Completed', note: 'Delivered and confirmed by the requester.' },
        'priya',
      )
  }
  for (const [i, holder] of ['sam', 'admin', 'noah', 'jordan', 'morgan'].entries()) {
    const device = await advance(
      await create(
        'asset',
        [
          'Seattle support laptop',
          'Dispatch workstation',
          'Field tablet',
          'Sales demo laptop',
          'Training display',
        ][i],
        {
          Model: ['Air 13', 'Desk Pro', 'Pad Mini', 'Notebook 14', 'View 27'][i],
          Cost: '1300',
          'Serial number': 'HBR-220' + i,
          Location: 'Seattle',
          'Assigned to': name(holder),
          'Warranty end': date(16 + 40 * i),
          Purchased: date(-125),
        },
      ),
      ['In stock', 'In use'],
    )
    if (!i) r.asset = device
    const check = await call('ellis', 'equipment', { ...ref(device), action: 'request' })
    if (i >= 2)
      await call(holder, 'equipment', { ...ref(check), action: i === 2 ? 'missing' : 'confirm' })
  }
  for (const [title, seats, assigned, renew] of [
    ['Design studio', 50, 54, 12],
    ['Support desk', 80, 67, 42],
    ['Meeting rooms', 14, 9, 7],
  ])
    await advance(
      await create('license', title, {
        Publisher: 'Northwind software',
        'Purchased seats': String(seats),
        'Assigned seats': String(assigned),
        Renews: date(renew),
        Cost: '3600',
      }),
      ['Active'],
    )
  for (const [i, who] of ['sam', 'cam', 'jules', 'admin'].entries()) {
    const { id: key } = await call(who, 'support', {
      title: [
        'Badge reader offline',
        'Missing team invitations',
        'Pair a display',
        'Report permissions',
      ][i],
      message: [
        'The lobby reader is showing a red light. Is the side entrance open?',
        'Two teammates are missing their invitations.',
        'Can you help me pair the new display?',
        'Can someone check access to the weekly report?',
      ][i],
    })
    if (!i) continue
    const path = 'support/' + key
    const chat = async (actor, action, extra = {}) =>
      call(actor, path, { version: (await call(actor, path)).version, action, ...extra })
    const responder = i === 3 ? 'james' : 'nina'
    await chat(responder, 'claim')
    await chat(responder, 'send', {
      message: [
        '',
        'Which team should they join?',
        'Select Add device on the home screen and choose Display.',
        'Which reporting period are you looking at?',
      ][i],
    })
    if (i === 2) {
      await chat(who, 'send', { message: 'That worked, thanks!' })
      await chat(who, 'end')
      await chat(who, 'rate', { score: 5 })
    }
  }
}

async function journeys({ call, create, read, change, advance, records: r, child }) {
  for (const [who, title, stage, reply] of [
    [
      'cam',
      'Invitation link expired',
      'Awaiting customer',
      'Which team and office should the invitation cover?',
    ],
    [
      'cam',
      'Missing invoice export',
      'Solution proposed',
      'We rebuilt the December export. Please check the totals in Billing.',
    ],
    [
      'avery',
      'Update our billing contact',
      'Open',
      'We are checking the details with your account manager.',
    ],
    [
      'jules',
      'Replacement home hub will not pair',
      'Solution proposed',
      'Select Remove old hub, then choose Pair new hub and confirm the display code.',
    ],
    ['jules', 'Shipping address correction', 'Awaiting customer', 'Which delivery window works best?'],
    [
      'cam',
      'Incorrect number of seats',
      'Closed',
      'The duplicate seat was removed and your total is now ten.',
    ],
  ]) {
    let c = await call(who, 'records/case', {
      title,
      fields: { Product: who === 'jules' ? 'Home hub' : 'Cloud Suite' },
      description: 'Please help with this before our next delivery.',
    })
    c = await change(c, { patch: { owner: name('nina') } }, 'nina')
    c = await change(c, { to: 'Open' }, 'nina')
    c = await change(
      c,
      {
        note: reply,
        ...(stage === 'Open' ? {} : { to: stage === 'Closed' ? 'Solution proposed' : stage }),
      },
      'nina',
    )
    if (stage === 'Closed')
      await change(c, { participate: 'accept', note: 'Confirmed, thank you.' }, who)
    if (!r.case) r.case = c
  }
  for (const [i, product] of [
    'Support renewal',
    'Cloud Suite',
    'Warehouse training',
    'Branch rollout',
  ].entries()) {
    const seller = i % 2 ? 'june' : 'jordan'
    const deal = await advance(
      await create(
        'opportunity',
        product + ' for Northwind',
        {
          Account: r.account.id,
          Amount: '300',
          'Probability (%)': String(80 - i * 10),
          'Close date': today,
        },
        { owner: name(seller) },
        seller,
      ),
      ['Qualification', 'Proposal'],
      seller,
    )
    const quote = await advance(
      await create(
        'quote',
        product,
        {
          Account: r.account.id,
          Product: product,
          Quantity: '10',
          'Unit price': '30',
          Expires: date(30),
        },
        { parent: deal.id, requester: name('cam'), owner: name(seller) },
        seller,
      ),
      i === 2 ? ['Review'] : ['Review', 'Approved', 'Sent'],
      seller,
      'ruth',
    )
    if (i === 1) {
      await change(quote, { participate: 'acceptQuote' }, 'cam')
      r.order = await create(
        'order',
        'Northwind · ten seats for three months',
        { 'Delivery date': date(2) },
        { parent: quote.id, owner: name('june') },
        'june',
      )
    }
    if (i === 3)
      await change(
        quote,
        { participate: 'declineQuote', note: 'Please quote the east branch separately.' },
        'cam',
      )
  }
  for (const [i, product] of [
    'Laptop stand',
    'Wireless keyboard',
    'Label printer',
    'Packing carton',
    'Portable scanner',
    'Display cable',
  ].entries()) {
    let po = await advance(
      await create(
        'purchase',
        'Seattle · ' + product,
        {
          Supplier: r.supplier.id,
          Product: product,
          Quantity: '10',
          'Unit price': i === 3 ? '5' : '30',
          'Delivery date': date(i + 1),
        },
        {},
        'robin',
      ),
      i === 5 ? ['Review'] : ['Review', 'Ordered'],
      'robin',
      'zoe',
    )
    if (i === 0 || i === 5) continue
    if (i === 3) {
      r.partial = po
      r.carton = await advance(
        await create('stock', 'Packing supplies', {
          Location: 'Dock 4',
          Product: product,
          'On hand': '0',
          'Reorder point': '5',
        }),
        ['Active'],
      )
      continue
    }
    await change(po, { participate: 'acknowledge', note: 'Ten units dispatched in one box.' }, 'grace')
    po = await change(await read(po.id), { to: 'Received' }, 'robin')
    if (i === 1) continue
    await change(po, { participate: 'invoice', reference: 'ALP-DEC-10' + i }, 'grace')
    const invoice = await read((await read(po.id)).invoice)
    const matched = await advance(invoice, ['Matching', 'Review'], 'sasha')
    if (i === 2) r.paid = await change(matched, { decision: 'Approved' }, 'zoe')
  }
  await call('grace', 'records/supplier_update', {
    title: 'Use the shared delivery inbox',
    fields: { Contact: 'Grace Lee', Email: 'shipping@example.org' },
  })
  for (const [i, title] of [
    'Restore lobby display',
    'Investigate a printer jam',
    'Inspect meeting room audio',
    'Install a visitor kiosk',
  ].entries()) {
    const fields = {
      Location: ['North lobby', 'Dock 4', 'Juniper', 'Ground floor'][i],
      Start: at(i + 1, 10),
      End: at(i + 1, 12),
    }
    const job = await advance(
      await create(
        'work_order',
        title,
        { ...fields, 'Required skills': 'Site equipment' },
        { requester: name('sam') },
        'harper',
      ),
      i === 3 ? ['Ready'] : ['Ready', 'Dispatched'],
      'harper',
    )
    let v = await create(
      'visit',
      title + ' · site visit',
      fields,
      { parent: job.id, owner: i === 3 ? '' : name('kai'), requester: name('sam') },
      'harper',
    )
    if (i === 3) continue
    v = await change(v, { to: 'Assigned' }, 'harper')
    if (i > 0) v = await change(v, { participate: 'travel' }, 'kai')
    if (i > 1) await change(v, { participate: 'arrive' }, 'kai')
  }
  for (const [i, who] of ['sam', 'morgan', 'admin', 'noah'].entries()) {
    const c = await call(who, 'records/hr_case', {
      title: [
        'Confirm enrollment window',
        'Training plan for Sam',
        'Time off balance question',
        'Orientation dates',
      ][i],
      fields: {
        Service: ['Benefits', 'Learning', 'Time off', 'Learning'][i],
        Employee: name(i === 1 ? 'sam' : who),
        'Effective date': date(5),
      },
    })
    let update = await change(c, { patch: { owner: name('taylor') } }, 'taylor')
    if (i !== 3) update = await change(update, { to: 'Work in progress' }, 'taylor')
    if (!i)
      await change(
        update,
        { to: 'Awaiting information', note: 'What date should the new coverage start?' },
        'taylor',
      )
    await call(who, 'records/workplace', {
      title: [
        'Adjust the standing desk',
        'Move monitors for Sam',
        'Badge for the west entrance',
        'Repair a desk lamp',
      ][i],
      requester: name(i === 1 ? 'sam' : who),
      fields: {
        Site: 'Seattle',
        Space: 'Desk ' + (221 + i),
        Type: i === 1 ? 'Move' : i === 2 ? 'Access' : 'Repair',
        'Requested date': date(i + 1),
      },
    })
    await call(who, 'records/reservation', {
      title: ['Shift kickoff', 'Operations review', 'Budget discussion', 'Peer coaching'][i],
      fields: {
        Space: ['Cedar', 'Juniper', 'Maple', 'Aspen'][i],
        Start: at(1, 10 + i),
        End: at(1, 11 + i),
        Attendees: String(i + 2),
      },
    })
  }
  for (const [event, person] of [
    ['Transfer', 'jordan'],
    ['Offboarding', 'max'],
  ]) {
    const j = await create(
      'journey',
      event + ' · ' + name(person),
      {
        Employee: name(person),
        Event: event,
        Start: date(8),
        Location: 'Seattle',
        Manager: name('owen'),
      },
      { requester: name(person) },
      'taylor',
    )
    await change(j, { to: 'In progress' }, 'taylor')
    await change(await child(j, 'hr_task'), { to: 'In progress' }, 'taylor')
  }
  for (const [i, topic] of [
    'Confirm rollout dates with Northwind',
    'Check the support handoff',
    'Review delivery exceptions',
    'Prepare the next service report',
    'Compare staffing proposals',
    'Publish the change summary',
  ].entries()) {
    const owner = ['jordan', 'admin', '', 'james', 'admin', 'riley'][i]
    const task = await create(
      'task',
      topic,
      { 'Due date': date(1 + i), 'Effort (hours)': '2' },
      { owner: owner ? name(owner) : '', priority: (i % 3) + 2, requester: name('maya') },
      'james',
    )
    if (i % 2)
      await change(task, { to: 'In progress', note: 'First draft is ready for review.' }, 'james')
  }
}

async function library({ call, create, change, advance, records: r }) {
  const entries = new Map(samples(Date.now()).map(([key, ...row]) => [key, row]))
  const titles = {
    dispute: 'Duplicate card charge at West Pavilion',
    dispute_appeal: 'Second receipt for the pavilion charge',
    ai_review: 'Evaluate assisted routing for customer support',
    regulation: 'Update retention for the order archive',
    care: 'Turn over room 302 at West Pavilion',
    manufacturing: 'Oak Distribution · display panel replacement',
    ot: 'Building D · annual packing line service',
    retail: 'Pearl District · replace shelf labels',
    exposure: 'Check the checkout service against bulletin QA-42',
    telecom: 'Activate the Seattle branch circuit',
  }
  const extras = {
    risk: [
      'Order processing continuity',
      { Entity: 'Checkout', Category: 'Technology', Likelihood: '4', Impact: '5', Response: 'Mitigate' },
    ],
    security: [
      'Unexpected account activity in the training tenant',
      {
        Source: 'Internal report',
        Category: 'Access review',
        Evidence: 'Demo service desk report',
        'Configuration item': '@ci',
      },
    ],
    project: [
      'Northwind onboarding refresh',
      {
        Portfolio: 'Customer experience',
        Sponsor: 'Service leadership',
        Budget: '85000',
        Spend: '42600',
        Start: date(-30),
        End: date(45),
        Goal: '@goal',
      },
    ],
  }
  for (const [key, value] of Object.entries(extras)) entries.set(key, value)
  const skip = [
    'supplier_update',
    'invoice',
    'visit',
    'journey',
    'hr_task',
    'catalog_task',
    'order',
    'reservation',
  ]
  const overrides = {
    rotation: { Start: stamp(-2), End: stamp(8), 'Escalation contact': name('james') },
    lead: { Email: 'charlie@example.org' },
    continuity: {
      'Recovery steps': 'Compare order counts at the secondary site and reconcile held orders.',
    },
    opportunity: { 'Close date': date(2) },
    outage: { Start: stamp(-2) },
  }
  const target = {
    release: 'Test',
    walkup: 'In service',
    outage: 'Investigating',
    cloud: 'Reviewed',
    safety: 'Investigating',
    control: 'Review',
    audit: 'Fieldwork',
    issue: 'In progress',
    policy: 'Review',
    vendor: 'Review',
    continuity: 'Approved',
    privacy: 'Validate',
    security_task: 'In progress',
    access: 'Review',
    idea: 'Review',
    demand: 'Approved',
    goal: 'Active',
    project_task: 'In progress',
    epic: 'In progress',
    story: 'Testing',
    allocation: 'Review',
    lead: 'Contacted',
    opportunity: 'Proposal',
    sourcing: 'Review',
    legal: 'Triage',
    contract: 'Review',
    public: 'Assigned',
    energy: 'Review',
    risk: 'Respond',
    security: 'Analysis',
    project: 'In progress',
    dispute: 'Closed',
    dispute_appeal: 'Investigate',
    care: 'Assigned',
    ot: 'Triaged',
    product_issue: 'Reproduced',
    manufacturing: 'Review',
    promotion: 'Review',
    product_offer: 'Review',
    agreement: 'Review',
    partner: 'Review',
    store_plan: 'Review',
    translation: 'Review',
    ai_review: 'Review',
    regulation: 'Review',
    evidence: 'Submitted',
    authorization: 'Review',
    classification: 'Review',
  }
  const parents = { project_task: 'project', story: 'epic', security_task: 'security', issue: 'audit' }
  const build = async (key) => {
    if (r[key]) return r[key]
    const [title, source] = entries.get(key)
    const fields = { ...source, ...overrides[key] }
    for (const [k, v] of Object.entries(fields)) {
      if (v.startsWith('@')) fields[k] = (await build(v.slice(1))).id
      else if (/^203[01]-/.test(v))
        fields[k] =
          date(Math.round((Date.parse(v.slice(0, 10)) - Date.parse('2031-04-15')) / day)) + v.slice(10)
    }
    const parent = parents[key] ? (await build(parents[key])).id : ''
    const schema = schemas[key]
    const more = {
      parent,
      ...(['legal', 'privacy', 'safety'].includes(key) ? { requester: name('sam') } : {}),
      ...(key === 'rotation' ? { owner: name('priya'), group: 'Service Desk' } : {}),
    }
    const destinations = schema.states
    const to = target[key] || destinations[Math.max(1, destinations.length - 2)]
    const assigned = owners[key]
    const reviewer =
      schema.group === 'Security'
        ? 'bea'
        : schema.group === 'Finance'
          ? 'zoe'
          : schema.group === 'Sales'
            ? 'ruth'
            : 'admin'
    // Cross-team references require an author with access to both records.
    const author = [
      'project',
      'story',
      'issue',
      'allocation',
      'project_task',
      'product_issue',
      'dispute',
      'dispute_appeal',
      'demand',
      'policy',
      'promotion',
      'translation',
      'store_plan',
      'product_offer',
      'agreement',
      'partner',
      'contract',
      'energy',
      'control',
      'authorization',
      'evidence',
      'classification',
      'regulation',
      'ai_review',
      'access',
      'lead',
      'opportunity',
    ].includes(key)
      ? assigned
      : 'admin'
    const item = await create(key, titles[key] || title, fields, more, author)
    r[key] = await advance(item, destinations.slice(1, destinations.indexOf(to) + 1), author, reviewer)
    return r[key]
  }
  for (const key of entries.keys()) if (!skip.includes(key)) await build(key)
  for (const [i, value] of [180, 242, 255, 375, 520, 440, 280, 486, 620, 1010].entries())
    await call('priya', 'signals/' + r.monitor.id, { key: 'checkout-demo-' + i, value })
  await call('ellis', 'movements/' + r.stock.id, {
    version: r.stock.version,
    delta: -2,
    reason: 'Two docks issued to the onboarding team',
    token: id(),
  })
  await call('chris', 'response', {
    action: 'exercise',
    plan: ref(r.continuity),
    hours: 2.5,
    loss: 0.25,
    notes: 'Reconciliation took thirty minutes longer than planned. Assign a second reviewer.',
  })
  await call('alexis', 'planning', {
    action: 'save',
    title: 'Faster supplier onboarding',
    year: Number(today.slice(0, 4)),
    goal: ref(r.goal),
    limit: 52000,
    items: [ref(r.demand)],
  })
  for (const [i, [title, category, format, description]] of [
    [
      'Getting started with the Harbor demo',
      'Getting started',
      'Announcement',
      'Everything in this demo is fictional. Open My requests to follow a ticket, My equipment to check a device or the catalog to submit a request. Staff can use All work to pick up a task. Approvals require a different person.',
    ],
    [
      'Reconnect a remote session',
      'IT support',
      'Lesson',
      'Check the network connection, reconnect to the nearest approved gateway and test a short call. If it drops again, report an incident with the time and office.',
    ],
    [
      'Pick up a new device',
      'Getting started',
      'Lesson',
      'Bring your pickup reference to the Seattle support desk. Check the serial number under My equipment and confirm only after you have the device. Report any mismatch to the desk.',
    ],
    [
      'Reserve a meeting space',
      'Facilities',
      'Reference',
      'Open Reservations. Choose a room, date, start and end time. Check in on arrival or release the room so another team can use it.',
    ],
    [
      'Travel receipts and expenses',
      'People',
      'Reference',
      'Choose Expenses, match your card charge and enter the personal portion. Include the trip purpose and a receipt. Review returned claims before submitting again.',
    ],
    [
      'How to review a change window',
      'Policy',
      'Lesson',
      'Check dependencies and overlapping windows. Read the test evidence and the backout plan before you approve. Return incomplete requests with a reason.',
    ],
    [
      'Winter delivery desk hours',
      'Facilities',
      'Announcement',
      'The Seattle desk accepts pickups between 9 am and 4 pm on weekdays. Use a workplace request for an alternative time.',
    ],
    [
      'Troubleshoot a shipping label',
      'IT support',
      'Reference',
      'Check the paper size and run a calibration. Print a single test label before resuming the queue.',
    ],
  ].entries()) {
    const article = await create(
      'knowledge',
      title,
      {
        Category: category,
        Format: format,
        Audience: i === 5 ? 'Agents' : 'Everyone',
        Keywords: title.toLowerCase(),
      },
      { description },
      'james',
    )
    const published = await advance(
      article,
      i === 7 ? ['Review'] : ['Review', 'Published'],
      'james',
      'maya',
    )
    if (i < 5) {
      await call('sam', 'feedback/' + published.id, { helpful: i !== 3 })
      if (i < 3) await call('morgan', 'answers', ref(published))
    }
  }
}

async function enterprise({ call, create, advance, records: r }) {
  function desk(kind, code, creator = 'admin') {
    let version = 0
    return async (action, values = {}, actor = creator) => {
      const receipt = await call(actor, 'company', { kind, code, action, values, version, token: id() })
      version = receipt.version
    }
  }
  const campaign = desk('campaigns', 'WINTER')
  await campaign('start', { title: 'Winter distribution pilot', interval: '3' })
  const revenue = (who, action, data) => call(who, 'revenue', { action, ...data })
  for (const seller of ['june', 'jordan'])
    await revenue('admin', 'quota', { seller: name(seller), amount: '75000', revision: 0, month })
  for (const [i, [company, contact, title]] of [
    ['Harbor Supply', 'Robin West', 'Regional distribution renewal'],
    ['Cedar Works', 'Leslie Chen', 'Warehouse rollout'],
    ['Blue Heron Foods', 'Amir Long', 'Cold storage service plan'],
    ['Harbor Supply', 'Dani Grey', 'Second warehouse expansion'],
    ['Redwood Logistics', 'Mika Soto', 'East coast service coverage'],
  ].entries()) {
    const seller = i % 2 ? 'june' : 'jordan'
    let lead = await create(
      'lead',
      title,
      { Company: company, Contact: contact, Email: 'buyer' + i + '@example.org', Source: 'Trade fair' },
      { owner: name(seller) },
      seller,
    )
    await campaign('enroll', { lead: lead.id })
    if (i !== 2) await campaign('touch', { lead: lead.id, name: 'VISIT', response: 'Interested' })
    if (i === 4) break
    lead = await advance(lead, ['Contacted', 'Qualified'], seller)
    if (i < 3)
      await revenue(seller, 'convert', {
        ...ref(lead),
        deal: { title, amount: ['48500', '26400', '13500'][i], probability: 60 + i * 10, close: today },
      })
    if (i === 0)
      await revenue('jordan', 'capture', {
        month,
        label: 'Before the warehouse rollout',
        signature: await fingerprint((await call('jordan', 'revenue?month=' + month)).forecast),
      })
  }
  const staff = (action, data, who = 'taylor') => call(who, 'staffing', { action, ...data })
  const time = (action, data, who = 'taylor') => call(who, 'timekeeping', { action, ...data })
  const workers = {}
  for (const [code, title, account, team, manager] of [
    ['OP-01', 'Operations specialist', 'sam'],
    ['OP-02', 'Shift lead', 'morgan'],
    ['OP-03', 'Distribution manager', 'ada'],
    ['SA-01', 'Account executive', 'jordan', 'Sales'],
    ['SA-02', 'Account executive', 'june', 'Sales'],
    ['SD-01', 'Desk technician', 'james', 'Service Desk'],
    ['SD-02', 'Applications analyst', 'priya', 'Business Apps'],
    ['CX-01', 'Customer specialist', 'nina', 'Customer Care'],
    ['OP-04', 'Receiving lead', null, 'Operations', 'owen'],
    ['OP-05', 'Logistics specialist'],
    ['IT-01', 'Platform administrator', 'admin', 'Infrastructure', 'owen'],
  ]) {
    await staff('position', {
      code,
      title,
      team: team || 'Operations',
      manager: name(manager || 'maya'),
    })
    if (!account) continue
    const worker = (workers[account] = (
      await staff('hire', { account: name(account), seat: code, since: date(-120) })
    ).id)
    for (const year of new Set([+today.slice(0, 4), +date(32).slice(0, 4)]))
      await staff('grant', { worker, year, days: 20, holidays: [] })
    await time('skill', { worker, skill: 'customer support' })
  }
  for (const [i, who] of ['sam', 'jordan', 'ada', 'james', 'admin'].entries()) {
    let n = 7 + i * 3
    while ([0, 6].includes(new Date(date(n)).getUTCDay())) n++
    const leave = { id: id(), start: date(n), end: date(n) }
    await staff('request', leave, who)
    if (i === 2 || i === 3)
      await staff(i === 2 ? 'acceptLeave' : 'declineLeave', { id: leave.id, version: 1 }, 'maya')
  }
  const items = (await call('admin', 'staffing?handoff=' + workers.jordan)).map(ref)
  await staff(
    'move',
    {
      worker: workers.jordan,
      destination: 'OP-04',
      version: 1,
      successor: name('june'),
      effective: today,
      items,
    },
    'admin',
  )
  for (const [i, person] of ['sam', 'morgan', 'ada', 'james'].entries()) {
    const shift = id()
    await time(
      'publish',
      {
        worker: workers[person],
        id: shift,
        skill: 'customer support',
        start: at(i + 1, 9),
        end: at(i + 1, 17),
      },
      'maya',
    )
    if (i < 2)
      await time('offer', { id: shift, version: 1, replacement: workers[i ? 'ada' : 'morgan'] }, person)
    if (i === 1) await time('take', { id: shift, version: 2 }, 'ada')
  }
  const cards = []
  for (const [i, person] of ['sam', 'morgan', 'jordan', 'admin', 'ada'].entries()) {
    const card = id()
    cards.push(card)
    await time(
      'submit',
      {
        id: card,
        block: {
          start: at(-1, 8),
          end: at(-1, 16),
          pause: i ? 30 : 0,
          note: [
            'Northwind installation',
            'Dock coverage',
            'Sales training',
            'Infrastructure review',
            'Inventory count',
          ][i],
        },
      },
      person,
    )
    if (i < 2 || i === 4)
      await time(
        'decide',
        { id: card, version: 1, approve: true, reason: 'Verified against the shift log' },
        'maya',
      )
  }
  const period = date(-1).slice(0, 7)
  await time('batch', {
    period,
    signature: (await call('taylor', 'timekeeping?period=' + period)).signature,
  })
  await time(
    'correct',
    {
      id: cards[1],
      version: 2,
      block: { start: at(-1, 8), end: at(-1, 16), pause: 45, note: 'Include the second break.' },
    },
    'morgan',
  )
  const jobs = [
    'Customer support associate',
    'Inventory coordinator',
    'Field scheduler',
    'Operations analyst',
  ]
  for (const [i, title] of jobs.entries()) {
    const code = 'HIRE-' + (i + 1),
      account = name(i === 0 ? 'noah' : 'inez')
    const job = (who, action, fields = {}) => call(who, 'hiring', { code, action, ...fields })
    await job('taylor', 'propose', {
      title,
      team: 'Operations',
      manager: name('maya'),
      description: 'Coordinate Northwind deliveries, track exceptions and hand off to the next shift.',
      budget: '95000',
      planned: today,
    })
    if (i === 3) continue
    await job('maya', 'approve', { version: 1 })
    if (i === 2) {
      await job('max', 'apply', {
        statement: 'I have coordinated coverage and dispatch for three warehouses.',
      })
      continue
    }
    await job(account, 'apply', {
      statement: 'I coordinated returns and training for two branches and led the winter rollout.',
    })
    await job('maya', 'screen', { account, version: 3 })
    await job('maya', 'interview', { account, version: 4, date: today })
    await job('taylor', 'offer', { account, version: 5, start: today, salary: '89000' })
    if (!i) {
      await job(account, 'accept', { revision: 4 })
      await job('taylor', 'start', { version: 7 })
    } else await job('taylor', 'offer', { account, version: 6, start: date(7), salary: '90000' })
  }
  const convert = desk('conversion', 'LOGISTICS', 'taylor')
  await convert('start', {
    account: name('max'),
    vendor: 'Alpine',
    contract: 'ALP-08',
    seat: 'OP-05',
    day: today,
  })
  const talent = desk('talent', 'SUPPORT', 'taylor')
  await talent('start', { account: name('sam'), period: 'FY' + today.slice(0, 4) })
  await talent('assess', { rating: 'Meets', reason: 'Led the pilot on schedule.' }, 'maya')
  await talent('nominate', { account: name('ada'), readiness: 'Developing' })
  for (const who of ['sam', 'morgan']) {
    const benefits = desk('benefits', 'TRANSIT-' + who.toUpperCase(), 'taylor')
    await benefits('start', {
      account: name(who),
      since: month + '-01',
      plan: 'Transport',
      single: '10',
      family: '20',
    })
    await benefits('elect', { event: 'Newly eligible', date: month + '-01', level: 'Individual' }, who)
    if (who === 'sam') await benefits('ack', { decision: 'Accepted', proof: 'TRANSIT-01' })
  }
  const awards = desk('awards', 'WINTER')
  await awards('start', {
    title: 'Winter recognition',
    start: month + '-01',
    end: today,
    budget: '800',
    limit: '200',
    reviewer: name('zoe'),
  })
  await awards('line', { account: name('sam'), merit: '150', bonus: '100' })
  await awards('submit')
  const training = desk('admissions', 'COHORT-1')
  await training('start', {
    title: 'Operations apprenticeship',
    places: '1',
    requirement: 'Portfolio reference',
  })
  for (const who of ['inez', 'sam', 'morgan']) {
    await training('apply', {}, who)
    if (who === 'morgan') continue
    await training('material', { reference: 'PORTFOLIO-' + who.toUpperCase() }, who)
    await training('review', {
      account: name(who),
      result: 'Eligible',
      reason: 'Complete portfolio and references.',
    })
  }
  const handoff = desk('handoff', 'CALL-1')
  await handoff('start', { subject: name('sam'), next: name('ada'), scope: 'Return call' })
  await handoff('consent', { proof: 'CALLBACK-OK' }, 'sam')
  for (const kind of ['mail', 'channels']) {
    const space = desk(kind, kind === 'mail' ? 'OPS' : 'DOCK')
    await space('start', {
      name: kind === 'mail' ? 'Seattle operations inbox' : 'Dock rollout',
      days: '90',
    })
    const revision = (text) => ({ date: today, text, author: 'Harbor dispatch' })
    const items = [
      {
        id: 'ROTA',
        title: 'Shift handoff checklist',
        type: 'Document',
        audience: 'Team',
        history: [
          revision('Check outstanding deliveries.'),
          {
            ...revision(
              'Check deliveries and log missing labels.\n\nBefore pickup\nMatch the pickup number to the packing slip. Check that each crate has a destination label.\n\nEnd of shift\nCount the remaining kits and share any changes with the next crew.',
            ),
            bytes: b64('Training document\n1. Check deliveries.\n2. Log missing labels.\n'),
          },
        ],
      },
      {
        id: 'PICKUP',
        title: 'Dock 4 pickup hours',
        type: kind === 'mail' ? 'Mail' : 'Message',
        audience: 'Guests',
        history: [revision('Collect kits between 9 and 11 on weekdays. Bring your pickup number.')],
      },
    ]
    const examples =
      kind === 'mail'
        ? [
            [
              'North pier',
              'Extra crates on Friday',
              'We can take the last six crates on Friday. Could someone confirm the pickup window?',
            ],
            [
              'Kai Martin',
              'Photos from the loading bay',
              'The new lane markings are in place. The south entrance is open again.',
            ],
            [
              'Sasha Ford',
              'Freight estimate approved',
              'The revised freight estimate is approved. Please include the shipment number on the invoice.',
            ],
            [
              'Harbor crew',
              'Welcome to dispatch',
              'Use this inbox for handoffs between shifts. Flag anything that still needs a response.',
            ],
          ]
        : [
            [
              'Harbor crew',
              'Morning handoff',
              'Welcome to the rollout channel. How is the new pickup lane looking?',
            ],
            [
              'Kai Martin',
              'Lane check',
              'Signs are up at the south entrance. We have space for two more trucks.',
            ],
            [
              'Ada Young',
              'Packing list',
              'I checked the first delivery. All 18 kits are ready for collection.',
            ],
          ]
    items.splice(
      1,
      0,
      ...examples.map(([author, title, text], i) => ({
        id: 'NOTE' + i,
        title,
        type: kind === 'mail' ? 'Mail' : 'Message',
        audience: 'Team',
        history: [{ ...revision(text), author }],
      })),
    )
    if (kind === 'mail')
      items.push({
        id: 'STANDUP',
        title: 'Weekly dispatch huddle',
        type: 'Meeting',
        audience: 'Team',
        history: [revision('Review the shipping backlog.')],
        weeks: 4,
        exceptions: [],
      })
    await space('import', { manifest: b64(JSON.stringify(items)) })
    if (kind === 'mail') {
      for (const [index, title] of ['Freight review', 'Safety walk', 'Inventory count'].entries()) {
        await space('meeting', {
          id: 'EVENT' + index,
          title,
          text: 'Meet at the south entrance.',
          date: new Date(Date.parse(today) + (index * 4 + 2) * 86400000).toISOString().slice(0, 10),
          weeks: '2',
          startTime: '14:00',
          endTime: '14:45',
          audience: 'Team',
        })
      }
    }
    await space('delegate', { name: name('ada'), role: 'Delegate' })
    if (kind === 'channels') await space('delegate', { name: name('sam'), role: 'Guest' })
  }
  for (const code of ['DOCK-1', 'DOCK-2']) {
    const line = desk('production', code)
    await line('start', {
      title: code === 'DOCK-1' ? 'Harbor packing kits' : 'Northwind spare kits',
      operator: name('ada'),
      target: '5',
    })
    for (const [part, per, count] of [
      ['CARTON', '1', '6'],
      ['CLIP', '2', code === 'DOCK-1' ? '8' : '12'],
    ]) {
      await line('part', { part, per })
      await line('receive', { part, count, lot: part + '-' + code }, 'ada')
    }
    if (code === 'DOCK-2') {
      await line('run', { lot: 'RUN-02', good: '5', scrap: '1' }, 'ada')
      await line('block', { lot: 'CLIP-DOCK-2', reason: 'Supplier flagged a size mismatch.' }, 'ada')
    }
  }
  await finance({ desk, call, r, workers, cards, period })
}

async function finance({ desk, call, r, workers, cards, period }) {
  const ledger = (action, values = {}, book = 'WEST', period = month, actor = 'admin') =>
    call(actor, 'ledger', { book, period, action, ...values })
  const view = (book = 'WEST') => call('zoe', 'ledger?book=' + book)
  const post = async (book = 'WEST') => {
    const { entries, current } = await view(book)
    const open = entries.filter((e) => !e.decision)
    assert.equal(open.length, 1)
    await ledger(
      'decide',
      {
        id: open[0].id,
        approved: true,
        reason: 'Checked against the fictional source document and ledger lines.',
      },
      book,
      current,
      'zoe',
    )
    return open[0].id
  }
  const entry = (reference, memo, amount, debit, credit) => ({
    reference,
    memo,
    lines: [
      { account: debit, side: 'Debit', amount },
      { account: credit, side: 'Credit', amount },
    ],
  })
  for (const book of ['NORTH', 'SOUTH']) {
    await ledger(
      'create',
      { controller: name('zoe'), title: 'Harbor ' + book.toLowerCase() + ' branch', currency: 'USD' },
      book,
      prior,
    )
    const pair = book === 'NORTH' ? ['1100', '4000'] : ['6000', '2000']
    await ledger(
      'submit',
      entry('CROSS-01', 'Intercompany delivery service', '1250', ...pair),
      book,
      prior,
    )
    await post(book)
    await ledger('close', { signature: (await view(book)).signature }, book, prior, 'zoe')
  }
  const group = desk('group', 'BRANCHES')
  await group('start', { book: 'NORTH', period: prior, rate: '1000000' })
  await group('entity', { book: 'SOUTH', rate: '1000000' })
  await group('pair', { debit: 'NORTH/1100', credit: 'SOUTH/2000', amount: '1250', proof: 'CROSS-01' })
  await group('submit')
  await ledger('create', { title: 'Harbor operations', currency: 'USD', controller: name('zoe') })
  await ledger('submit', entry('OPEN-01', 'Working capital', '50000', '1000', '3000'))
  await post()
  const payment = desk('payments', 'PAY-01')
  await payment('start', { book: 'WEST' })
  await payment('add', { invoice: r.paid.id })
  await payment('seal')
  const fixed = desk('equipment', 'LT-2200')
  await fixed('start', {
    asset: r.asset.id,
    book: 'WEST',
    start: month,
    life: '24',
    salvage: '100',
    center: 'OPS',
  })
  await fixed('acquire')
  await post()
  const project = desk('projects', 'INSTALL')
  await project('start', {
    project: r.project.id,
    customer: r.account.id,
    book: 'WEST',
    capacity: '40',
    cap: '1750',
    start: prior,
    cost: '25',
    fee: '65',
  })
  await project('link', { id: cards[0] })
  const receiving = desk('receiving', 'CARTONS')
  await receiving('start', { book: 'WEST', purchase: r.partial.id, stock: r.carton.id })
  await receiving('receive', {
    receipt: 'LOT1',
    accepted: '6',
    rejected: '1',
    reason: 'One box arrived crushed.',
  })
  await receiving('return', { receipt: 'LOT1', count: '1', proof: 'RET1', reason: 'Wrong size' })
  await receiving('match', { receipt: 'LOT1', invoice: 'BILL1', amount: '25', count: '5' })
  await post()
  const contract = desk('contracts', 'NW-CLOUD')
  await contract('start', { book: 'WEST', order: r.order.id })
  await contract('invoice', { agreement: 'SUB-01', start: month, months: '3', due: date(10) })
  const invoice = await post()
  const bill = async (reference, document) => {
    await ledger('bill', { reference, memo: 'Northwind support subscription', document })
    return post()
  }
  const receipt = await bill('WIRE-01', { kind: 'Receipt', account: ref(r.account), amount: '120' })
  await bill('APPLY-01', { kind: 'Apply', receipt, allocations: [{ invoice, amount: '80' }] })
  const payroll = desk('pay', 'SAM-01')
  await payroll('start', { account: name('sam'), book: 'WEST', start: period, hourly: '25' })
  await payroll('calculate', {
    period,
    expected: period === month ? '190' : '200',
    gross: '200',
    deduction: period === month ? '10' : '0',
    bonus: '0',
  })
  const expense = (actor, action, fields) => call(actor, 'expenses', { action, ...fields })
  await expense('admin', 'charge', {
    worker: workers.jordan,
    reference: 'RAIL-01',
    book: 'WEST',
    receipt: { merchant: 'Harbor Rail', date: today, unit: 'EUR', total: '100', converted: '111.11' },
  })
  for (const [i, who] of ['sam', 'morgan', 'jordan', 'ada', 'nina'].entries()) {
    const key = id()
    await expense('admin', 'enroll', { book: 'WEST', worker: workers[who] })
    const merchant = ['Metro Rail', 'Bridge Taxi', 'Bay Ferry', 'Cedar Inn', 'City Rail'][i]
    await expense(who, 'submit', {
      id: key,
      book: 'WEST',
      version: 0,
      receipt: { date: today, merchant, total: '105', converted: '105', unit: 'USD' },
      personal: '5',
      purpose: 'Travel',
      bytes: b64('DEMO receipt ' + (i + 1) + ' · ' + merchant + ' · ' + today + ' · USD 105.00'),
    })
    if (i === 1 || i === 4) continue
    await expense('maya', 'review', {
      id: key,
      version: 1,
      approve: i !== 2,
      reason: i === 2 ? 'Please list the destination and meeting.' : 'Site visit matched to schedule.',
    })
    if (i !== 0) continue
    await expense('admin', 'post', { id: key, version: 2, proof: 'TRAVEL-01' })
    await post()
    const grant = desk('grants', 'TRAVEL')
    await grant('start', {
      customer: r.account.id,
      purpose: 'Travel',
      start: month + '-01',
      end: date(60),
      book: 'WEST',
      budget: '1200',
    })
    await grant('split', { id: key, amount: '60' })
  }
  await ledger('submit', entry('AP-101', 'Replacement label printer', '820', '1500', '2000'))
  assert.ok((await view()).receivables.reconciled)
}

async function extras({ call, create }) {
  const history = await historyExample()
  const { id: run } = await call('admin', 'staging', {
    action: 'begin',
    header: await headerFor(history),
  })
  for (const page of history.pages) await call('admin', 'staging', { action: 'page', id: run, page })
  assert.equal((await call('admin', 'staging', { action: 'verify', id: run })).status, 'Verified')
  await call('admin', 'handoff', { action: 'open', run })
  await call('admin', 'handoff', {
    action: 'send',
    format: 'galactique-deltas-1',
    run,
    events: [
      {
        writer: 'Source',
        epoch: 1,
        sequence: 1,
        token: 'demo-1',
        external: 'case-101',
        change: { kind: 'Edit', revision: '3', title: 'Warehouse access restored' },
      },
    ],
  })
  const { builtins } = await import('../shared/apps.ts')
  for (const app of builtins.filter((a) => a.steps.length))
    await call('admin', 'apps/' + app.slug + '/start', {
      revision: app.revision,
      name: 'Harbor · ' + app.name,
      token: id(),
    })
  const task = await create(
    'task',
    'Transfer the weekly inventory review',
    { 'Due date': date(4) },
    { owner: name('james') },
    'james',
  )
  await call('james', 'procedures', { action: 'propose', tasks: [task.id], to: name('priya') })
  await call('admin', 'library', {
    version: 0,
    source: 'Harbor field guide',
    pages: [
      {
        id: 'DEMO-1',
        title: 'Ask for support',
        body: 'Report an incident or start a support chat. Use My requests to send more information or confirm a fix.',
        link: 'https://beta.galactique.org/#requests',
        audience: 'Everyone',
      },
      {
        id: 'DEMO-2',
        title: 'Shift handover',
        body: 'Review unassigned and overdue work before taking a new assignment.',
        link: 'https://beta.galactique.org/#work',
        audience: 'Staff',
      },
    ],
  })
  for (const mod of await call('admin', 'company')) {
    const summary = await call('admin', 'company?kind=' + mod.key)
    assert.ok(summary.items.length, 'Missing admin view ' + mod.key)
  }
}

async function studio({ call, create, change, advance, records: r }) {
  await call('admin', 'flows', {
    name: 'Demo · route critical incidents',
    table: 'incident',
    when: 'created',
    condition: 'priority',
    equals: '1',
    actions: [
      { kind: 'route', value: 'Infrastructure' },
      { kind: 'notify', value: 'Review critical incident and confirm the on-call owner.' },
    ],
    active: false,
  })
  await call('admin', 'specialists', {
    version: 0,
    name: 'Harbor shift review',
    group: 'Operations',
    instructions: 'Summarize outstanding work and list visible record numbers for the next shift.',
    starter: 'What should I work on today?',
    tools: ['find', 'record', 'attention'],
    actions: [],
    enabled: false,
  })
  const snapshot = {
    feed: 'harbor-office',
    source: 'Inventory',
    items: ['Training room display', 'Front desk terminal', 'Receiving tablet'].map((title, i) => ({
      title,
      serial: 'HBR-SITE-' + (i + 1),
      fields: { Class: 'Endpoint', Location: 'Seattle', Environment: 'Production' },
    })),
  }
  const { hash } = await call('admin', 'inventory', snapshot)
  await call('admin', 'inventory', { ...snapshot, confirm: hash })
  await call('admin', 'intake', [
    {
      source: 'demo-dock',
      external: 'dock-14',
      model: 'incident',
      data: {
        title: 'Dock 4 label queue is slow',
        description: 'The first label takes more than a minute. Subsequent labels print on time.',
        priority: 2,
        requester: name('ada'),
        owner: name('james'),
        fields: { Category: 'Hardware' },
      },
    },
  ])
  const app = await call('riley', 'apps', {
    slug: 'dev-dock',
    name: 'Dock readiness',
    purpose: 'Prepare a new pickup desk and verify the first shipment.',
    revision: 1,
    views: [{ name: 'Open handoffs', models: ['task', 'workplace'], filter: 'Open' }],
    steps: [
      { title: 'Check the pickup counter', model: 'workplace', after: [] },
      { title: 'Confirm the first delivery', model: 'task', after: [0] },
    ],
  })
  for (const [i, title] of ['Seattle', 'Portland', 'Austin'].entries()) {
    const run = await call('riley', 'apps/' + app.slug + '/start', {
      revision: 1,
      name: title + ' pickup desk',
      token: id(),
    })
    for (let j = 0; j < i; j++) {
      const key = (await call('riley', 'runs/' + run.id)).steps[j].record
      const task = await call('riley', 'records/' + key)
      await advance(task, ['In progress', 'Completed'], 'riley')
    }
  }
  for (const [i, person] of personnel.filter((p) => p.role !== 'external').entries()) {
    const who = person.account
    const product = catalog[(i + 3) % catalog.length]
    if (i > 4) {
      const item = await call(who, 'records/incident', {
        title: [
          'Shared drive access from the new office',
          'Conference room camera not detected',
          'Report takes too long to open',
          'Headset pairs but has no sound',
          'Cannot print a visitor badge',
        ][i % 5],
        description:
          'Contact me before my next shift in ' + ['Seattle', 'Denver', 'Portland'][i % 3] + '.',
        fields: { Category: ['Access', 'Hardware', 'Software', 'Hardware', 'Hardware'][i % 5] },
      })
      if (i % 3 !== 0)
        await change(item, { to: 'In progress', note: 'Testing the issue at the pickup desk.' }, 'james')
    }
    if (i > 4 && i % 4 === 0)
      await call(who, 'orders', {
        name: product.name,
        quantity: 1,
        option: product.options[1] || 'Receiving desk',
        details: 'For the next shift at the pickup counter.',
      })
  }
  await create(
    'dispute',
    'Review a duplicate pickup fee',
    {
      'Transaction reference': 'TX-772',
      'Customer reference': 'C-19',
      'Account reference': 'A-77',
      Reason: 'Duplicate',
      Amount: '82',
      'Original amount': '82',
      'Due date': date(5),
    },
    { priority: 2 },
    'sasha',
  )
  await create(
    'demand',
    'Add a self-service pickup kiosk',
    { Budget: '46000', Benefit: '82000', Score: '75' },
    {},
    'alexis',
  )
  await create(
    'project',
    'Seattle warehouse expansion',
    { Budget: '62000', Spend: '11800', Goal: r.goal.id, Start: date(-12), End: date(110) },
    {},
    'alexis',
  )
  await create(
    'security',
    'Review an unexpected device enrollment',
    { Source: 'Help desk', Category: 'Account review' },
    { priority: 2 },
    'leo',
  )
  await create(
    'hr_case',
    'Update a training allowance',
    { Service: 'Learning', Employee: name('ada') },
    { requester: name('ada') },
    'taylor',
  )
  await create(
    'risk',
    'Reliance on one display supplier',
    { Category: 'Operational', Entity: 'Seattle', Likelihood: '4', Impact: '3', Response: 'Mitigate' },
    {},
    'chris',
  )
  await create(
    'contract',
    'Northwind field support agreement',
    { Counterparty: 'Northwind Labs', Start: date(14), End: date(380), Value: '48500' },
    {},
    'eli',
  )
  await create(
    'work_order',
    'Replace a display at the shipping counter',
    { Location: 'Dock 4', Start: at(4, 13), End: at(4, 14) },
    {},
    'harper',
  )
  await create(
    'task',
    'Review the next shift’s open handoffs',
    { 'Due date': date(1), 'Effort (hours)': '1' },
    {
      requester: name('james'),
      owner: 'admin',
      priority: 2,
      description:
        'Check the overdue incidents, pending approvals and the Company inbox. Coordinate the equipment pickup with demo.ada.',
    },
    'james',
  )
}
await run().catch((error) => {
  if (!process.argv[2] || process.argv[2] === 'public') console.error(error)
  else
    console.error(
      'Beta demo check failed',
      error.name,
      /^[A-Z0-9_]{3,24}$/.test(error.code) ? error.code : '',
    )
  process.exitCode = 1
})

async function moreQueues({ call, create, read, change, advance, records: r }) {
  for (const [i, product] of ['Webcam', 'Travel dock', 'Ethernet adapter', 'Headset'].entries()) {
    let po = await create(
      'purchase',
      'Portland · ' + product,
      {
        Supplier: r.supplier.id,
        Product: product,
        Quantity: '4',
        'Unit price': '45',
        'Delivery date': date(5),
      },
      {},
      'robin',
    )
    if (i === 0) continue
    po = await advance(po, ['Review', 'Ordered', 'Received'], 'robin', 'zoe')
    await change(po, { participate: 'invoice', reference: 'ALP-PDX-' + i }, 'grace')
    const inv = await read((await read(po.id)).invoice)
    if (i > 1)
      await advance(inv, i === 2 ? ['Matching'] : ['Matching', 'Review', 'Paid'], 'sasha', 'zoe')
    if (i === 3) await change(await read(po.id), { to: 'Closed' }, 'robin')
  }
  for (const [who, title, product] of [
    ['avery', 'Add the Seattle office to our subscription', 'Cloud Suite'],
    ['cam', 'Request a copy of the signed order', 'Support plan'],
    ['jules', 'Return a duplicate delivery', 'Display'],
  ]) {
    await call(who, 'records/case', {
      title,
      fields: { Product: product },
      description: 'Please confirm the next step and the expected turnaround.',
    })
  }
  for (const [index, usage] of [12600, 10800, 9500].entries()) {
    const y = Number(today.slice(0, 4)) - 2 + index
    const energy = await create(
      'energy',
      'Seattle · ' + y,
      {
        Site: 'Seattle',
        'Reporting period': y + '-01-01',
        'Energy (kWh)': String(usage),
        'Emissions (tCO2e)': String(usage / 2500),
      },
      {},
      'ada',
    )
    if (index !== 2) await advance(energy, ['Review', 'Verified'], 'ada', 'admin')
  }
  const booking = await call('ada', 'records/reservation', {
    title: 'Receiving desk huddle',
    fields: { Space: 'Beacon', Start: stamp(-0.25), End: stamp(0.75), Attendees: '5' },
  })
  await change(booking, { participate: 'checkin' }, 'ada')
  let visit = await create(
    'visit',
    'Repair the dispatch tablet',
    { Location: 'Portland dispatch', Start: stamp(-4), End: stamp(-3) },
    { owner: name('kai'), requester: name('ada') },
    'harper',
  )
  visit = await change(visit, { to: 'Assigned' }, 'harper')
  for (const participate of ['travel', 'arrive', 'finish'])
    visit = await change(
      visit,
      {
        participate,
        ...(participate === 'finish'
          ? { hours: 1, note: 'Replaced the cable and verified charging.', parts: 'USB cable' }
          : {}),
      },
      'kai',
    )
  const second = await create(
    'opportunity',
    'Seasonal pickup support',
    { Account: r.account.id, Amount: '12800', 'Probability (%)': '30', 'Close date': today },
    { owner: name('june') },
    'june',
  )
  await change(second, { to: 'Lost', note: 'Customer deferred until the next budget cycle.' }, 'june')
  const order = await call('sam', 'orders', {
    name: 'Remote access',
    quantity: 1,
    option: '30 days',
    details: 'For the planned Denver visit.',
  })
  await change(order, { participate: 'withdraw', note: 'The visit has moved online.' }, 'sam')
  const issue = await call('sam', 'records/incident', {
    title: 'VPN drops during a call',
    description: 'The connection drops on every planning call after five minutes.',
    fields: { Category: 'Network' },
  })
  await change(
    issue,
    { to: 'In progress', note: 'Checking earlier reports with the same symptoms.' },
    'james',
  )
}

// Cover the remaining staff home screens. Keep the applicant and contractor free
// to complete their own hiring paths. Only touch this scenario's fixed roster.
async function teamCoverage(q, call) {
  const teams = {
    maya: ['Infrastructure manager', 'owen'],
    taylor: ['People operations specialist', 'owen'],
    owen: ['People operations manager', 'admin'],
    ellis: ['Asset coordinator', 'admin'],
    harper: ['Field dispatcher', 'maya'],
    kai: ['Field technician', 'harper'],
    robin: ['Procurement analyst', 'zoe'],
    sasha: ['Payables analyst', 'zoe'],
    zoe: ['Controller', 'admin'],
    leo: ['Security analyst', 'bea'],
    chris: ['Risk analyst', 'bea'],
    bea: ['Risk manager', 'admin'],
    eli: ['Legal counsel', 'owen'],
    alexis: ['Portfolio lead', 'admin'],
    riley: ['Release engineer', 'maya'],
    ruth: ['Sales manager', 'admin'],
  }
  for (const [key, [title, manager]] of Object.entries(teams)) {
    const account = name(key),
      code = 'HBR-' + key.toUpperCase()
    const team = personnel.find((p) => p.account === account).group
    const author = key === 'taylor' ? 'admin' : 'taylor'
    await call(author, 'staffing', { action: 'position', code, team, title, manager: name(manager) })
    await call(author, 'staffing', { action: 'hire', account, seat: code, since: date(-60) })
  }
  const workers = await q(
    'SELECT w.account,w.id,w.since,p.manager FROM galactique_workers w JOIN galactique_positions p ON w.seat=p.code ORDER BY w.account',
  )
  const expected = personnel.filter(
    (p) => p.role !== 'external' && !['demo.max', 'demo.inez'].includes(p.account),
  )
  assert.deepEqual(
    new Set(workers.map((w) => w.account)),
    new Set(['admin', ...expected.map((p) => p.account)]),
  )
  for (const [i, { account, id: worker, manager, since }] of workers.entries()) {
    const author = account === name('taylor') ? 'admin' : 'taylor'
    if (!(await q('SELECT 1 FROM galactique_allowances WHERE worker=$1', [worker])).length) {
      for (const year of new Set([+today.slice(0, 4), +date(32).slice(0, 4)]))
        await call(author, 'staffing', { action: 'grant', worker, year, days: 20, holidays: [] })
    }
    if (!(await q('SELECT 1 FROM galactique_shifts WHERE worker=$1', [worker])).length) {
      const skill = ['shift handover', 'service coordination', 'quality review'][i % 3]
      await call(author, 'timekeeping', { action: 'skill', worker, skill })
      await call(manager, 'timekeeping', {
        action: 'publish',
        worker,
        id: id(),
        skill,
        start: at(2 + (i % 4), 8),
        end: at(2 + (i % 4), 16),
      })
    }
    if (since < today && !(await q('SELECT 1 FROM galactique_timecards WHERE worker=$1', [worker])).length) {
      const key = id()
      await call(account, 'timekeeping', {
        action: 'submit',
        id: key,
        block: {
          start: at(-1, 9),
          end: at(-1, 17),
          pause: 30,
          note: ['Site readiness review', 'Delivery planning', 'Operations training', 'Process review'][
            i % 4
          ],
        },
      })
      if (i % 3 === 0)
        await call(manager, 'timekeeping', {
          action: 'decide',
          id: key,
          version: 1,
          approve: true,
          reason: 'Times confirmed by the team lead.',
        })
    }
    if (
      !['admin', name('zoe')].includes(account) &&
      !(await q('SELECT 1 FROM galactique_expense_access WHERE worker=$1', [worker])).length
    ) {
      const amount = String(12 + i)
      await call('admin', 'expenses', {
        action: 'charge',
        worker,
        reference: 'SITE-' + (100 + i),
        book: 'WEST',
        receipt: {
          date: today,
          unit: 'USD',
          total: amount,
          converted: amount,
          merchant: ['City Rail', 'Station Cafe', 'Harbor Ferry'][i % 3],
        },
      })
    }
  }
  // Leave one open-period journal in each branch in addition to the closed period.
  for (const [book, memo, amount] of [
    ['NORTH', 'North dock freight', '1240'],
    ['SOUTH', 'South warehouse utilities', '680'],
  ]) {
    await call('admin', 'ledger', {
      action: 'submit',
      book,
      period: month,
      reference: 'OPS-01',
      memo,
      lines: [
        { account: '6000', side: 'Debit', amount },
        { account: '2000', side: 'Credit', amount },
      ],
    })
  }
}
