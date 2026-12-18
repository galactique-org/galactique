import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setup, alex, ada, other, sam } from './company-fixture.ts'
import { budget, budgetCSV } from '../shared/team-sheet.ts'
import { fingerprint } from '../shared/staging.ts'
import type { TeamView } from '../shared/team.ts'

const rows = [
  ['Shipping', '8', '12.25', '=A1*B1'],
  ['Units', '3', '=B1+1', '=A2*B2'],
  ['Extra', '=SUM(A1:A2)', '=AVERAGE(B1:B2)', '=A3*(B3-2)'],
]
test('Budget formulas recalculate, round cells, reject cycles and export plain values', () => {
  const sheet = budget(rows)
  assert.deepEqual(sheet.cents, [
    [800, 1225, 9800],
    [300, 1325, 3975],
    [1100, 1275, 11825],
  ])
  assert.equal(sheet.total, 25600)
  assert.match(budgetCSV(sheet), /"Shipping",8.00,12.25,98.00/)
  assert.equal(budget([['Discount', '1', '1', '=-1/8']]).total, -13)
  assert.match(budgetCSV(budget([['=@test', '2', '3', '=A1*B1']])), /"'=@test"/)
  for (const expr of [
    '=C1',
    '=C2',
    '=SUM(C1:C3)',
    '=1/0',
    '=unknown()',
    '=1x',
    '=A1+B1)',
    '1.234',
    '=C0',
    '=B2',
    '=A1;1',
    '=1 2',
  ])
    assert.throws(() => budget([['Item', '2', '3', expr]]), /C1|C2|B2|A1/)
  assert.throws(() => budget([['Item', '=B1', '=A1', '=A1*B1']]), /Circular/)
})

async function fixture(t: Parameters<typeof setup>[0], kind = 'channels') {
  const { call, desk, advance } = await setup(t)
  const d = desk(kind)
  await d.action(alex, 'start', { name: 'Delivery', days: '30' })
  const get = (name = alex): Promise<TeamView> => call(name, 'company?team=1&kind=' + kind + '&code=T1')
  async function send(
    who: string,
    action: string,
    values: Record<string, string> = {},
    version?: number,
    token = crypto.randomUUID(),
  ) {
    return call(who, 'company?team=1', {
      kind,
      code: 'T1',
      version: version ?? (await get(who)).version,
      token,
      action,
      values,
    })
  }
  const post = (id: string, type = 'Message', audience = 'Team') =>
    send(alex, 'post', { id, type, title: 'Source ' + id, text: 'Restricted detail ' + id, audience })
  return { get, send, post, advance }
}
test('A private delay becomes sprint work, a decision and a reproducible scoped monthly result', async (t) => {
  const { get, post, send, advance } = await fixture(t)
  await post('LATE')
  await post('OPEN', 'Message', 'Guests')
  await send(alex, 'delegate', { name: sam, role: 'Guest' })
  await send(alex, 'delegate', { name: other, role: 'Delegate' })
  const version = (await get()).version,
    token = crypto.randomUUID()
  const values = { item: 'LATE', title: 'Verify delivery' }
  await send(other, 'task', values, version, token)
  await send(other, 'task', values, version, token)
  await send(other, 'task', { item: 'OPEN', title: 'Follow through' })
  const [a, b] = (await get()).items.map((i) => i.task!)
  assert.equal(a.title, values.title)
  assert.ok(a.id !== b.id)
  const sprint = { name: 'Release', start: '2027-04-29', end: '2027-05-05' }
  await send(alex, 'sprint', sprint)
  for (const task of [a.id, b.id]) await send(alex, 'plan', { task, scope: 'Add' })
  const step = { task: a.id, to: 'In progress', version: String(a.version) }
  await send(other, 'advance', step)
  await assert.rejects(send(other, 'advance', { ...step, to: 'Completed' }), /changed/)
  const updated = (await get()).items[0].task!
  await send(other, 'advance', { ...step, to: 'Completed', version: String(updated.version) })
  await send(alex, 'closeSprint')
  const result = (await get()).reviews![0]
  assert.deepEqual(result.done, [a.id])
  assert.deepEqual(result.carried, [b.id])
  await send(alex, 'sprint', { ...sprint, name: 'Next' })
  assert.deepEqual((await get()).active?.tasks, [b.id])
  await send(alex, 'decision', { task: a.id, id: 'POLICY', title: 'Receiving', text: 'Confirm by noon' })
  await send(alex, 'metric', { name: 'Delays', schedule: 'On' })
  const month = '2027-04'
  await assert.rejects(send(alex, 'attest', { month, digest: 'outdated' }), /result changed/)
  await send(alex, 'attest', { month, digest: await fingerprint([month, 'Delays', [a.id]]) })
  const report = (await get(other)).reports![0],
    { hash, ...evidence } = report
  assert.deepEqual(report.tasks, [a.id])
  assert.equal(hash, await fingerprint(evidence))
  const guest = await get(sam)
  assert.deepEqual(
    guest.items.map((i) => i.id),
    ['OPEN'],
  )
  assert.doesNotMatch(JSON.stringify(guest), /TASK|Verify delivery|Receiving|LATE|Delays|Release/)
  await send(alex, 'delegate', { name: sam, role: 'Reader' })
  assert.match(JSON.stringify(await get(sam)), /Confirm by noon/)
  assert.doesNotMatch(JSON.stringify(await get(sam)), /TASK|Delays|Verify delivery|decisionFor/)
  await send(alex, 'remove', { item: 'LATE' })
  const reduced = await get(other)
  assert.deepEqual(reduced.reports, [])
  assert.deepEqual(reduced.reviews, [])
  assert.equal(reduced.items.find((i) => i.id === 'POLICY')?.decisionFor, undefined)
  await send(alex, 'revoke', { name: other })
  await assert.rejects(get(other), /unavailable/)
  advance(31)
  assert.equal((await get()).items.length, 0)
})

