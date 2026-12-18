import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { people, overdue } from '../shared/model.ts'
import { deadline, workingMinutes } from '../shared/incident-clock.ts'
const calendar = { zone: 'America/Los_Angeles', startHour: 9, endHour: 17, holidays: ['2026-03-09'] }
const friday = Date.parse('2026-03-06T16:00:00-08:00')
const tuesday = (hour: number) =>
  Date.parse('2026-03-10T' + String(hour).padStart(2, '0') + ':00:00-07:00')
test('Live service clock excludes DST weekend, holiday, holds and resolution time across policy changes', async (t) => {
  const db = await database('memory://')
  t.after(() => db.close())
  t.mock.method(Date, 'now', () => friday)
  const call = (url: string, body?: object, user = people[0], method = body ? 'POST' : 'GET') =>
    dispatch(db, user, new URL('/api/' + url, 'https://example.invalid'), method, body)
  await assert.rejects(call('service-calendar', { version: 0, calendar }, people[1]), /Administrator/)
  await assert.rejects(
    call('service-calendar', { version: 0, calendar: { ...calendar, zone: 'invalid' } }),
    /valid time zone/,
  )
  await call('service-calendar', { version: 0, calendar })
  await assert.rejects(call('service-calendar', { version: 0, calendar }), /changed/)
  let r = await call('records/incident', { title: 'Test clock', priority: 1 })
  assert.equal(r.due, tuesday(12))
  await call('service-calendar', { version: 1, calendar: null })
  const other = await call('records/incident', { title: 'Round the clock', priority: 1 })
  assert.equal(other.due, friday + 4 * 3600000)
  const move = async (to: string, h: number) => {
    t.mock.method(Date, 'now', () => tuesday(h))
    r = await call(
      'records/' + r.id,
      { version: r.version, to, note: 'Test change' },
      people[0],
      'PATCH',
    )
  }
  await move('In progress', 9)
  await move('On hold', 10)
  await move('In progress', 11)
  assert.equal(r.timer.version, 1)
  assert.equal(r.due, tuesday(13))
  assert.equal(workingMinutes(calendar, tuesday(11), r.due), 120)
  await move('Resolved', 11)
  await move('In progress', 12)
  assert.equal(r.due, tuesday(14))
  await move('Resolved', 13)
  await move('Closed', 16)
  assert.equal(r.timer.holds.length, 3)
  assert.equal(overdue(r), false)
  assert.equal((await call('query?table=incident&status=late')).total, 1)
})
test('An already missed deadline remains breached across a hold', () => {
  assert.equal(
    deadline(
      { version: 1, calendar, holds: [{ start: tuesday(13), end: tuesday(16), reason: 'On hold' }] },
      friday,
      1,
    ),
    tuesday(12),
  )
})
