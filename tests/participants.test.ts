import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { connection } from '../server/storage.ts'
import type { Store } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { agent } from '../server/agent.ts'
import { migrateManaged, provision } from '../server/directory.ts'
import { restricted } from './restricted.ts'
import { digest, secret } from '../server/access.ts'
const binding = { tenant: 'customer', issuer: 'https://example.org', audience: 'service' }
const root = await connection('memory://')
let db: Store
const people: any[] = []
const user = (
  account: string,
  role: string,
  profile: Record<string, unknown> = {},
  group = 'Operations',
) => ({ account, role, subject: 'sub-' + account, digest: digest(secret()), group, ...profile })
const identity = (account: string) => ({
  ...binding,
  subject: 'sub-' + account,
  request: crypto.randomUUID(),
})
const url = (s: string) => new URL('/api/' + s, binding.issuer)
const api = (account: string, path: string, body?: unknown, method = body ? 'POST' : 'GET') =>
  dispatch(db, identity(account), url(path), method, body)
const chat = (account: string, prompt: string) =>
  agent(db, identity(account), url('agent'), 'POST', { prompt, local: true }) as Promise<any>
const make = (account: string, model: string, data: object = {}) =>
  api(account, 'records/' + model, { title: 'Check ' + model, ...data })
const change = (account: string, r: any, data: object) =>
  api(account, 'records/' + r.id, { version: r.version, ...data }, 'PATCH')