test('Replies, unread state, muted threads, page conflicts and budgets follow current membership', async (t) => {
  const { get, send, post } = await fixture(t)
  await post('NOTE', 'Document', 'Guests')
  for (const [role, name] of [
    ['Delegate', ada],
    ['Reader', other],
    ['Guest', sam],
  ])
    await send(alex, 'delegate', { name, role })
  const item = 'NOTE'
  await send(other, 'reply', { item, text: 'Internal reply' })
  assert.equal((await get()).items[0].unread, 1)
  await send(alex, 'mute', { item, mode: 'Mute' })
  assert.equal((await get()).items[0].unread, 0)
  await send(alex, 'seen', { item, count: '1' })
  await send(alex, 'mute', { item, mode: 'Resume' })
  assert.equal((await get()).items[0].unread, 0)
  await assert.rejects(send(sam, 'reply', { item, text: 'Attempt' }), /unavailable/)
  await assert.rejects(send(other, 'publish', { item, base: '1', text: 'Attempt' }), /unavailable/)
  await send(other, 'propose', { item, base: '1', text: 'Draft' })
  const prior = await get()
  const id = prior.items[0].proposals[0].id
  await send(ada, 'publish', { item, base: '1', text: 'Second revision' })
  await assert.rejects(
    send(alex, 'publish', { item, base: '1', text: 'Conflict' }, prior.version),
    /changed/,
  )
  await assert.rejects(send(alex, 'review', { id, item, choice: 'Accept' }), /Page changed/)
  await send(alex, 'review', { id, item, choice: 'Dismiss' })
  await send(other, 'propose', { item, base: '2', text: 'Revised wording' })
  await send(alex, 'review', { id: (await get()).items[0].proposals[0].id, item, choice: 'Accept' })
  await send(alex, 'restore', { item, base: '3', revision: '1' })
  assert.deepEqual(
    (await get(other)).items[0].history.map((r) => r.text),
    ['Restricted detail NOTE', 'Second revision', 'Revised wording', 'Restricted detail NOTE'],
  )
  const body = { base: '0', rows: JSON.stringify(rows) }
  await send(ada, 'sheet', body)
  assert.equal((await get(other)).budget?.total, 25600)
  await assert.rejects(send(ada, 'sheet', body), /changed/)
  await assert.rejects(send(other, 'sheet', { ...body, base: '1' }), /unavailable/)
  const guest = await get(sam)
  assert.equal(guest.items[0].history.length, 1)
  assert.doesNotMatch(
    JSON.stringify(guest),
    /Shipping|Internal reply|Second revision|Revised wording|Draft/,
  )
})
test('Mailbox folder moves, weekly exceptions and invitation responses survive reloads', async (t) => {
  const { get, send, post } = await fixture(t, 'mail')
  await post('ORDER', 'Mail')
  await send(alex, 'fileMail', { item: 'ORDER', folder: 'Follow up' })
  await send(alex, 'meeting', {
    id: 'PLAN',
    title: 'Review',
    text: 'Agenda',
    date: '2027-04-30',
    weeks: '3',
    audience: 'Team',
  })
  await assert.rejects(
    send(alex, 'move', { item: 'PLAN', occurrence: '2027-05-07', moved: '2027-05-14' }),
    /already in the series/,
  )
  await send(alex, 'move', { item: 'PLAN', occurrence: '2027-05-07', moved: '2027-05-08' })
  await send(alex, 'move', { item: 'PLAN', occurrence: '2027-05-14', moved: '' })
  await send(alex, 'delegate', { name: other, role: 'Reader' })
  await send(other, 'ackMail', { item: 'ORDER' })
  await assert.rejects(send(other, 'ackMail', { item: 'ORDER' }), /unavailable/)
  assert.equal((await get(other)).items[0].receipts, undefined)
  for (const response of ['Tentative', 'Accepted']) await send(other, 'rsvp', { item: 'PLAN', response })
  const [mail, series] = (await get()).items
  assert.equal(mail.folder, 'Follow up')
  assert.equal(mail.receipts![0].name, other)
  assert.deepEqual(series.responses, [{ name: other, response: 'Accepted' }])
  assert.match(series.calendar!, /2027-05-08.*Canceled/)
})

