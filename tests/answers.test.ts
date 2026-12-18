import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { people } from '../shared/model.ts'
import { agent } from '../server/agent.ts'
import type { Thread } from '../shared/agent.ts'
import { rank } from '../server/answers.ts'
test('Published search ranks aliases, preserves audience and counts acknowledgements once per version', async () => {
  const db = await database('memory://')
  const url = (p: string) => new URL('/api/' + p, 'http://localhost')
  const call = (path: string, body?: object, who = 0, method = body ? 'POST' : 'GET') =>
    dispatch(db, people[who], url(path), method, body)
  const publish = async (Audience: string, Format: string, title: string) => {
    let r = await call('records/knowledge', {
      title,
      description: 'Use an external monitor for presentations.',
      fields: { Format, Audience, 'Feature for team': 'Operations' },
    })
    r = await call('records/' + r.id, { to: 'Review', version: r.version }, 0, 'PATCH')
    return call('records/' + r.id, { decision: 'Approved', version: r.version }, 0, 'PATCH')
  }
  try {
    const article = await publish('Everyone', 'Lesson', 'Connect a display')
    const hidden = await publish('Agents', 'Announcement', 'Internals for display support')
    const answer = await call('answers?q=screen', undefined, 8)
    assert.equal(answer.total, 1)
    assert.ok(answer.services.includes('External display'))
    assert.equal(answer.rows[0].count, undefined)
    const t = (await agent(db, people[8], url('agent'), 'POST', {
      prompt: 'How do I connect a screen?',
    })) as Thread
    assert.match(t.messages[0].answer, /Connect a display/)
    assert.doesNotMatch(JSON.stringify(t), /Internals/)
    const ref = { id: article.id, version: article.version }
    await call('answers', ref, 8)
    await call('answers', ref, 8)
    assert.equal((await call('answers?format=Lesson')).rows[0].count, 1)
    assert.equal((await call('answers?format=Lesson', undefined, 8)).rows[0].acknowledged, true)
    await assert.rejects(call('answers', { id: hidden.id, version: hidden.version }, 8), /unavailable/i)
    await assert.rejects(call('answers', undefined, 15), /portal/)
    await assert.rejects(call('answers', { ...ref, version: 1 }, 8), /changed/)
    await call('records/' + article.id, { version: ref.version, to: 'Retired' }, 0, 'PATCH')
    assert.equal((await call('answers?q=screen', undefined, 8)).total, 0)
    await assert.rejects(call('answers', ref, 8), /unavailable/i)
  } finally {
    await db.close()
  }
})
test('Exact title outranks keyword, synonym and body matches', () => {
  const score = rank('laptop')
  assert.ok(score('laptop', '', '') > score('', 'laptop', ''))
  assert.ok(score('computer', '', '') > score('', '', 'laptop'))
  assert.equal(score('garden', '', ''), 0)
})
test('Admins can compare vocabulary changes, publish one revision and block stale updates', async () => {
  const db = await database('memory://')
  const call = (path: string, body?: object, who = 0) =>
    dispatch(db, people[who], new URL('/api/' + path, 'http://localhost'), body ? 'POST' : 'GET', body)
  try {
    const key = 'search-settings'
    const { groups } = await call(key)
    const next = {
      version: 0,
      groups: groups.map((g: string[]) => (g.includes('display') ? [...g, 'projector'] : g)),
    }
    await assert.rejects(call(key, next, 8), /Administrator/)
    await assert.rejects(
      call(key, {
        version: 0,
        groups: [
          ['pc', 'desktop'],
          ['desktop', 'mac'],
        ],
      }),
      /once/,
    )
    const sample = await call(key, { ...next, query: 'projector' })
    assert.ok(!sample.before.services.includes('External display'))
    assert.ok(sample.after.services.includes('External display'))
    assert.equal((await call(key)).version, 0)
    await call(key, next)
    await assert.rejects(call(key, next), /changed/)
    assert.ok((await call('answers?q=projector', undefined, 8)).services.includes('External display'))
    await call(key, { version: 1, groups })
    assert.ok(!(await call('answers?q=projector', undefined, 8)).services.includes('External display'))
  } finally {
    await db.close()
  }
})