const see = (account: string, r: any) => api(account, 'records/' + r.id)
const find = (account: string, table: string) => api(account, 'query?table=' + table)
let org: any, other: any, supplier: any
before(async () => {
  await migrateManaged(root, binding)
  people.push(
    user('admin', 'admin'),
    user('manager', 'employee', {
      delegations: [{ person: 'employee', services: ['catalog', 'hr', 'workplace'] }],
    }),
    user('employee', 'employee'),
    user('peer', 'employee'),
    user('service', 'agent', { duties: ['customer_support'] }, 'Customer Care'),
    user('hr', 'agent', { duties: ['people_ops', 'workplace'] }, 'People Ops'),
    user('dispatch', 'agent', { duties: ['dispatcher'] }, 'Field Services'),
    user('tech', 'agent', { duties: ['technician'] }, 'Field Services'),
    user('othertech', 'agent', { duties: ['technician'] }, 'Field Services'),
    user(
      'reviewer',
      'approver',
      {
        duties: ['buyer', 'payables', 'fulfillment'],
        approvals: ['supplier', 'supplier_update', 'purchase', 'request_item'],
      },
      'Finance',
    ),
    user('sales', 'agent', { duties: ['sales'], approvals: ['quote'] }, 'Sales'),
    user('second', 'approver', { duties: ['sales'], approvals: ['quote'] }, 'Sales'),
    user('buyer', 'agent', { duties: ['buyer'] }, 'Finance'),
    user('ap', 'agent', { duties: ['payables'] }, 'Finance'),
  )
  await provision(root, binding, people)
  db = await restricted(root)
  const createActive = async (table: string) => {
    let r = await make('admin', table)
    r = await change('admin', r, { to: table === 'account' ? 'Active' : 'Review' })
    return table === 'account' ? r : change('reviewer', r, { decision: 'Approved' })
  }
  org = await createActive('account')
  other = await createActive('account')
  supplier = await createActive('supplier')
  const external = (account: string, kind: string, organization?: string) =>
    user(account, 'external', { external: { kind, organization } })
  people.push(
    user('signer', 'external', {
      external: { kind: 'contact', organization: org.id, purchasing: true },
    }),
    user('alternate', 'external', {
      external: { kind: 'customer_admin', organization: org.id, purchasing: true },
    }),
    external('reader', 'contact', org.id),
    external('coworker', 'contact', org.id),
    external('customer', 'customer_admin', org.id),
    external('outsider', 'customer_admin', other.id),
    external('personal', 'consumer'),
    external('partner', 'supplier', supplier.id),
  )
  await provision(root, binding, people)
})
after(async () => root.close())
test('Contact, account-wide support lead, consumer and service agent see different case boundaries', async () => {
  const own = await make('reader', 'case', {
    title: 'Problem with access',
    fields: { Product: 'Mobile' },
  })
  const second = await make('coworker', 'case')
  const direct = await make('personal', 'case')
  const staff = await see('service', own)
  assert.equal(staff.fields.Account, org.id)
  assert.equal(staff.fields.Contact, 'reader')
  assert.equal(staff.openedBy, 'reader')
  assert.equal(own.fields.Account, undefined)
  assert.equal((await find('customer', 'case')).total, 2)
  assert.equal((await find('reader', 'case')).total, 1)
  assert.equal((await find('outsider', 'case')).total, 0)
  assert.equal((await see('personal', direct)).id, direct.id)
  for (const [account, r] of [
    ['reader', second],
    ['customer', direct],
    ['personal', own],
    ['outsider', own],
    ['partner', own],
  ] as const) {
    await assert.rejects(see(account, r), /unavailable/)
    await assert.rejects(chat(account, 'Brief me on ' + r.id), /unavailable/)
  }
  await assert.rejects(make('reader', 'case', { fields: { Account: other.id } }))
  await assert.rejects(make('reader', 'case', { requester: 'coworker' }))
  await assert.rejects(make('reader', 'incident'))
  await assert.rejects(
    api('reader', 'orders', {
      name: 'Laptop refresh',
      option: 'MacBook Air',
      quantity: 1,
      details: 'x',
    }),
  )
  await assert.rejects(api('customer', 'query?owner=service'))
  await assert.rejects(api('customer', 'metrics'))
  assert.deepEqual(await api('reader', 'apps'), [])
  const workspace = await api('reader', 'workspace')
  assert.deepEqual(
    workspace.schemas.map((s: any) => s.key),
    ['case'],
  )
  assert.equal(workspace.directory.length, 1)
  assert.equal((await chat('reader', 'Show open cases')).messages[0].sources.length, 1)
})
test('Only public communications cross the customer boundary, with reply and solution review', async () => {
  let r = await make('reader', 'case')
  r = await change('service', r, { to: 'Open', internal: true, note: 'confidential test note' })
  r = await change('service', r, { to: 'Awaiting customer', note: 'Please provide the order number' })
  const detail = await api('reader', 'records/' + r.id + '/detail')
  assert.equal(detail.versions.length, 0)
  assert.ok(!JSON.stringify(detail).includes('confidential test note'))
  assert.ok(!JSON.stringify(await api('customer', 'workspace')).includes('confidential test note'))
  await assert.rejects(change('reader', r, { to: 'Closed' }))
  await assert.rejects(change('coworker', r, { participate: 'reply', note: 'x' }))
  r = await change('reader', r, { participate: 'reply', note: 'Order 42' })
  assert.equal(r.state, 'Open')
  assert.ok(!r.paused)
  for (const decision of ['decline', 'accept']) {
    r = await change('service', r, { to: 'Awaiting customer' })
    r = await change('service', r, { to: 'Solution proposed', note: 'Replacement is ready' })
    assert.equal(r.resolution, 'Replacement is ready')
    r = await change('reader', r, { participate: decision, note: 'Customer response' })
    assert.equal(r.state, decision === 'decline' ? 'Open' : 'Closed')
  }
  await assert.rejects(change('reader', r, { participate: 'accept' }))
})
test('The HR subject gains no implicit access. A dual-duty specialist can also fulfill workplace requests.', async () => {
  const r = await make('manager', 'hr_case', { fields: { Employee: 'employee', Service: 'Benefits' } })
  assert.equal(r.requester, 'manager')
  assert.equal(r.fields.Employee, undefined)
  assert.equal((await see('hr', r)).fields.Employee, 'employee')
  await assert.rejects(see('employee', r))
  await assert.rejects(see('service', r))
  await assert.rejects(make('manager', 'hr_case', { fields: { Employee: 'peer' } }))
  await assert.rejects(make('manager', 'incident', { requester: 'employee' }))
  const own = await make('employee', 'hr_case')
  await assert.rejects(see('manager', own))
  const workplace = await make('manager', 'workplace', { requester: 'employee' })
  assert.equal((await see('employee', workplace)).openedBy, 'manager')
  assert.equal((await change('hr', workplace, { patch: { owner: 'hr' } })).owner, 'hr')
})
test('Delegated orders keep the beneficiary through approval, fulfillment and roll-up', async () => {
  const input = { name: 'Laptop refresh', option: 'MacBook Air', quantity: 1, details: 'Work' }
  await assert.rejects(api('manager', 'orders', { ...input, requestedFor: 'peer' }))
  const r = await api('manager', 'orders', { ...input, requestedFor: 'employee' })
  assert.equal(r.requester, 'employee')
  assert.equal(r.openedBy, 'manager')
  const item = (await find('manager', 'request_item')).rows[0]
  assert.equal((await see('employee', item)).requester, 'employee')
  await change('reviewer', item, { decision: 'Approved' })
  const task = (await find('reviewer', 'catalog_task')).rows[0]
  assert.equal(task.requester, 'employee')
  await assert.rejects(see('manager', task))
  let work = task
  for (const to of (await api('reviewer', 'tables'))
    .find((m: any) => m.key === 'catalog_task')
    .states.slice(1))
    work = await change('reviewer', work, { to })
  assert.equal((await see('manager', r)).state, 'Fulfilled')
  const t = await chat('manager', 'Request a laptop refresh for employee')
  assert.equal(t.messages[0].plan[0].data.requestedFor, 'employee')
  await provision(
    root,
    binding,
    people.map((p) => (p.account === 'manager' ? { ...p, delegations: [] } : p)),
  )
  await assert.rejects(see('manager', r))
  await assert.rejects(
    agent(db, identity('manager'), url('agent/' + t.id), 'POST', {
      version: t.version,
      action: 'apply',
    }),
  )
  assert.equal((await see('employee', r)).state, 'Fulfilled')
  await provision(root, binding, people)
})
test('Dispatch assigns the visit, and only its technician can log travel, arrival and completion', async () => {
  let visit = await make('dispatch', 'visit', {
    owner: 'tech',
    fields: { Location: 'Main office', Start: '2027-03-08T10:00', End: '2027-03-08T11:00' },
  })
  await assert.rejects(see('tech', visit))
  await assert.rejects(make('tech', 'visit'))
  visit = await change('dispatch', visit, { to: 'Assigned' })
  assert.equal((await find('tech', 'visit')).total, 1)
  assert.equal((await find('othertech', 'visit')).total, 0)
  await assert.rejects(see('othertech', visit))
  await assert.rejects(change('dispatch', visit, { to: 'Traveling' }))
  await assert.rejects(change('tech', visit, { patch: { owner: 'othertech' } }))
  await assert.rejects(change('tech', visit, { participate: 'finish', hours: 1, note: 'x' }))
  visit = await change('tech', visit, { participate: 'travel' })
  visit = await change('tech', visit, { participate: 'arrive' })
  await assert.rejects(change('tech', visit, { participate: 'finish' }))
  visit = await change('tech', visit, {
    participate: 'finish',
    hours: 1.5,
    note: 'Done',
    parts: 'Cable',
  })
  assert.equal((await see('dispatch', visit)).fields['Time spent (hours)'], '1.5')
  assert.ok(visit.ended)
})
test('Supplier confirms a released order and submits once. AP matches and a separate reviewer decides.', async () => {
  let order = await make('buyer', 'purchase', {
    title: 'Sensitive internal title',
    description: 'Confidential instructions',
    fields: { Product: 'Router', Quantity: '2', 'Unit price': '145', Supplier: supplier.id },
  })
  await assert.rejects(see('partner', order))
  order = await change('buyer', order, { to: 'Review' })
  assert.equal((await find('partner', 'purchase')).total, 0)
  order = await change('reviewer', order, { decision: 'Approved' })
  const view = await see('partner', order)
  assert.equal(view.title, 'Router')
  assert.equal(view.description, '')
  assert.equal((await api('partner', 'query?q=Confidential')).total, 0)
  await assert.rejects(change('partner', view, { participate: 'invoice', reference: 'Vendor 882' }))
  order = await change('partner', order, { participate: 'acknowledge' })
  order = await change('buyer', order, { to: 'Received' })
  const submitted = await change('partner', order, { participate: 'invoice', reference: 'Vendor 882' })
  await assert.rejects(change('partner', order, { participate: 'invoice', reference: 'Again' }))
  let invoice = await see('ap', { id: submitted.invoice })
  assert.equal(invoice.fields.Amount, '290')
  await assert.rejects(change('partner', invoice, { patch: { fields: { Amount: '0' } } }))
  await assert.rejects(change('ap', order, { to: 'Closed' }))
  invoice = await change('ap', invoice, { to: 'Matching' })
  invoice = await change('ap', invoice, { to: 'Review' })
  await assert.rejects(change('reviewer', invoice, { decision: 'Approved' }), /Approval role/)
  invoice = await change('admin', invoice, { decision: 'Approved' })
  assert.equal((await see('partner', invoice)).state, 'Paid')
})
test('No mixed internal and external credentials, imaginary organizations, or unknown delegates', async () => {
  for (const patch of [
    { models: ['case'] },
    { duties: ['buyer'] },
    { role: 'admin' },
    { external: { kind: 'supplier', organization: org.id } },
    { external: { kind: 'contact', organization: 'ACC00000' } },
    { external: undefined, role: 'employee', delegations: [{ person: 'outsider', services: ['hr'] }] },
  ]) {
    await assert.rejects(
      provision(
        root,
        binding,
        people.map((u) => (u.account === 'reader' ? { ...u, ...patch } : u)),
      ),
    )
  }
})
test('Only the designated buyer can accept a released quote, independently of account support, sales or internal review', async () => {
  const opp = await make('sales', 'opportunity', { fields: { Account: org.id } })
  const fields = { Product: 'Support plan', Quantity: '3', 'Unit price': '150', 'Discount (%)': '10' }
  await assert.rejects(make('sales', 'quote', { requester: 'reader', fields }), /authorized buyer/)
  await assert.rejects(
    make('sales', 'quote', { requester: 'signer', fields: { ...fields, Account: other.id } }),
    /outside/,
  )
  let r = await make('sales', 'quote', {
    requester: 'signer',
    parent: opp.id,
    description: 'PrivateMargin',
    fields,
  })
  assert.equal(r.fields.Account, org.id)
  await assert.rejects(change('sales', r, { patch: { requester: 'alternate' } }))
  r = await change('sales', r, { to: 'Review' })
  const approvals = 'query?queue=approvals&table=quote'
  assert.equal((await api('sales', approvals)).total, 0)
  assert.equal((await api('second', approvals)).total, 1)
  assert.equal((await api('sales', 'workspace')).counts.quote.pending, 0)
  assert.equal((await api('second', 'workspace')).counts.quote.pending, 1)
  await assert.rejects(change('sales', r, { decision: 'Approved' }), /different reviewer/)
  r = await change('second', r, { decision: 'Approved', note: 'PrivateComment' })
  await assert.rejects(see('signer', r))
  r = await change('sales', r, { to: 'Sent' })
  for (const who of ['reader', 'customer', 'alternate', 'outsider']) await assert.rejects(see(who, r))
  assert.equal((await api('signer', 'query?q=PrivateMargin')).total, 0)
  assert.ok(!JSON.stringify(await api('signer', 'workspace')).includes('PrivateComment'))
  assert.equal((await chat('signer', 'Show my quotes')).messages[0].sources.length, 1)
  await assert.rejects(change('sales', r, { to: 'Accepted' }))
  await assert.rejects(change('signer', r, { note: 'workaround' }))
  await assert.rejects(make('sales', 'order', { parent: r.id }))
  const accepted = await change('signer', r, { participate: 'acceptQuote' })
  assert.equal(accepted.state, 'Accepted')
  assert.equal(accepted.parent, '')
  assert.equal((await see('sales', opp)).state, 'Won')
  await assert.rejects(change('signer', r, { participate: 'acceptQuote' }))
  const order = await make('sales', 'order', {
    parent: r.id,
    requester: 'alternate',
    fields: { Amount: '1' },
  })
  assert.equal((await see('signer', order)).fields.Amount, '405')
  await assert.rejects(change('sales', order, { patch: { fields: { Amount: '1' } } }))
  await assert.rejects(see('alternate', order))
  await assert.rejects(make('sales', 'order', { parent: r.id }))
})
test('An expired quote cannot be accepted and a declined quote cannot be converted', async () => {
  let r = await make('sales', 'quote', {
    requester: 'signer',
    fields: { Product: 'Plan', Quantity: '3', 'Unit price': '25', Expires: '2020-02-20' },
  })
  r = await change('sales', r, { to: 'Review' })
  r = await change('second', r, { decision: 'Approved' })
  r = await change('sales', r, { to: 'Sent' })
  await assert.rejects(change('signer', r, { participate: 'acceptQuote' }), /expired/)
  await assert.rejects(change('signer', r, { participate: 'declineQuote' }))
  r = await change('signer', r, { participate: 'declineQuote', note: 'Timing' })
  assert.equal(r.state, 'Declined')
  await assert.rejects(make('sales', 'order', { parent: r.id }))
})
test('Migration keeps the deployment binding, and scope changes revoke sessions and agent memory', async () => {
  await root.transaction(async (q) => {
    await q("UPDATE galactique_deployment SET version='managed-1'")
    await q("INSERT INTO galactique_sessions VALUES('sample','sub-signer',$1,$2)", [
      people.find((u) => u.account === 'signer').digest,
      Date.now() + 60000,
    ])
  })
  await assert.rejects(migrateManaged(root, { ...binding, issuer: 'https://wrong.org' }))
  await migrateManaged(root, binding)
  await chat('signer', 'Show my quotes')
  const counts = () =>
    root.transaction(async (q) => [
      (await q("SELECT 1 FROM galactique_sessions WHERE subject='sub-signer'")).length,
      (await q("SELECT 1 FROM galactique_threads WHERE owner='signer'")).length,
    ])
  await provision(root, binding, people)
  const [sessions, threads] = await counts()
  assert.equal(sessions, 1)
  assert.ok(threads > 0)
  await provision(
    root,
    binding,
    people.map((u) =>
      u.account === 'signer' ? { ...u, external: { kind: 'contact', organization: org.id } } : u,
    ),
  )
  assert.deepEqual(await counts(), [0, 0])
  assert.equal((await find('signer', 'quote')).total, 0)
  await provision(root, binding, people)
})
test('Supplier contact changes require purchasing review and use the company version at submission', async () => {
  const profile = await see('partner', supplier)
  assert.equal((await find('partner', 'supplier')).total, 1)
  await assert.rejects(
    make('partner', 'supplier_update', { fields: { Supplier: supplier.id, Email: 'ops@example.org' } }),
  )
  await assert.rejects(make('partner', 'supplier_update', { fields: { Email: 'bad' } }))
  await assert.rejects(make('partner', 'supplier_update', { fields: { Category: 'test' } }))
  await assert.rejects(change('partner', profile, { patch: { fields: { Email: 'bad@example.org' } } }))
  const first = await make('partner', 'supplier_update', { fields: { Email: 'ops@example.org' } })
  const later = await make('partner', 'supplier_update', { fields: { Email: 'office@example.org' } })
  assert.equal(first.state, 'Review')
  assert.equal((await see('partner', supplier)).fields.Email, undefined)
  await assert.rejects(see('ap', first))
  await assert.rejects(see('reader', first))
  await assert.rejects(change('partner', first, { decision: 'Approved' }))
  await assert.rejects(change('buyer', first, { decision: 'Approved' }))
  await assert.rejects(change('reviewer', first, { patch: { fields: { Email: 'edit@example.org' } } }))
  const applied = await change('reviewer', first, { decision: 'Approved' })
  assert.equal(applied.state, 'Applied')
  assert.equal((await see('partner', supplier)).fields.Email, 'ops@example.org')
  await assert.rejects(change('reviewer', later, { decision: 'Approved' }), /changed during review/)
  assert.equal((await see('partner', later)).state, 'Review')
  await change('reviewer', later, { decision: 'Rejected', note: 'Resubmit against latest profile' })
  assert.equal((await see('partner', later)).state, 'Rejected')
  assert.equal((await see('partner', supplier)).fields.Email, 'ops@example.org')
})
const apply = (account: string, t: any) =>
  agent(db, identity(account), url('agent/' + t.id), 'POST', { version: t.version, action: 'apply' })
