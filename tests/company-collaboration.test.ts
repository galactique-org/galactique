import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agent } from '../server/agent.ts'
import { people } from '../shared/model.ts'
import type { Thread } from '../shared/agent.ts'
import { setup, alex, ada, sam, other } from './company-fixture.ts'
const archive = (items: object[]) => ({ manifest: btoa(JSON.stringify(items)) })
const date = '2027-04-27'
const revision = (text: string) => ({ text, author: 'Imported sender', date })
const file = {
  id: 'REPORT',
  type: 'Document',
  title: 'Roadmap',
  audience: 'Team',
  history: [revision('Original text'), { ...revision('Final report'), bytes: btoa('Original bytes') }],
}
function assistant(db: Awaited<ReturnType<typeof setup>>['db'], name: string) {
  const actor = people.find((p) => p.name === name)!
  const url = (path: string) => new URL('https://example.invalid/api/agent' + path)
  const ask = async (prompt: string) =>
    (await agent(
      db,
      actor,
      url(''),
      'POST',
      { prompt },
      {
        model: 'unused',
        respond: async () => {
          throw Error('Unexpected provider call')
        },
      },
    )) as Thread
  const apply = (t: Thread) =>
    agent(db, actor, url('/' + t.id), 'POST', { action: 'apply', version: t.version })
  return { ask, apply }
}
test('Mailbox import preserves recurring exceptions, delegated versions, file bytes, retry and holds after rename', async (t) => {
  const { call, desk, advance } = await setup(t)
  const d = desk('mail')
  await d.action(alex, 'start', { name: 'Operations', days: '8' })
  const items = [
    file,
    {
      id: 'MAIL',
      type: 'Mail',
      title: 'Update',
      audience: 'Guests',
      history: [revision('Weekly message')],
    },
    {
      id: 'PLAN',
      type: 'Meeting',
      title: 'Planning',
      audience: 'Team',
      history: [revision('Meeting')],
      weeks: 3,
      exceptions: [{ occurrence: '2027-05-04', moved: '2027-05-05' }],
    },
  ]
  await d.action(alex, 'import', archive(items))
  await d.action(alex, 'import', archive(items))
  await assert.rejects(
    d.action(
      alex,
      'import',
      archive([
        { ...file, id: 'NEW' },
        { ...file, title: 'Different' },
      ]),
    ),
    /conflicts/,
  )
  await d.action(alex, 'delegate', { name: ada, role: 'Delegate' })
  await d.action(alex, 'rename', { name: 'Operations 2' })
  const imported = await d.read(ada)
  assert.equal(imported.title, 'Operations 2')
  assert.equal(imported.facts.Visible, 3)
  assert.match(JSON.stringify(imported), /Original text.*Final report.*2027-05-05/)
  const hash = imported.rows.find((r) => r.file)!.file
  const path = 'company?kind=mail&code=T1&file=' + hash
  assert.equal(atob((await call(ada, path)).bytes), 'Original bytes')
  await assert.rejects(call(other, path), /unavailable/)
  await d.action(ada, 'move', { item: 'PLAN', occurrence: '2027-05-11' })
  assert.match(JSON.stringify(await d.read(ada)), /Canceled/)
  await d.action(alex, 'hold', { proof: 'REVIEW' })
  await d.action(ada, 'remove', { item: 'REPORT' })
  await assert.rejects(call(ada, path), /unavailable/)
  assert.equal(atob((await call(alex, path)).bytes), 'Original bytes')
  advance(6)
  assert.equal((await d.read(ada)).facts.Visible, 0)
  assert.match(JSON.stringify(await d.read(alex)), /Held/)
  await d.action(alex, 'hold', { proof: 'RELEASE' })
  await assert.rejects(call(alex, path), /unavailable/)
})
test('Guest channel versions, retention, revocation and agent handoff suppress sensitive content', async (t) => {
  const { db, desk, call, advance } = await setup(t)
  const d = desk('channels')
  await d.action(alex, 'start', { name: 'PRIVATE', days: '10' })
  await d.action(
    alex,
    'import',
    archive([
      file,
      {
        id: 'PUBLIC',
        type: 'Message',
        title: 'Announcement',
        audience: 'Guests',
        history: [
          revision('Original confidential draft'),
          { ...revision('Public version'), bytes: btoa('Old file') },
        ],
      },
    ]),
  )
  await d.action(alex, 'delegate', { name: sam, role: 'Guest' })
  const old = await d.read(sam)
  assert.doesNotMatch(JSON.stringify(old), /confidential|Roadmap|Original text/)
  const hash = old.rows[0].file
  await d.action(alex, 'edit', { item: 'PUBLIC', text: 'New announcement' })
  assert.doesNotMatch(JSON.stringify(await d.read(sam)), /Public version|Old file/)
  await assert.rejects(call(sam, 'company?kind=channels&code=T1&file=' + hash), /unavailable/)
  await assert.rejects(d.action(sam, 'post'), /unavailable/)
  const { ask } = assistant(db, sam)
  const result = await ask('Review company channels')
  assert.equal(result.messages[0].handoff?.kind, 'business')
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|confidential|announcement|Roadmap|Original text/)
  advance(2)
  assert.equal((await d.read(sam)).facts.Visible, 1)
  await d.action(alex, 'retention', { days: '5' })
  assert.equal((await d.read(sam)).rows.length, 0)
  await d.action(alex, 'revoke', { name: sam })
  await assert.rejects(d.read(sam), /unavailable/)
  assert.match((await ask('Review company channels')).messages[0].answer, /0 visible/)
})
test('Agent uses the same local workflow validator for preview, confirmation, permissions and stale proposals', async (t) => {
  const { db, desk } = await setup(t)
  const { ask, apply } = assistant(db, sam)
  const d = desk('production')
  await d.action(alex, 'start', { title: 'Frame', target: '3', operator: sam })
  await d.action(alex, 'part', { part: 'WOOD', per: '2' })
  const prompt = 'Company receive T1 WOOD PLANK 6'
  await assert.rejects(assistant(db, ada).ask(prompt), /unavailable/)
  const preview = await ask(prompt)
  assert.equal(preview.messages[0].status, 'proposed')
  assert.equal((await d.read(sam)).status, 'Shortage')
  await d.action(alex, 'part', { part: 'NAIL', per: '1' })
  await assert.rejects(apply(preview), /changed/)
  await apply(await ask(prompt))
  assert.match(JSON.stringify(await d.read(sam)), /6 of 6 left/)
  const a = desk('admissions')
  await a.action(alex, 'start', { title: 'Technical training', places: '2', requirement: 'Resume' })
  await apply(await ask('Company apply T1'))
  assert.equal((await a.read(sam)).status, 'Incomplete')
  const inbox = await ask('Show my company work')
  assert.match(inbox.messages[0].answer, /1 records? with a review/)
  assert.doesNotMatch(JSON.stringify(inbox), /Technical training|Resume/)
})

