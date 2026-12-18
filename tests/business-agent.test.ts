import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agent } from '../server/agent.ts'
import type { Brain } from '../server/agent.ts'
import { database } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { people } from '../shared/model.ts'
import type { Person } from '../shared/model.ts'

test('Local business commands preview real changes, reject stale approvals and exclude local answers from provider history', async (t) => {
  const db = await database('memory://')
  t.after(() => db.close())
  t.mock.method(Date, 'now', () => Date.parse('2027-01-01T12:00:00Z'))
  const [admin, manager, , , , , , , worker] = people
  const seller = people.find((p) => p.name === 'Jordan Cole')!
  const url = (path: string) => new URL('/api/' + path, 'https://example.invalid')
  const call = (user: Person, path: string, body?: object, method = body ? 'POST' : 'GET') =>
    dispatch(db, user, url(path), method, body)
  const brain: Brain = {
    model: 'unused',
    respond: async () => {
      throw Error('Unexpected provider use')
    },
  }
  const ask = (user: Person, prompt: string): Promise<any> =>
    agent(db, user, url('agent'), 'POST', { prompt }, brain)
  const apply = (user: Person, r: { id: string; version: number }): Promise<any> =>
    agent(db, user, url('agent/' + r.id), 'POST', { action: 'apply', version: r.version })
  await call(admin, 'staffing', {
    action: 'position',
    code: 'A1',
    title: 'Analyst',
    manager: manager.name,
    team: 'Operations',
  })
  const registered = await call(admin, 'staffing', {
    action: 'hire',
    account: worker.name,
    seat: 'A1',
    since: '2026-01-01',
  })
  await call(admin, 'staffing', {
    action: 'grant',
    year: 2027,
    worker: registered.id,
    days: 10,
    holidays: [],
  })
  const balance = await ask(worker, 'How much leave do I have?')
  assert.match(balance.messages[0].answer, /10 days available/)
  const preview = await ask(worker, 'Request leave from 2027-01-04 through 2027-01-05')
  assert.match(preview.messages[0].answer, /2 working days/)
  assert.equal((await call(worker, 'staffing')).requests.length, 0)
  await call(worker, 'staffing', {
    action: 'request',
    start: '2027-02-01',
    end: '2027-02-01',
    id: crypto.randomUUID(),
  })
  await assert.rejects(apply(worker, preview), /Balance or manager changed/)
  const fresh = await ask(worker, 'Request leave from 2027-01-04 through 2027-01-05')
  const done = await apply(worker, fresh)
  await assert.rejects(apply(worker, fresh), /already handled/)
  assert.equal((await call(worker, 'staffing')).requests.length, 2)
  await agent(
    db,
    worker,
    url('agent/' + done.id),
    'POST',
    { prompt: 'Hello', version: done.version },
    {
      model: 'test',
      respond: async ({ history }) => {
        assert.deepEqual(JSON.parse(history).previous, [])
        return { answer: 'Hi', plan: [] }
      },
    },
  )
  await assert.rejects(
    agent(
      db,
      worker,
      url('agent'),
      'POST',
      { prompt: 'Hello' },
      { model: 'test', respond: async () => ({ answer: 'test', plan: fresh.messages[0].plan }) },
    ),
    /Use local business commands/,
  )
  let lead = await call(seller, 'records/lead', {
    title: 'New deal',
    fields: { Company: 'Example', Contact: 'Taylor', Email: 't@example.org' },
  })
  for (const to of ['Contacted', 'Qualified'])
    lead = await call(seller, 'records/' + lead.id, { version: lead.version, to }, 'PATCH')
  const prompt = 'Convert ' + lead.id + ' with deal 4500.50 closing 2027-02-28 at 40%'
  assert.equal((await ask(worker, prompt)).messages[0].plan.length, 0)
  const convert = await ask(seller, prompt)
  assert.equal(convert.messages[0].plan[0].action, 'convertLead')
  assert.equal((await call(seller, 'revenue')).contacts.length, 0)
  await apply(seller, convert)
  const projected = await ask(seller, 'Show sales forecast 2027-02')
  assert.match(projected.messages[0].answer, /1,800.20/)
  assert.equal(projected.messages[0].sources.length, 1)
  const incident = await call(admin, 'records/incident', {
    title: 'Printer problem',
    requester: worker.name,
  })
  assert.match(
    (await ask(worker, 'Explain service clock for ' + incident.id)).messages[0].answer,
    /Continuous service hours/,
  )
  const controller = people.find((p) => p.name === 'Zoe Brooks')!
  await call(admin, 'ledger', {
    action: 'create',
    book: 'WEST',
    controller: controller.name,
    title: 'Test',
    period: '2027-01',
    currency: 'USD',
  })
  assert.match(
    (await ask(controller, 'Show trial balance for WEST')).messages[0].answer,
    /Posted debits 0.00/,
  )
  assert.match(
    (await ask(worker, 'Show trial balance for WEST')).messages[0].answer,
    /access is required/,
  )
})
