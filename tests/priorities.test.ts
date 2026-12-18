import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { agent } from '../server/agent.ts'
import { dayAt, priorityIntent } from '../server/priorities.ts'
import { database } from '../server/storage.ts'
import type { Store } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { people, hour } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'
let db: Store
before(async () => {
  db = await database('memory://')
})
after(async () => db.close())
const url = (p: string) => new URL('/api/' + p, 'http://localhost')
const question = 'what are my top priority work to do today'
const ask = async (prompt = question, person = 0) => {
  const t = (await agent(db, people[person], url('agent'), 'POST', {
    prompt,
    local: true,
    zone: 'America/Los_Angeles',
  })) as any
  return t.messages[0]
}
const create = (body: object, table = 'task') =>
  dispatch(db, people[0], url('records/' + table), 'POST', { title: 'Demo', ...body })
const move = (r: Item, to: string) =>
  dispatch(db, people[0], url('records/' + r.id), 'PATCH', { version: r.version, to })
test('Exact beta question returns the empty work result without a provider or a change', async () => {
  const m = await ask()
  assert.match(m.answer, /no open assignments/)
  assert.deepEqual(m.tools, ['find'])
  assert.deepEqual(m.plan, [])
  assert.deepEqual(m.sources, [])
})
test('Prioritize the entire actionable queue including eligible approvals and exclude unrelated or closed work', async () => {
  const owner = people[0].name
  const critical = await create({ owner, title: 'Old critical', priority: 1 })
  const late = await create({ owner, title: 'Past target', priority: 3 })
  await db.transaction((q) =>
    q("UPDATE galactique_records SET doc=jsonb_set(doc,'{due}',to_jsonb($1::bigint)) WHERE id=$2", [
      Date.now() - hour,
      late.id,
    ]),
  )
  const closed = await create({ owner, priority: 1, title: 'Finished' })
  await move(await move(closed, 'In progress'), 'Completed')
  await create({ owner: people[2].name, title: 'Different owner', priority: 1 })
  for (let i = 0; i < 15; i++) await create({ owner, title: 'Recent ' + i, priority: 4 })
  const approval = await move(
    await create({ title: 'Decision needed', priority: 3 }, 'vendor'),
    'Review',
  )
  const m = await ask()
  assert.equal(m.sources.length, 5)
  assert.deepEqual(
    m.sources.slice(0, 3).map((s: any) => s.id),
    [critical.id, late.id, approval.id],
  )
  assert.match(m.answer, /Review for approval/)
  assert.match(m.answer, /Top 5 of 18/)
  assert.match(m.answer, /America\/Los_Angeles/)
  assert.doesNotMatch(m.answer, /Finished|Different owner/)
  assert.equal((await ask('What are my top 2 priorities?')).sources.length, 2)
  assert.deepEqual(
    (await ask('What is overdue for me today?')).sources.map((x: any) => x.id),
    [late.id],
  )
  const other = await ask('What should I focus on today?', 2)
  assert.match(other.answer, /Different owner/)
  assert.doesNotMatch(other.answer, /Past target|Decision needed/)
})
test('Date windows follow the viewer’s time zone and daylight saving changes', async () => {
  const zone = 'America/Los_Angeles'
  for (const [date, len] of [
    ['2026-03-08', 23],
    ['2026-11-01', 25],
  ] as const) {
    const { start, end } = dayAt(Date.parse(date + 'T12:00Z'), zone)
    assert.equal(end - start, len * hour)
  }
  const { start, end } = dayAt(Date.now(), zone)
  for (const [title, due] of [
    ['First minute', start],
    ['Last minute', end - 1],
    ['Tomorrow', end],
  ] as const) {
    const r = await create({ owner: people[2].name, title, priority: 2 })
    await db.transaction((q) =>
      q("UPDATE galactique_records SET doc=jsonb_set(doc,'{due}',to_jsonb($1::bigint)) WHERE id=$2", [
        due,
        r.id,
      ]),
    )
  }
  const m = await ask('What is due today?', 2)
  assert.match(m.answer, /First minute/)
  assert.match(m.answer, /Last minute/)
  assert.doesNotMatch(m.answer, /Tomorrow/)
})
test('Personal, team and portal work stay separate', async () => {
  assert.deepEqual(priorityIntent('What are my team’s top 3 priorities?'), {
    scope: 'team',
    window: 'top',
    limit: '3',
  })
  assert.equal(priorityIntent("What's overdue?")?.window, 'overdue')
  assert.equal(priorityIntent('What is on my plate?')?.scope, 'personal')
  assert.equal(priorityIntent('What should our team do first?')?.scope, 'team')
  assert.equal(priorityIntent('Close my urgent ticket'), undefined)
  const personal = await ask('What are my priorities?', 8)
  assert.doesNotMatch(personal.answer, /Old critical/)
  await assert.rejects(dispatch(db, people[8], url('priorities?scope=team'), 'GET', null), /Internal/)
  await assert.rejects(
    dispatch(db, people[15], url('priorities'), 'GET', null),
    /Unavailable in this portal/,
  )
  await assert.rejects(dispatch(db, people[0], url('priorities?zone=invalid'), 'GET', null), /time zone/)
  const external = await ask(question, 15)
  assert.match(external.answer, /portal records/)
})