import { backlog, template } from '../shared/backlog.ts'

test('Only reviewed open work imports, in order with linked pages and no private notes on tasks', async (t) => {
  const { send, get } = await fixture(t)
  const digest = await fingerprint(backlog(template))
  const upload = (csv = template) => send(alex, 'backlog', { csv, digest })
  await send(alex, 'delegate', { name: sam, role: 'Guest' })
  await send(alex, 'delegate', { name: ada, role: 'Delegate' })
  await assert.rejects(send(sam, 'backlog', { csv: template, digest }), /unavailable/)
  await assert.rejects(send(ada, 'backlog', { csv: template, digest }), /unavailable/)
  await assert.rejects(upload(template.replace('date', 'other')), /Review this file/)
  assert.equal((await get()).items.length, 0)
  await upload()
  const initial = (await get()).items
  assert.equal(initial.length, 2)
  assert.deepEqual(
    initial.map((i) => i.task?.backlog?.position),
    [1, 2],
  )
  assert.equal(initial[0].task?.backlog?.page, initial[0].id)
  assert.equal(initial[0].history[0].text, 'Confirm local pickup before noon.')
  assert.doesNotMatch(JSON.stringify(initial.map((i) => i.task)), /before noon/)
  assert.deepEqual((await get(sam)).items, [])
  assert.equal((await get(ada)).items[0].task?.backlog?.signature, undefined)
  await upload()
  assert.deepEqual((await get()).items, initial)
  const changed = template.replace('date', 'other')
  await assert.rejects(
    send(alex, 'backlog', { csv: changed, digest: await fingerprint(backlog(changed)) }),
    /Conflict/,
  )
  const advance = async (i: number, to = 'In progress') => {
    const task = (await get()).items[i].task!
    return send(alex, 'advance', { task: task.id, to, version: String(task.version) })
  }
  await assert.rejects(advance(1), /prerequisites/)
  await advance(0)
  await advance(0, 'Completed')
  assert.ok((await get()).items[1].task!.backlog!.prerequisites[0].done)
  await advance(1)
  await send(alex, 'remove', { item: initial[0].id })
  const current = (await get()).items[0].task!.backlog!
  assert.equal(current.unavailable, 1)
  assert.deepEqual(current.prerequisites, [])
  await assert.rejects(upload(), /unavailable/)
})
test('Reject ambiguous or incomplete backlog imports before creating any task', () => {
  for (const csv of [
    template.replace('Summary', 'Assignee'),
    template.replace('DOCK-2', 'DOCK-1'),
    template.replace(',,Pickup', ',DOCK-2,Pickup'),
    template.replace('DOCK-1,,\n', 'OTHER,,\n'),
    template.replace('Pickup times', ''),
  ])
    assert.throws(() => backlog(csv))
})
test('An empty sprint can be canceled without a fabricated completion', async (t) => {
  const { send, get } = await fixture(t)
  await send(alex, 'sprint', { name: 'Pilot', start: '2027-04-30', end: '2027-05-03' })
  await send(alex, 'cancelSprint')
  assert.equal((await get()).active, undefined)
  assert.deepEqual((await get()).reviews, [])
})

