import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/storage.ts'
import type { Store } from '../server/storage.ts'
import { agent } from '../server/agent.ts'
import type { Brain } from '../server/agent.ts'
import { openAI } from '../server/openai.ts'
import { people } from '../shared/model.ts'
import type { Person } from '../shared/model.ts'
import { suggestions } from '../shared/agent.ts'
import { dispatch } from '../server/router.ts'
let db: Store
const [admin, reviewer, desk, , , , , , sam] = people,
  dev = people.at(-1)!
const url = (path: string) => new URL('/api/' + path, 'http://localhost')
const call = (u: Person, body?: unknown, id = '', brain?: Brain): Promise<any> =>
  agent(db, u, url('agent' + (id ? '/' + id : '')), body ? 'POST' : 'GET', body, brain)
const act = (u: Person, t: any, action = 'apply') => call(u, { version: t.version, action }, t.id)
const get = (path: string) => dispatch(db, admin, url(path), 'GET', null)
before(async () => {
  db = await database('memory://')
})
after(async () => db.close())
for (const who of [admin, reviewer, desk, sam, dev]) {
  for (const prompt of suggestions(who))
    test(who.role + ' · ' + prompt, async () => {
      const t = await call(who, { prompt })
      const m = t.messages[0]
      assert.ok(m.answer && !m.answer.startsWith('Local mode'))
      if (m.plan.length) {
        const next = await act(who, t)
        assert.equal(next.messages[0].status, 'applied')
        assert.ok(next.messages[0].results[0].label)
      }
    })
}
test('Incident migration uses a local administrator handoff even with a configured provider', async () => {
  const brain: Brain = {
    model: 'unused',
    respond: async () => {
      throw Error('Provider should not be called')
    },
  }
  const prompt = 'Assess an incident migration'
  const reply = (await call(admin, { prompt }, '', brain)).messages[0]
  assert.equal(reply.provider, 'Local')
  assert.deepEqual(reply.handoff, { kind: 'migration' })
  assert.deepEqual(reply.plan, [])
  const other = (await call(sam, { prompt }, '', brain)).messages[0]
  assert.equal(other.handoff, undefined)
  assert.match(other.answer, /administrator/)
})
test('Proposals are private, reversible before confirmation and single use', async () => {
  const prompt = 'Report an issue with my laptop screen'
  const count = async () => (await get('query?table=incident')).total
  const prior = await count(),
    t = await call(sam, { prompt })
  assert.equal(await count(), prior)
  await assert.rejects(call(desk, undefined, t.id), /unavailable/)
  await assert.rejects(call({ ...sam, role: 'admin' }, undefined, t.id), /unavailable/)
  await assert.rejects(call(sam, { version: 1, prompt }, t.id), /dismiss/)
  await assert.rejects(call(sam, { version: 1, action: 'apply', plan: [] }, t.id))
  await act(sam, t, 'dismiss')
  assert.equal(await count(), prior)
  await assert.rejects(act(sam, t), /already handled/)
  const next = await call(sam, { version: 2, prompt }, t.id)
  const result = await Promise.allSettled([act(sam, next), act(sam, next)])
  assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal(await count(), prior + 1)
})
test('Responses API loop passes only authorized data, supports review and rejects stale writes atomically', async () => {
  const ticket = await dispatch(db, admin, url('records/incident'), 'POST', { title: 'VPN outage' })
  let n = 0
  const brain = openAI('test-only', 'mock-model', async (url, req) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    const body = JSON.parse(String(req!.body))
    assert.equal(body.store, false)
    assert.equal(req!.redirect, 'error')
    assert.equal(new Headers(req!.headers).get('authorization'), 'Bearer test-only')
    assert.ok(!JSON.stringify(body).includes('test-only'))
    assert.equal(body.tools[0].strict, true)
    if (!n++)
      return Response.json({
        status: 'completed',
        usage: { input_tokens: 1000, input_tokens_details: { cached_tokens: 200 }, output_tokens: 80 },
        output: [
          {
            type: 'function_call',
            name: 'lookup',
            call_id: 'find-one',
            arguments: JSON.stringify({ operation: 'record', args: JSON.stringify({ id: ticket.id }) }),
          },
        ],
      })
    const result = body.input.at(-1)
    assert.equal(result.call_id, 'find-one')
    assert.equal(JSON.parse(result.output).title, ticket.title)
    const steps = [
      { action: 'create', target: 'task', data: JSON.stringify({ title: 'Remediate' }) },
      {
        action: 'edit',
        target: ticket.id,
        data: JSON.stringify({ version: ticket.version, patch: { owner: admin.name } }),
      },
    ]
    return Response.json({
      status: 'completed',
      usage: { input_tokens: 1300, output_tokens: 200 },
      output: [
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({ answer: 'Please confirm both actions.', steps }),
            },
          ],
        },
      ],
    })
  })
  const t = await call(admin, { prompt: 'Investigate and assign' }, '', brain)
  assert.equal(n, 2)
  const stats = await get('specialists')
  assert.deepEqual(stats.usage, [
    { model: 'mock-model', requests: 2, input: 2300, cached: 200, output: 280, missing: 0 },
  ])
  assert.ok(!JSON.stringify(stats).includes('Investigate and assign'))
  assert.equal(t.messages[0].provider, 'OpenAI')
  assert.equal(t.messages[0].sources[0].id, ticket.id)
  const before = (await get('query?table=task')).total
  await dispatch(db, admin, url('records/' + ticket.id), 'PATCH', {
    version: ticket.version,
    note: 'New status',
  })
  await assert.rejects(act(admin, t))
  assert.equal((await get('query?table=task')).total, before)
})
test('Untrusted provider output has no extra privileges', async () => {
  const fake = (action: string, data: object): Brain => ({
    model: 'mock',
    respond: async () => ({ answer: 'act', plan: [{ action, target: '', data }] }),
  })
  for (const action of ['publish', 'model', 'flow', 'delete', 'arbitrary', 'edit'])
    await assert.rejects(call(sam, { prompt: 'execute' }, '', fake(action, {})))
  const failed = openAI(
    'test-only',
    'mock',
    async () => new Response('provider-secret', { status: 401 }),
  )
  await assert.rejects(call(sam, { prompt: 'lookup' }, '', failed), {
    message: 'The provider rejected the server credential.',
  })
  const unavailable = openAI('test-only', 'mock', async () => {
    throw new Error('Network transport error containing test-only')
  })
  await assert.rejects(call(sam, { prompt: 'lookup' }, '', unavailable), {
    message: 'OpenAI is unreachable or timed out. No changes applied.',
  })
  const local = await call(sam, { prompt: 'Show my requests', local: true }, '', failed)
  assert.equal(local.messages[0].provider, 'Local')
})
test('A developer cannot revise someone else’s application', async () => {
  const spec = await get('apps/dev-site-opening')
  const next = { ...spec, revision: 2 }
  await assert.rejects(
    dispatch(db, { ...dev, name: 'Another developer' }, url('apps'), 'POST', next),
    /owner/,
  )
  assert.equal((await dispatch(db, dev, url('apps'), 'POST', next)).revision, 2)
})
test('Workflow changes invalidate previews instead of silently adding new effects', async () => {
  const preview = await call(sam, { prompt: 'Report an issue with the scanner' })
  assert.equal(preview.messages[0].impact[0].table, 'incident')
  await dispatch(db, admin, url('flows'), 'POST', {
    name: 'Routing update',
    table: 'incident',
    when: 'created',
    condition: '',
    equals: '',
    active: true,
    actions: [{ kind: 'route', value: 'Infrastructure' }],
  })
  await assert.rejects(act(sam, preview), /configuration changed/)
  const updated = await call(sam, { prompt: 'Report an issue with the scanner' })
  assert.equal(updated.messages[0].impact[0].group, 'Infrastructure')
})
test('Read-only specialists send an answer-only schema and advertise only the selected lookup tools', async () => {
  const s = await dispatch(db, admin, url('specialists'), 'POST', {
    name: 'Service reader',
    version: 0,
    group: desk.group,
    tools: ['find'],
    actions: [],
    enabled: true,
    instructions: 'Review incidents',
    starter: 'Show open incidents',
  })
  const propose = (output: object) =>
    call(
      desk,
      { prompt: 'Check for updates', specialist: { id: s.id, version: s.version } },
      '',
      openAI('test-only', 'reader', async (_, req) => {
        const data = JSON.parse(String(req?.body))
        assert.deepEqual(data.tools[0].parameters.properties.operation.enum, ['find'])
        assert.deepEqual(data.text.format.schema.required, ['answer'])
        assert.equal(data.text.format.schema.properties.steps, undefined)
        return Response.json({
          status: 'completed',
          output: [
            { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(output) }] },
          ],
        })
      }),
    )
  const t = await propose({ answer: 'Can you clarify?' })
  assert.equal(t.messages[0].status, 'answered')
  await assert.rejects(
    propose({ answer: 'unexpected', steps: [{ action: 'create', target: 'incident', data: '{}' }] }),
    /valid response/,
  )
})
test('Workflow descriptions draft parallel steps, test a real launch without side effects and require approval to publish', async () => {
  const prompt =
    'Build a workflow called Move day: Check cabling alongside Prepare desks [workplace], then Confirm arrival'
  const t = await call(admin, { prompt, local: true })
  const m = t.messages[0]
  assert.equal(m.status, 'proposed')
  const spec = m.plan[0].data
  assert.deepEqual(
    spec.steps.map((s: any) => s.after),
    [[], [], [0, 1]],
  )
  assert.equal(spec.steps[1].model, 'workplace')
  const post = (who: Person) => dispatch(db, who, url('test-app'), 'POST', spec)
  const before = await get('query?status=open')
  await assert.rejects(post(sam), /Administrator/)
  const rows = await post(admin)
  assert.deepEqual(
    rows.map((s: any) => s.state),
    ['Active', 'Active', 'Waiting'],
  )
  assert.equal((await get('query?status=open')).total, before.total)
  await assert.rejects(get('apps/dev-move-day'), /unavailable/)
  assert.equal((await act(admin, t)).messages[0].status, 'applied')
  assert.equal((await get('apps/dev-move-day')).steps.length, 3)
  assert.equal((await get('runs?app=dev-move-day')).length, 0)
  assert.deepEqual((await call(sam, { prompt })).messages[0].plan, [])
})

test('Agent offers a reviewed calendar export and recommends a scoped assignment without executing it', async () => {
  const create = (table: string, data: object) =>
    dispatch(db, admin, url('records/' + table), 'POST', data)
  const task = await create('task', { title: 'Redistribute', group: 'Service Desk', owner: admin.name })
  const request = await call(admin, { prompt: 'Delegate ' + task.id })
  assert.equal(request.messages[0].handoff.kind, 'transfer')
  const result = await get('procedures/' + task.id)
  assert.equal(result.to, desk.name)
  assert.equal((await get('records/' + task.id)).owner, admin.name)
  await assert.rejects(
    dispatch(db, admin, url('procedures'), 'POST', {
      action: 'propose',
      tasks: [task.id],
      to: desk.name,
      suggestedVersion: task.version + 1,
    }),
    /workload changed/,
  )
  const visit = await create('visit', {
    title: 'Follow up',
    fields: { Start: '2035-04-01T01:00', End: '2035-04-01T03:00' },
  })
  const event = await call(admin, { prompt: 'Add ' + visit.id + ' to my calendar' })
  assert.deepEqual(event.messages[0].handoff, { id: visit.id, kind: 'calendar' })
})