test('Channel follow-up creates one independent task and respects both permissions', async (t) => {
  const { desk, call, db } = await setup(t)
  const d = desk('channels')
  await d.action(alex, 'start', { name: 'Private delivery team', days: '10' })
  await d.action(alex, 'post', {
    id: 'FREIGHT',
    type: 'Message',
    audience: 'Guests',
    title: 'Carrier dispute',
    text: 'Internal conversation',
    bytes: btoa('Original file'),
  })
  const values = { item: 'FREIGHT', title: 'Check delivery status' }
  await d.action(alex, 'delegate', { name: other, role: 'Guest' })
  await d.action(alex, 'delegate', { name: sam, role: 'Delegate' })
  await assert.rejects(d.action(other, 'task', values), /unavailable/)
  await assert.rejects(d.action(sam, 'task', values), /unavailable/)
  await d.action(alex, 'delegate', { name: other, role: 'Reader' })
  await assert.rejects(d.action(other, 'task', values), /unavailable/)
  await d.action(alex, 'delegate', { name: other, role: 'Delegate' })
  const version = (await d.read(other)).version
  const token = crypto.randomUUID()
  await d.action(other, 'task', values, version, token)
  await d.action(other, 'task', values, version, token)
  await assert.rejects(d.action(alex, 'task', values, version), /changed/)
  await assert.rejects(d.action(alex, 'task', values), /unavailable/)
  const task = (await d.read(alex)).rows[0].task!
  assert.match(task, /^TASK\d+$/)
  const rows = await db.transaction((q) =>
    q("SELECT id FROM galactique_records WHERE entity='task' AND doc->>'title'=$1", [values.title]),
  )
  assert.deepEqual(rows, [{ id: task }])
  const record = await call(alex, 'records/' + task)
  assert.equal(record.title, values.title)
  assert.equal(record.openedBy, other)
  assert.doesNotMatch(
    JSON.stringify(record),
    /Private delivery|FREIGHT|dispute|Internal conversation|Original file/,
  )
  assert.equal(record.description, '')
  assert.equal((await d.read(sam)).rows[0].task, undefined)
  await assert.rejects(call(sam, 'records/' + task), /unavailable/)
  await d.action(alex, 'delegate', { name: other, role: 'Guest' })
  assert.equal(JSON.stringify(await d.read(other)).includes(task), false)
  await d.action(alex, 'edit', { item: 'FREIGHT', text: 'Corrected statement' })
  assert.equal((await d.read(alex)).rows.filter((r) => r.task === task).length, 1)
  await d.action(alex, 'hold', { proof: 'CHECK' })
  await d.action(alex, 'remove', { item: 'FREIGHT' })
  assert.equal(JSON.stringify(await d.read(alex)).includes(task), false)
  assert.equal((await call(alex, 'records/' + task)).title, values.title)
})

test('Mail, documents and meeting series allow follow-up only on visible items', async (t) => {
  const { desk, advance } = await setup(t)
  const d = desk('mail')
  await d.action(alex, 'start', { name: 'Office', days: '5' })
  await d.action(
    alex,
    'import',
    archive([
      file,
      { ...file, id: 'NOTE', type: 'Mail' },
      { ...file, id: 'PLAN', type: 'Meeting', weeks: 3 },
    ]),
  )
  for (const item of ['NOTE', 'PLAN'])
    await d.action(alex, 'task', { item, title: 'Follow up on ' + item })
  const view = await d.read(alex)
  assert.equal(view.rows.filter((r) => r.task).length, 2)
  await assert.rejects(d.action(alex, 'task', { item: 'PLAN', title: 'Duplicate' }), /current option/)
  assert.deepEqual(view.actions.find((a) => a.id === 'task')!.fields[0].options, [
    ['REPORT', 'REPORT · Roadmap'],
  ])
  await d.action(alex, 'hold', { proof: 'REVIEW' })
  advance(3)
  assert.equal(
    (await d.read(alex)).rows.some((r) => r.task),
    false,
  )
  await assert.rejects(d.action(alex, 'task', { item: 'REPORT', title: 'Too late' }), /unavailable/)
})