test('Concurrent replies and retried commands in a full 250-message import retain each accepted reply once', async (t) => {
  const { get, send } = await fixture(t)
  const archive = Array.from({ length: 250 }, (_, i) => ({
    id: 'POST-' + i,
    type: 'Message',
    title: 'Topic ' + i,
    audience: i % 4 ? 'Team' : 'Guests',
    history: [{ author: 'Test', date: '2027-04-29', text: 'Notes ' + i }],
  }))
  await send(alex, 'import', { manifest: btoa(JSON.stringify(archive)) })
  for (const name of [ada, other, sam])
    await send(alex, 'delegate', { name, role: name === sam ? 'Guest' : 'Delegate' })
  let version = (await get()).version
  for (let i = 0; i < 50; i++) {
    const pair = [ada, other].map((name, j) => ({
      name,
      token: crypto.randomUUID(),
      values: { item: 'POST-0', text: 'Internal ' + (2 * i + j) },
    }))
    const attempt = (p: (typeof pair)[number]) => send(p.name, 'reply', p.values, version, p.token)
    const results = await Promise.allSettled(pair.map(attempt))
    const conflict = results.findIndex((r) => r.status === 'rejected')
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
    const error = results[conflict]
    assert.ok(error.status === 'rejected' && /Work changed/.test(error.reason.message))
    version++
    const accepted = await attempt(pair[conflict])
    assert.equal(accepted.version, version + 1)
    assert.deepEqual(await attempt(pair[conflict]), accepted)
    version++
  }
  const current = await get()
  assert.equal(current.items.length, 250)
  assert.equal(current.items[0].replies.length, 100)
  assert.equal(new Set(current.items[0].replies.map((r) => r.text)).size, 100)
  assert.equal(current.items[0].unread, 100)
  const guest = await get(sam)
  assert.equal(guest.items.length, 63)
  assert.doesNotMatch(JSON.stringify(guest), /Internal/)
  await send(alex, 'revoke', { name: ada })
  await assert.rejects(get(ada), /unavailable/)
})

import { worksheet, worksheetCSV } from '../shared/team-sheet.ts'
import { occurrences } from '../shared/team.ts'
import { openDocument, pageText } from '../shared/team-document.ts'
import { wordPage } from '../src/team-office.ts'
import Zip from 'jszip'

