import { test } from 'node:test'
import assert from 'node:assert/strict'
import { statement } from '../shared/costs.ts'
import { agent } from '../server/agent.ts'
import { openAI } from '../server/openai.ts'
import { people } from '../shared/model.ts'
import { database } from '../server/storage.ts'

test('Cost estimates separate cached tokens, preserve tiny rates and disclose missing data', () => {
  const usage = [
    { model: 'A', requests: 2, input: 1000000, cached: 500000, output: 1, missing: 1 },
    { model: 'B', requests: 1, input: 1, cached: 0, output: 0, missing: 0 },
  ]
  const rate = { input: '0.25', cached: '0.025', output: '1.25' }
  const calc = (price: string) => statement('2026-12', usage, { A: rate, B: rate }, price, '0.10')
  const a = calc('7.90')
  assert.equal(a.estimatedUSD, '8.137502')
  assert.equal(a.tokenUSD, '0.137502')
  assert.equal(a.missing, 1)
  for (const bad of ['', '-1', '1e2', '1,25', '0.0000001', '1000000000']) assert.throws(() => calc(bad))
  assert.throws(() => statement('2026-12', usage, {}, '1', '1'))
})
test('Timeouts remain unknown and incomplete provider replies still count tokens', async (t) => {
  const db = await database('memory://')
  t.after(() => db.close())
  for (const transport of [
    async () => {
      throw Error('offline')
    },
    async () => Response.json({ status: 'incomplete', usage: { input_tokens: 7, output_tokens: 8 } }),
  ]) {
    const brain = openAI('fake', 'fixture', transport)
    await assert.rejects(
      agent(
        db,
        people[0],
        new URL('http://localhost/api/agent'),
        'POST',
        { prompt: 'Summarize my queue' },
        brain,
      ),
      /unreachable|incomplete/,
    )
  }
  const result = await db.transaction((q) =>
    q(
      'SELECT requests::int,missing::int,input_tokens::int,output_tokens::int FROM galactique_model_usage',
    ),
  )
  assert.deepEqual(result, [{ requests: 2, missing: 1, input_tokens: 7, output_tokens: 8 }])
})
