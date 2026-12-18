import { test } from 'node:test'
import assert from 'node:assert/strict'
import { historyExample } from '../shared/staging.ts'
import { rehearse } from '../scripts/queue-rehearsal.ts'
test('A disposable queue round-trips restricted files, authors, parent access and remaining time without dispatching workflows', async () => {
  const data = await historyExample()
  data.pages[0].history[0].files[0].audience = 'internal'
  data.manifest.people.push({ source: 'third', account: 'another' })
  data.pages[1].result[0].record.caller_id = 'third'
  assert.deepEqual(await rehearse(data), {
    status: 'Rehearsed',
    incidents: 3,
    links: 2,
    publicEvents: 5,
    staffOnly: 4,
    attachments: 3,
    denials: 7,
    clocks: 3,
    operationalEvents: 0,
    cutoverApproved: false,
  })
})
