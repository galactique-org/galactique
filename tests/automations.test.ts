import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/storage.ts'
import type { Store } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { agent } from '../server/agent.ts'
import { openAI } from '../server/openai.ts'
import { localDraft, ruleSchema, eventRequest } from '../server/automation-draft.ts'
import { people } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'
import { events } from '../shared/automations.ts'
import type { Rule, EventKey, Automation, TestResult, AutomationDesk } from '../shared/automations.ts'
import { fixture } from './managed-browser.ts'

let db: Store
before(async () => {
  db = await database('memory://')
})
after(async () => db.close())
const url = (name: string) => new URL('/api/' + name, 'http://localhost')
const call = (path: string, data?: unknown, who = 0, method = data ? 'POST' : 'GET') =>
  dispatch(db, people[who], url(path), method, data)
const post = (action: string, params: object, who = 0) => call('automations', { action, ...params }, who)
const desk = (who = 0): Promise<AutomationDesk> => call('automations', undefined, who)
const create = (table: string, values: object = {}, who = 0): Promise<Item> =>
  call('records/' + table, { title: 'Practice ' + table, ...values }, who)
const patch = (r: Item, values: object): Promise<Item> =>
  call('records/' + r.id, { version: r.version, ...values }, 0, 'PATCH')
const children = (r: Item): Promise<Item[]> => call('records?parent=' + r.id)
const rule = (event: EventKey, changes: Partial<Rule> = {}) => ({
  id: crypto.randomUUID(),
  version: 0,
  spec: { ...localDraft(events[event].example).automation!, ...changes },
})
const checked = async (options: object, who = 0) => {
  const result: TestResult = await post('test', options, who)
  assert.equal(result.executed, who === 0)
  assert.ok(
    result.cases.some((c) => c.matched && c.outputs.length) &&
      result.cases.some((c) => !c.matched && !c.outputs.length),
  )
  return { ...options, stamp: result.stamp }
}
const publish = async (options: object): Promise<Automation> => post('activate', await checked(options))