test('A requester can withdraw a pending order and its items, but cannot undo fulfillment', async () => {
  const order = async () => {
    const r = await api('employee', 'orders', {
      name: 'Laptop refresh',
      option: 'MacBook Air',
      quantity: 1,
      details: 'Work',
    })
    const [item] = (await api('employee', 'query?parent=' + r.id)).rows
    assert.equal(item.approval, 'Pending')
    return { r, item }
  }
  const { r, item } = await order()
  const action = { participate: 'withdraw', note: 'Duplicate order' }
  await assert.rejects(change('peer', r, action))
  await assert.rejects(change('employee', r, { participate: 'withdraw', note: '  ' }))
  await assert.rejects(change('employee', item, action))
  assert.equal((await change('employee', r, action)).state, 'Canceled')
  const canceled = await see('reviewer', item)
  assert.ok(canceled.ended)
  assert.equal(canceled.state, 'Canceled')
  assert.equal(canceled.approval, '')
  await assert.rejects(change('reviewer', canceled, { decision: 'Approved' }))
  const next = await order()
  await change('reviewer', next.item, { decision: 'Approved' })
  await assert.rejects(change('employee', await see('employee', next.r), action))
  assert.equal((await see('reviewer', next.item)).approval, 'Approved')
})
test('Withdrawal applies only to the caller’s new unassigned incidents', async () => {
  const action = { participate: 'withdraw', note: 'Wrong printer' }
  const incident = await make('employee', 'incident')
  await assert.rejects(change('peer', incident, action))
  assert.equal((await change('employee', incident, action)).state, 'Canceled')
  const another = await make('employee', 'incident')
  const assigned = await change('admin', another, { patch: { owner: 'admin' } })
  await assert.rejects(change('employee', assigned, action))
})
test('Only the caller can confirm the fix or send the incident back to the service desk', async () => {
  let r = await make('employee', 'incident')
  r = await change('admin', r, { to: 'In progress' })
  r = await change('admin', r, { to: 'Resolved', note: 'Updated the settings' })
  await assert.rejects(change('peer', r, { participate: 'confirmFix' }))
  await assert.rejects(change('employee', r, { participate: 'reopen' }))
  r = await change('employee', r, { participate: 'reopen', note: 'Issue recurred' })
  assert.equal(r.state, 'In progress')
  assert.equal(r.resolution, '')
  r = await change('admin', r, { to: 'Resolved', note: 'Replaced the cable' })
  r = await change('employee', r, { participate: 'confirmFix' })
  assert.equal(r.state, 'Closed')
  assert.ok(r.ended)
})
test('Delegated bookings belong to the occupant, who can check in through a reviewed agent proposal', async () => {
  const data = {
    requester: 'employee',
    fields: { Space: 'Meeting Room 4', Start: '2027-02-03T16:00', End: '2027-02-03T17:00' },
  }
  const seat = await make('manager', 'reservation', data)
  await assert.rejects(change('manager', seat, { participate: 'checkin' }))
  await assert.rejects(make('peer', 'reservation', { fields: data.fields }), /already booked/)
  const plan = await chat('employee', 'Check in for ' + seat.id)
  assert.equal(plan.messages[0].impact[0].state, 'Checked in')
  assert.equal((await see('employee', seat)).state, 'Booked')
  await apply('employee', plan)
  assert.equal((await see('employee', seat)).state, 'Checked in')
  const second = await make('manager', 'reservation', {
    ...data,
    fields: { ...data.fields, Space: 'Meeting Room 5' },
  })
  await change('employee', second, { participate: 'release' })
  assert.equal((await make('peer', 'reservation', { fields: second.fields })).state, 'Booked')
})
test('A technician agent can log a visit with confirmation. Reassignment invalidates the proposal and the source.', async () => {
  let v = await make('dispatch', 'visit', {
    owner: 'tech',
    fields: { Location: 'Head office', Start: '2028-01-03T10:00', End: '2028-01-03T11:00' },
  })
  v = await change('dispatch', v, { to: 'Assigned' })
  const proposed = await chat('tech', 'Start travel for ' + v.id)
  assert.equal((await see('tech', v)).state, 'Assigned')
  v = await change('dispatch', v, { patch: { owner: 'othertech' } })
  await assert.rejects(apply('tech', proposed), /unavailable/)
  for (const prompt of [
    'Start travel for ' + v.id,
    'Arrive on site for ' + v.id,
    'Complete ' + v.id + ' in 1.25 hours saying Cable secured',
  ]) {
    const p = await chat('othertech', prompt)
    assert.equal(p.messages[0].status, 'proposed')
    await apply('othertech', p)
  }
  const complete = await see('dispatch', v)
  assert.equal(complete.state, 'Completed')
  assert.equal(complete.fields['Time spent (hours)'], '1.25')
})
test('The portal agent can reply but cannot accept a customer solution even with a proposed provider tool call', async () => {
  let r = await make('reader', 'case')
  r = await change('service', r, { to: 'Open' })
  r = await change('service', r, { to: 'Awaiting customer', note: 'What time?' })
  const t = await chat('reader', 'Reply to ' + r.id + ' saying Around noon')
  await apply('reader', t)
  r = await see('service', r)
  assert.equal(r.state, 'Open')
  r = await change('service', r, { to: 'Solution proposed', note: 'Try the link again' })
  await assert.rejects(
    agent(
      db,
      identity('reader'),
      url('agent'),
      'POST',
      { prompt: 'Review this proposal', context: r.id },
      {
        model: 'fixture',
        respond: async () => ({
          answer: 'Check response',
          plan: [{ action: 'edit', target: r.id, data: { version: r.version, participate: 'accept' } }],
        }),
      },
    ),
    /directly on the record/,
  )
  assert.equal((await see('reader', r)).state, 'Solution proposed')
})