test('Worksheets evaluate rectangular ranges, skip labels and blanks, and reject invalid or cyclic references', () => {
  const values = {
    A1: 'Item',
    B1: 'Units',
    A2: 'Pins',
    B2: '2',
    C2: '3',
    C3: '4',
    D4: '=SUM(A1:C3)',
    E4: '=COUNT(A1:C3)',
    F4: '=AVERAGE(A1:C3)',
    G4: '=MAX(B2:C3)-MIN(B2:C3)',
    H4: '=F4/7',
    L100: '=D4+1',
  }
  const { results } = worksheet(values)
  assert.deepEqual(results, { B2: 2, C2: 3, C3: 4, D4: 9, E4: 3, F4: 3, G4: 2, H4: 0.428571, L100: 10 })
  assert.match(worksheetCSV({ A1: '@sample', B1: '=4+5' }), /"'@sample",9/)
  for (const cells of [
    { M2: '12' },
    { A101: '4' },
    { A1: '=B1', B1: '=SUM(A1:A3)' },
    { A1: '=SUM(A1:M4)' },
    { A1: '=1/0' },
    { B2: '=AVERAGE(A1:A4)' },
    { C4: '=A2+1', A2: 'label' },
    { A1: [] },
    { A1: 'a'.repeat(251) },
  ]) {
    assert.throws(() => worksheet(cells))
  }
})
test('A saved worksheet and reactions respect roles, stale revisions and retries', async (t) => {
  const { send, get, post } = await fixture(t)
  await post('HELLO', 'Message', 'Guests')
  await send(alex, 'delegate', { name: other, role: 'Reader' })
  await send(alex, 'delegate', { name: sam, role: 'Guest' })
  const body = { base: '0', cells: JSON.stringify({ A1: 'Private rate', B1: '=2+5' }) }
  const token = crypto.randomUUID(),
    version = (await get()).version
  await send(alex, 'worksheet', body, version, token)
  await send(alex, 'worksheet', body, version, token)
  assert.equal((await get(other)).worksheet?.version, 1)
  assert.equal((await get(other)).worksheet?.cells.B1, '=2+5')
  await assert.rejects(send(alex, 'worksheet', body), /changed/)
  await assert.rejects(send(other, 'worksheet', { ...body, base: '1' }), /unavailable/)
  await assert.rejects(send(alex, 'worksheet', { base: '1', cells: '{"A1":"=A1"}' }), /Circular/)
  const reaction = { item: 'HELLO', symbol: '👍' }
  await send(other, 'react', reaction)
  assert.deepEqual((await get()).items[0].reactions, [{ name: other, symbol: '👍' }])
  await assert.rejects(send(sam, 'react', reaction), /unavailable/)
  assert.doesNotMatch(JSON.stringify(await get(sam)), /Private rate|reactions|worksheet/)
  await send(other, 'react', reaction)
  assert.deepEqual((await get()).items[0].reactions, [])
})
test('Formatted pages keep suggestions, search text, restore and Word output consistent', async (t) => {
  const { send, get, post } = await fixture(t)
  await post('PLAN', 'Document', 'Guests')
  await send(alex, 'delegate', { name: other, role: 'Reader' })
  await send(alex, 'delegate', { name: sam, role: 'Guest' })
  const rich = JSON.stringify({
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', marks: [{ type: 'strong' }], text: 'Daily <plan>' }],
      },
    ],
  })
  const change = { item: 'PLAN', text: 'Daily <plan>', rich, base: '1' }
  for (const bad of [
    { text: 'Other' },
    { rich: rich.replace('strong', 'script') },
    { rich: rich.replace('"level":2', '"level":9') },
  ]) {
    await assert.rejects(send(alex, 'publish', { ...change, ...bad }), /formatting/)
  }
  await send(other, 'propose', change)
  assert.doesNotMatch(JSON.stringify(await get(sam)), /Daily/)
  const id = (await get()).items[0].proposals[0].id
  await send(alex, 'review', { id, item: 'PLAN', choice: 'Accept' })
  await send(alex, 'publish', { text: 'Replacement', item: 'PLAN', base: '2' })
  await send(alex, 'restore', { revision: '2', item: 'PLAN', base: '3' })
  const guest = (await get(sam)).items[0].history
  assert.equal(guest.length, 1)
  const doc = openDocument(guest[0])
  assert.equal(pageText(doc), change.text)
  assert.equal(doc.firstChild?.type.name, 'heading')
  const zip = await Zip.loadAsync(await wordPage('Plan', guest[0]))
  assert.match(await zip.file('word/document.xml')!.async('text'), /<w:b\/>.*Daily &lt;plan&gt;/)
})
test('Timed meetings reject invalid times and keep their original identity across moves and cancellations', async (t) => {
  const { send, get } = await fixture(t, 'mail')
  const meeting = {
    id: 'TIMED',
    title: 'Dispatch',
    date: '2027-04-30',
    weeks: '3',
    text: 'Collect kits',
    audience: 'Team',
    startTime: '09:00',
    endTime: '09:45',
  }
  for (const endTime of ['', '09:00', '08:59', '24:00', '10:60'])
    await assert.rejects(send(alex, 'meeting', { ...meeting, endTime }), /end time/)
  await send(alex, 'meeting', meeting)
  await send(alex, 'move', { item: 'TIMED', occurrence: '2027-05-07', moved: '2027-05-09' })
  await send(alex, 'move', { item: 'TIMED', occurrence: '2027-05-14', moved: '' })
  const item = (await get()).items[0]
  assert.equal(item.startTime, '09:00')
  assert.deepEqual(
    occurrences(item).map((e) => [e.original, e.date]),
    [
      ['2027-04-30', '2027-04-30'],
      ['2027-05-07', '2027-05-09'],
      ['2027-05-14', undefined],
    ],
  )
  await send(alex, 'delegate', { name: other, role: 'Reader' })
  await send(other, 'rsvp', { item: 'TIMED', response: 'Accepted' })
  const update = {
    item: 'TIMED',
    base: '1',
    title: 'Revised dispatch',
    text: 'New time',
    startTime: '11:00',
    endTime: '11:30',
  }
  await assert.rejects(send(other, 'editMeeting', update), /unavailable/)
  await send(alex, 'editMeeting', update)
  await assert.rejects(send(alex, 'editMeeting', update), /Meeting changed/)
  const revised = (await get()).items[0]
  assert.deepEqual(revised.responses, [])
  assert.equal(revised.startTime, '11:00')
  assert.deepEqual(
    occurrences(revised).map((e) => e.date),
    ['2027-04-30', '2027-05-09', undefined],
  )
})