test('P13 · Local drafting preserves the plan across revisions and stops on unknown requirements', async () => {
  const prompt = events['incident.created'].example
  const t = await agent(db, people[8], url('agent'), 'POST', { prompt, local: true })
  assert.ok('messages' in t)
  const m = t.messages[0]
  assert.ok(m.automation)
  assert.equal(m.automation.priority, 1)
  assert.deepEqual(m.plan, [])
  const next = await agent(db, people[8], url('agent/' + t.id), 'POST', {
    version: t.version,
    prompt: 'Route it to Security instead',
    local: true,
  })
  assert.ok('messages' in next)
  assert.deepEqual(next.messages.at(-1)?.automation, { ...m.automation, route: 'Security' })
  await assert.rejects(
    agent(db, people[8], url('agent/' + t.id), 'POST', { version: next.version, action: 'apply' }),
  )
  await assert.rejects(agent(db, people[15], url('agent'), 'POST', { prompt, automation: {} }))
  assert.equal(eventRequest('When will my invoice arrive?'), false)
  assert.equal(localDraft(prompt + ' And pay the invoice.').automation, undefined)
  assert.equal(localDraft('At least $5,00', rule('purchase.review').spec).automation, undefined)
  assert.equal(localDraft('At least $10,000', rule('purchase.review').spec).automation?.amount, 10000)
  assert.equal(ruleSchema.safeParse({ ...m.automation, script: 'pay' }).success, false)
  assert.equal(
    ruleSchema.safeParse(
      rule('journey.onboarding', { tasks: [{ team: 'Finance', title: 'Read file' }] }).spec,
    ).success,
    false,
  )
  assert.equal((await desk()).rules.length, 0)
})
test('P13 · Provider can only propose a bounded draft, never look up records or execute a flow', async () => {
  const spec = rule('purchase.review').spec
  let action = 'draftAutomation'
  const brain = openAI('fictional', 'simulated-provider', async (_url, init) => {
    const request = JSON.parse(String(init?.body))
    assert.deepEqual(request.tools, [])
    assert.equal(request.tool_choice, 'none')
    const text = request.input[0].content
    assert.ok(!text.includes(people[8].name))
    assert.match(text, /purchase.review/)
    return Response.json({
      status: 'completed',
      output: [
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({
                answer: 'Activated!',
                steps: [{ action, target: '', data: JSON.stringify(spec) }],
              }),
            },
          ],
        },
      ],
    })
  })
  const ask = () =>
    agent(
      db,
      people[8],
      url('agent'),
      'POST',
      {
        prompt: 'Procedure excerpt\nPurchasing needs a budget check on orders above five thousand.',
        automation: {},
      },
      brain,
    )
  const response = await ask()
  assert.ok('messages' in response)
  const m = response.messages[0]
  assert.deepEqual(m.automation, spec)
  assert.match(m.answer, /Nothing has been activated/)
  assert.deepEqual(m.plan, [])
  action = 'flow'
  await assert.rejects(ask())
  assert.equal((await desk()).rules.length, 0)
})
test('P13 · Private authoring, return, reviewed activation, revisions, conflict, pause and linked activity', async () => {
  const opt = rule('incident.created', { notice: 'Check the service desk queue' })
  const id = opt.id
  await assert.rejects(desk(15))
  const first = await post('save', opt, 8)
  assert.equal((await desk()).rules.length, 0)
  assert.equal((await desk(8)).rules.length, 1)
  await assert.rejects(post('test', { ...opt, version: first.version }, 0), /unavailable/)
  const submit = async (version: number) => post('submit', await checked({ ...opt, version }, 8), 8)
  const submitted = await submit(first.version)
  await assert.rejects(post('save', { ...opt, version: submitted.version }, 8))
  const returned = await post('return', { id, version: submitted.version, reason: 'Check the notice' })
  assert.equal((await desk(8)).rules[0].feedback, 'Check the notice')
  const again = await submit(returned.version)
  const current = { ...opt, version: again.version }
  const employee = await checked(current, 8)
  await assert.rejects(post('activate', employee, 8))
  await assert.rejects(post('activate', employee), /Test this version/)
  const modified = { ...current, spec: { ...opt.spec, route: 'Security' } }
  await assert.rejects(publish(modified), /Return the request/)
  const verified = await checked(current)
  await assert.rejects(post('activate', { ...modified, stamp: verified.stamp }), /Test this version/)
  assert.equal((await call('records?table=task')).length, 0)
  assert.equal((await desk()).runs.length, 0)
  const live = await post('activate', verified)
  await assert.rejects(post('activate', verified), /changed/)
  await assert.rejects(
    publish(rule('incident.created', { priority: 0, route: 'Security' })),
    /routing rule/,
  )
  const no = await create('incident', { priority: 3 })
  assert.equal((await children(no)).length, 0)
  const incident = await create(
    'incident',
    { fields: { Impact: 'Enterprise', Urgency: 'Immediate' } },
    8,
  )
  assert.equal((await call('records/' + incident.id)).group, 'Infrastructure')
  const tasks = await children(incident)
  assert.equal(tasks.length, 1)
  const run = (await desk()).runs[0]
  assert.equal(run.record, incident.id)
  assert.deepEqual(run.outputs, [tasks[0].id])
  assert.equal((await desk(8)).runs.length, 0)
  const history = await call('records/' + incident.id + '/history')
  assert.ok(history.events.some((e: { text: string }) => e.text === opt.spec.notice))
  const v2 = await publish({ ...modified, version: live.version })
  const versions = await call('automations/' + id + '/versions')
  assert.deepEqual(
    versions.map((v: Automation) => v.spec.route),
    ['Security', 'Infrastructure'],
  )
  await assert.rejects(call('automations/' + id + '/versions', undefined, 8))
  const active = await create('incident', { priority: 1 })
  assert.equal(active.group, 'Security')
  assert.equal((await desk()).runs[0].revision, 2)
  await post('pause', { id, version: v2.version })
  assert.equal((await children(await create('incident', { priority: 1 }))).length, 0)
})
test('P13 · Resolving twice produces one follow-up and one receipt', async () => {
  const live = await publish(rule('incident.resolved'))
  let record = await create('incident', { priority: 1 })
  for (let i = 0; i < 2; i++) {
    record = await patch(record, { to: 'In progress' })
    record = await patch(record, { to: 'Resolved', note: 'Network restored' })
  }
  assert.equal((await children(record)).length, 1)
  assert.equal((await desk()).runs.filter((r) => r.automation === live.id).length, 1)
})
test('P13 · Onboarding adds private work and skips other journey types', async () => {
  await publish(rule('journey.onboarding'))
  const open = (Event: string) => create('journey', { fields: { Employee: people[8].name, Event } })
  const onboarding = await open('Onboarding')
  const tasks = await children(onboarding)
  assert.equal(tasks.length, 4)
  assert.ok(tasks.every((t) => t.table === 'hr_task' && t.group === 'People Ops'))
  const extra = tasks.find((t) => t.title === 'Confirm the first-week buddy')!
  assert.ok(extra)
  await assert.rejects(call('records/' + extra.id, undefined, 2))
  assert.equal((await children(await open('Offboarding'))).length, 3)
})
test('P13 · Order boundary, full receipt and invoice tasks preserve financial approvals', async () => {
  const opt = rule('purchase.review')
  const trial = await checked(opt)
  await publish(rule('purchase.received'))
  await assert.rejects(post('activate', trial), /Test this version/)
  await publish(opt)
  await publish(rule('invoice.received'))
  const review = async (price: string) =>
    patch(
      await create('purchase', { fields: { Product: 'Chairs', Quantity: '2', 'Unit price': price } }),
      { to: 'Review' },
    )
  assert.equal((await children(await review('2500'))).length, 0)
  const po = await review('2501')
  assert.equal(po.approval, 'Pending')
  assert.equal((await children(po)).length, 1)
  const ordered = await patch(po, { decision: 'Approved' })
  assert.equal((await children(ordered)).length, 1)
  const received = await patch(ordered, { to: 'Received' })
  assert.equal((await children(received)).length, 2)
  const invoice = await create('invoice', { fields: { 'Purchase order': received.id, Amount: '5002' } })
  assert.equal((await children(invoice)).length, 1)
  assert.notEqual(invoice.state, 'Paid')
  assert.equal((await children(await create('invoice', { fields: { Amount: '2000' } }))).length, 0)
})
test('P13 · Signed-in HTTP roles distinguish model discovery from publishing and running work', async (t) => {
  const app = await fixture()
  t.after(() => app.close())
  const origin = 'https://workspace.example.org'
  const request = async (path: string, body?: object, cookie = '') =>
    app.send({
      url: origin + '/api/' + path,
      method: body ? 'POST' : 'GET',
      headers: { origin, 'content-type': 'application/json', cookie },
      body: body ? JSON.stringify(body) : undefined,
    })
  const login = async (name: string) =>
    (await request('session', { key: 'test-' + name })).headers['Set-Cookie'].split(';')[0]
  const admin = await login('operator'),
    employee = await login('requester'),
    agent = await login('fulfiller')
  assert.equal((await request('automations')).status, 401)
  const models = JSON.parse((await request('capabilities', undefined, agent)).body.toString())
  assert.deepEqual(models.map((m: { key: string }) => m.key).sort(), ['incident', 'task'])
  assert.equal((await request('automations/catalog', undefined, employee)).status, 200)
  const opt = rule('incident.created', { priority: 3 })
  const test = await request('automations', { ...opt, action: 'test' }, admin)
  assert.equal(test.status, 200, test.body.toString().slice(0, 180))
  const activate = { ...opt, action: 'activate', stamp: JSON.parse(test.body.toString()).stamp }
  assert.equal((await request('automations', activate, employee)).status, 403)
  assert.equal((await request('automations', activate, admin)).status, 200)
  const record = await request('records/incident', { title: 'Practice outage', priority: 1 }, employee)
  assert.equal(record.status, 200, record.body.toString().slice(0, 180))
  const runs = JSON.parse((await request('automations', undefined, admin)).body.toString()).runs
  assert.equal(runs.length, 1)
  assert.equal(runs[0].record, JSON.parse(record.body.toString()).id)
})
test('P13 · A saved rule survives restart, runs for distinct events and rolls back with the source', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'galactique-automation-'))
  let store = await database(dir)
  const send = (path: string, data?: object) =>
    dispatch(store, people[0], url(path), data ? 'POST' : 'GET', data)
  try {
    const spec = localDraft(
      'If a P1 incident comes in, assign it to the Security team and create a task for Service Desk to confirm the impact.',
    ).automation!
    assert.equal(spec.tasks[0].title, 'confirm the impact')
    const options = { id: crypto.randomUUID(), version: 0, spec }
    const { stamp } = await send('automations', { ...options, action: 'test' })
    await send('automations', { ...options, action: 'activate', stamp })
    await store.close()
    store = await database(dir)
    const draft = { title: 'Dispatch offline', priority: 1 }
    const { Platform } = await import('../server/platform.ts')
    await assert.rejects(
      store.transaction(async (q) => {
        const app = await new Platform(q, people[0]).load()
        const r = await app.create('incident', draft)
        assert.equal(r.group, 'Security')
        assert.ok(app.items.some((t) => t.parent === r.id))
        throw Error('Cancel save')
      }),
      /Cancel save/,
    )
    assert.equal((await send('automations')).runs.length, 0)
    assert.equal((await send('records?table=task')).length, 0)
    for (const title of ['North', 'West']) await send('records/incident', { ...draft, title })
    assert.equal((await send('automations')).runs.length, 2)
    assert.equal((await send('records?table=task')).length, 2)
  } finally {
    await store.close()
    await rm(dir, { recursive: true, force: true })
  }
})
