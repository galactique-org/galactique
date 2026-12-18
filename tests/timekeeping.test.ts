import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { people } from '../shared/model.ts'
import type { Times } from '../shared/timekeeping.ts'
import { agent } from '../server/agent.ts'

test('Shift eligibility, overnight work, manager decisions and correction-only payroll batches', async (t) => {
  const db = await database('memory://')
  t.after(() => db.close())
  let now = Date.parse('2027-03-29T12:00Z')
  t.mock.method(Date, 'now', () => now)
  const hr = 'Taylor Singh',
    manager = 'Maya Chen',
    first = 'Sam Taylor',
    second = 'Ada Young',
    third = 'Priya Shah',
    other = 'James Wilson'
  const person = (n: string) => people.find((p) => p.name === n)!
  const call = (actor: string, body?: object, path = 'timekeeping') =>
    dispatch(
      db,
      person(actor),
      new URL('/api/' + path, 'https://example.invalid'),
      body ? 'POST' : 'GET',
      body,
    )
  const read = async (actor: string, period = '2027-03'): Promise<Times> =>
    call(actor, undefined, 'timekeeping?period=' + period)
  const create = async (account: string, code: string) => {
    await call(
      hr,
      { action: 'position', code, manager, title: 'Support', team: 'Operations' },
      'staffing',
    )
    const { id } = await call(
      hr,
      { action: 'hire', account, seat: code, since: '2027-03-01' },
      'staffing',
    )
    await call(hr, { action: 'grant', worker: id, year: 2027, days: 20, holidays: [] }, 'staffing')
    return id
  }
  const alice = await create(first, 'F1'),
    beck = await create(second, 'F2'),
    casey = await create(third, 'F3')
  const skill = 'support',
    id = crypto.randomUUID(),
    attest = (worker: string) => ({ action: 'skill', worker, skill })
  const time = { start: '2027-03-31T22:00', end: '2027-04-01T06:30' }
  const shift = { action: 'publish', worker: alice, id, skill, ...time }
  await assert.rejects(call(manager, shift), /skill/)
  await assert.rejects(call(manager, attest(alice)), /People operations/)
  await call(hr, attest(alice))
  await call(hr, attest(beck))
  await assert.rejects(call(other, shift), /assigned manager/)
  await call(manager, shift)
  await assert.rejects(call(manager, { ...shift, id: crypto.randomUUID() }), /overlaps/)
  const leave = { action: 'request', id: crypto.randomUUID(), start: '2027-04-01', end: '2027-04-01' }
  await assert.rejects(call(first, leave, 'staffing'), /Arrange coverage/)
  const offer = { action: 'offer', id, version: 1, replacement: beck }
  await assert.rejects(call(first, { ...offer, replacement: casey }), /skill/)
  await call(first, offer)
  assert.equal((await read(second)).shifts.length, 1)
  assert.equal((await read(other)).shifts.length, 0)
  const take = { action: 'take', id, version: 2 }
  await assert.rejects(call(third, take), /unavailable/)
  await call(second, leave, 'staffing')
  await assert.rejects(call(second, take), /leave/)
  await call(second, { ...take, action: 'pass' })
  await call(hr, attest(casey))
  await call(first, { ...offer, version: 3, replacement: casey })
  await call(third, { ...take, version: 4 })
  await call(first, { ...leave, id: crypto.randomUUID() }, 'staffing')
  const block = { ...time, pause: 30, note: 'Overnight coverage' }
  const entry = { action: 'submit', id: crypto.randomUUID(), shift: id, block }
  await assert.rejects(call(third, entry), /completed/)
  now = Date.parse('2027-04-01T10:00Z')
  await assert.rejects(call(first, entry), /leave/)
  await call(third, entry)
  await call(third, entry)
  await assert.rejects(call(third, { ...entry, id: crypto.randomUUID() }), /overlaps/)
  assert.equal((await read(second)).cards.length, 0)
  const review = {
    action: 'decide',
    id: entry.id,
    version: 1,
    approve: true,
    reason: 'Coverage verified',
  }
  const question = await agent(
    db,
    person(manager),
    new URL('https://example.invalid/api/agent'),
    'POST',
    { prompt: 'Review time approvals' },
  )
  assert.ok('messages' in question && question.messages[0].answer.includes('1 pending'))
  await assert.rejects(call(third, review), /unavailable/)
  await assert.rejects(call(hr, review), /unavailable/)
  const batch = { action: 'batch', period: '2027-03', signature: (await read(hr)).signature }
  await call(manager, review)
  await assert.rejects(call(manager, review), /changed/)
  await assert.rejects(call(hr, batch), /changed/)
  assert.equal((await read(hr, '2027-04')).changes.length, 0)
  batch.signature = (await read(hr)).signature
  await assert.rejects(call(manager, batch), /People operations/)
  const original = await call(hr, batch)
  assert.equal(original.changes[0].delta, 480)
  assert.deepEqual(await call(hr, batch), original)
  const adjust = {
    action: 'correct',
    id: entry.id,
    version: 2,
    block: { ...block, pause: 45, note: 'Longer break' },
  }
  await call(third, adjust)
  await call(manager, { ...review, version: 3, approve: false, reason: 'Clarify' })
  assert.equal((await read(hr)).cards[0].approved?.pause, 30)
  assert.equal((await read(hr)).changes.length, 0)
  await call(third, { ...adjust, version: 4 })
  await call(manager, { ...review, version: 5 })
  const changed = await read(hr)
  assert.equal(changed.changes[0].delta, -15)
  assert.equal((await read(manager)).changes.length, 0)
  assert.equal((await read(third)).batches.length, 0)
  await call(hr, { ...batch, signature: changed.signature })
  assert.deepEqual(await call(hr, batch), original)
  assert.equal((await read(hr)).batches.length, 2)
  assert.equal((await read(hr)).changes.length, 0)
  const questionUrl = new URL('https://example.invalid/api/agent')
  const preview = await agent(db, person(third), questionUrl, 'POST', {
    prompt: 'Submit time 2027-03-30 09:00 to 17:00 UTC break 30 Training',
  })
  assert.ok('messages' in preview && preview.messages[0].answer.includes('450 worked minutes'))
  assert.equal((await read(manager)).cards.length, 1)
  await agent(db, person(third), new URL(questionUrl + '/' + preview.id), 'POST', {
    action: 'apply',
    version: preview.version,
  })
  assert.equal((await read(manager)).cards.length, 2)
})
