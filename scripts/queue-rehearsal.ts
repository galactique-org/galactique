import { strict as assert } from 'node:assert'
import { database } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { Fault } from '../server/platform.ts'
import { edges, indexLinks } from '../server/relations.ts'
import { base } from '../shared/catalog.ts'
import type { Person, Item, Entry } from '../shared/model.ts'
import { deadline, workingMinutes } from '../shared/incident-clock.ts'
import { headerFor, packageSchema, digest } from '../shared/staging.ts'
import type { StageDetail } from '../shared/staging.ts'

// A deliberately closed boundary. Callers cannot supply a database, a server URL,
// identity credentials, or a hook that could keep the rehearsal store alive.
export async function rehearse(raw: unknown) {
  const input = packageSchema.parse(raw)
  const header = await headerFor(input)
  const db = await database('memory://')
  try {
    const admin: Person = { name: '@operator', role: 'admin', group: 'Operations' }
    const analyst: Person = {
      name: '@analyst',
      role: 'agent',
      group: 'Service Desk',
      duties: ['service_desk'],
    }
    const outsider: Person = { name: '@outsider', role: 'employee', group: 'Operations', managed: true }
    const call = (actor: Person, path: string, body?: object) =>
      dispatch(
        db,
        actor,
        new URL('/api/' + path, 'https://example.invalid'),
        body ? 'POST' : 'GET',
        body,
      )
    const send = (body: object) => call(admin, 'staging', body)
    const { id } = await send({ action: 'begin', header })
    for (const page of input.pages) await send({ action: 'page', id, page })
    const run = await send({ action: 'verify', id })
    if (run.status !== 'Verified')
      return { status: 'Blocked', issues: run.issues, cutoverApproved: false }
    await send({ action: 'select', id, version: 0 })
    const { bundle, keys }: StageDetail = await call(admin, 'staging/' + id)
    const m = bundle.manifest
    const names = new Map(m.people.map((p) => [p.source, p.account]))
    const schema = base.find((s) => s.key === 'incident')!
    const asOf = Date.parse(m.asOf)
    const loaded: {
      item: Item
      events: Omit<Entry, 'id'>[]
      files: { id: string; internal: boolean; hash: string }[]
      minutes: number
    }[] = []
    await db.transaction(async (q) => {
      for (const p of bundle.pages) {
        const history = new Map(p.history.map((h) => [h.incident, h]))
        for (const row of p.result) {
          const r = row.record,
            clock = row.clock!,
            evidence = history.get(r.sys_id)!
          const local = keys[r.sys_id].replaceAll('-', '')
          const state = m.choices.state[r.state]
          const created = Date.parse(r.opened_at)
          const resolved = r.resolved_at ? Date.parse(r.resolved_at) : 0
          const timer = {
            calendar: m.calendar,
            version: 1,
            budgetMinutes: clock.budgetMinutes,
            holds: clock.holds.map((h) => ({
              start: Date.parse(h.start),
              ...(h.end ? { end: Date.parse(h.end) } : {}),
              reason: 'On hold' as const,
            })),
          }
          const requester = names.get(r.caller_id)!
          const item: Item = {
            id: local,
            table: 'incident',
            title: r.short_description,
            description: r.description || '',
            requester,
            state,
            priority: Number(m.choices.priority[r.priority]),
            group: m.choices.assignment_group[r.assignment_group] || schema.group,
            owner: names.get(r.assigned_to) || '',
            parent: r.parent_incident ? keys[r.parent_incident].replaceAll('-', '') : '',
            fields: {
              Caller: requester,
              Category: m.choices.category[r.category] || '',
              'Hold reason': r.hold_reason || '',
            },
            version: 1,
            created,
            updated: asOf,
            ended: r.closed_at ? Date.parse(r.closed_at) : 0,
            due: deadline(timer, created, Number(m.choices.priority[r.priority])),
            paused: resolved || (state === 'On hold' ? timer.holds.at(-1)!.start : 0),
            timer,
            related: [],
            approval: '',
            resolution: r.close_notes || '',
          }
          if (resolved) item.timer!.holds.push({ start: resolved, reason: 'Resolved' })
          // The source revision and evidence remain in the immutable rehearsal. Local
          // version 1 starts here. Deliberately bypass create/save, automation and feeds.
          await q('INSERT INTO galactique_records VALUES($1,$2)', [local, JSON.stringify(item)])
          await q('INSERT INTO galactique_versions VALUES($1,1,$2)', [local, JSON.stringify(item)])
          const events: Omit<Entry, 'id'>[] = evidence.notes.map((n) => ({
            actor: names.get(n.author)!,
            at: Date.parse(n.at),
            record: local,
            kind: n.audience === 'internal' ? 'Work note' : 'Comment',
            text: n.text,
            internal: n.audience === 'internal',
          }))
          const files = []
          for (const f of evidence.files) {
            const file = crypto.randomUUID(),
              internal = f.audience === 'internal'
            await q('INSERT INTO galactique_files VALUES($1,$2,$3,$4,$5)', [
              file,
              local,
              f.name,
              Buffer.from(f.base64, 'base64'),
              internal,
            ])
            events.push({
              file,
              at: Date.parse(f.at),
              actor: names.get(f.author)!,
              record: local,
              kind: 'Attachment',
              text: f.name,
              internal,
            })
            files.push({ id: file, internal, hash: f.sha256 })
          }
          events.sort((a, b) => a.at - b.at)
          for (const event of events)
            await q('INSERT INTO galactique_events(record,doc) VALUES($1,$2)', [
              local,
              JSON.stringify(event),
            ])
          loaded.push({ item, events, files, minutes: clock.remainingMinutes })
        }
      }
      await indexLinks(
        q,
        loaded.flatMap(({ item }) => edges(schema, item)),
      )
    })
    const denied = (err: unknown) => err instanceof Fault && err.status === 404
    let publicEvents = 0,
      staffOnly = 0,
      attachments = 0,
      denials = 0,
      links = 0
    for (const { item, events, files, minutes } of loaded) {
      const caller = { ...outsider, name: item.requester }
      const path = 'records/' + item.id
      const expected = [...events].reverse()
      for (const actor of [analyst, caller]) {
        const history = await call(actor, path + '/history')
        const visible = expected.filter((e) => actor === analyst || !e.internal)
        assert.deepEqual(
          history.events.map(({ id: _id, ...event }: Entry) => event),
          visible,
        )
        if (actor === caller) assert.equal(history.versions.length, 0)
        else assert.deepEqual(history.versions, [item])
        const readable = await call(actor, path)
        assert.equal(readable.created, item.created)
        if (actor === analyst) assert.equal(readable.parent, item.parent)
        if (
          actor === caller &&
          item.parent &&
          loaded.find((row) => row.item.id === item.parent)!.item.requester !== item.requester
        )
          assert.equal(readable.parent, '')
      }
      if (item.parent) links++
      await assert.rejects(call(outsider, path), denied)
      denials++
      const remaining = workingMinutes(m.calendar, item.paused || item.ended || asOf, item.due)
      assert.ok(Math.abs(remaining - minutes) < 0.00001, 'Remaining service time differs')
      for (const f of files) {
        const path = 'files/' + f.id
        for (const actor of [analyst, caller, outsider]) {
          if (actor === outsider || (actor === caller && f.internal)) {
            await assert.rejects(call(actor, path), denied)
            denials++
          } else assert.equal(await digest((await call(actor, path)).file), f.hash)
        }
        attachments++
      }
      publicEvents += events.filter((e) => !e.internal).length
      staffOnly += events.filter((e) => e.internal).length
    }
    const queue = await call(analyst, 'query?table=incident')
    assert.equal(queue.total, m.expectedRows)
    assert.equal((await call(outsider, 'query?table=incident')).total, 0)
    await db.transaction(async (q) => {
      for (const t of [
        'galactique_stream',
        'galactique_jobs',
        'galactique_deliveries',
        'galactique_runs',
      ])
        assert.equal((await q('SELECT 1 FROM ' + t + ' LIMIT 1')).length, 0)
    })
    return {
      status: 'Rehearsed',
      incidents: loaded.length,
      links,
      publicEvents,
      staffOnly,
      attachments,
      denials,
      clocks: loaded.length,
      operationalEvents: 0,
      cutoverApproved: false,
    }
  } finally {
    await db.close()
  }
}
