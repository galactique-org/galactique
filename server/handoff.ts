import { z } from 'zod'
import { check } from './platform.ts'
import type { Platform } from './platform.ts'
import { alternate, handoffCommand } from '../shared/handoff.ts'
import type { Authority, Control, Delta, Handoff, Log, Mirror, Side } from '../shared/handoff.ts'
import { fingerprint, sha } from '../shared/staging.ts'
import type { Header, HistoryPage } from '../shared/staging.ts'
import type { Query } from './tables.ts'

// Two scoped projections of an immutable package. Neither is a live incident store.
type MapRows = Map<string, Mirror>
async function replica(q: Query, run: string, side: Side) {
  const result = await q<{ doc: Mirror }>(
    'SELECT doc FROM galactique_replicas WHERE run=$1 AND side=$2 ORDER BY external COLLATE "C"',
    [run, side],
  )
  return new Map(result.map((r) => [r.doc.external, r.doc]))
}
async function saveRows(q: Query, run: string, side: Side, rows: Mirror[]) {
  if (rows.length)
    await q(
      "INSERT INTO galactique_replicas SELECT $1,$2,row->>'external',row FROM jsonb_array_elements($3::jsonb) AS row ON CONFLICT(run,side,external) DO UPDATE SET doc=excluded.doc",
      [run, side, JSON.stringify(rows)],
    )
}
async function seed(q: Query, run: string, source: string, header: Header) {
  const pages = await q<{ doc: HistoryPage }>(
    'SELECT doc FROM galactique_stage_pages WHERE run=$1 ORDER BY part',
    [run],
  )
  const links = await q<{ external: string; local_id: string }>(
    'SELECT external,local_id FROM galactique_source_keys WHERE source=$1',
    [source],
  )
  const keys = new Map(links.map((r) => [r.external, r.local_id]))
  const initial: Mirror[] = []
  for (const { doc } of pages) {
    const origin = header.hashes[doc.page - 1]
    check((await fingerprint(doc)) === origin, 'Verified page changed. Recheck the source package.', 409)
    for (const { record: r } of doc.result) {
      const local = keys.get(r.sys_id)
      check(local, 'Source identity missing', 409)
      initial.push({
        local,
        external: r.sys_id,
        number: r.number,
        revision: r.sys_mod_count,
        title: r.short_description,
        caller: r.caller_id,
        ...(r.parent_incident ? { parent: r.parent_incident } : {}),
        origin,
      })
    }
  }
  check(initial.length === header.manifest.expectedRows, 'Rehearsal count changed', 409)
  await q("INSERT INTO galactique_drills VALUES($1,'Source',1,0,0)", [run])
  for (const side of ['Source', 'Target'] as const) await saveRows(q, run, side, initial)
}
function apply(rows: MapRows, event: Delta, callers: string[], created?: string): Mirror {
  const { external, change: c } = event
  const prev = rows.get(external)
  let row: Mirror
  if (c.kind === 'Create') {
    check(
      !prev && created && !Array.from(rows.values()).some((r) => r.number === c.number),
      'Key or number already used, including retained deletions',
      409,
    )
    check(callers.includes(c.caller), 'Map the caller before replay', 409)
    row = {
      external,
      local: created,
      origin: event.token,
      number: c.number,
      caller: c.caller,
      title: c.title,
      revision: '1',
      ...(c.parent ? { parent: c.parent } : {}),
    }
  } else {
    check(
      prev && !prev.deleted && !prev.merged,
      'Select a current incident. Deleted and merged keys are reserved.',
      409,
    )
    check(
      prev.revision === c.revision,
      'Source revision conflict for ' + external + '. Expected ' + prev.revision + '.',
      409,
    )
    const next = String(BigInt(prev.revision) + 1n)
    check(next.length <= 18, 'Incident revision limit exceeded', 409)
    row = { ...prev, revision: next }
    if (c.kind === 'Edit') row.title = c.title
    if (c.kind === 'Reparent') {
      if (c.parent) row.parent = c.parent
      else delete row.parent
    }
    if (c.kind === 'Merge') {
      const target = rows.get(c.into)
      check(target && !target.merged && !target.deleted, 'Select an active merge destination', 409)
      row.merged = c.into
      delete row.parent
    }
    if (c.kind === 'Delete') {
      check(
        !Array.from(rows.values()).some(
          (r) => !r.deleted && (r.parent === external || r.merged === external),
        ),
        'Reassign children and resolve aliases before deleting',
        409,
      )
      row.deleted = true
      delete row.parent
    }
  }
  // Preserve aliases to their canonical parent. Reject a cycle even through a prior merge.
  const visited = new Set([external])
  let link = row.merged || row.parent
  while (link) {
    const next = rows.get(link)
    check(next && !next.deleted, 'Missing or deleted incident reference', 409)
    check(!visited.has(link), 'Parent or merge would form a cycle', 409)
    visited.add(link)
    link = next.merged || next.parent
  }
  rows.set(external, row)
  return row
}
async function snapshot(q: Query, s: Control, callers: string[]): Promise<Handoff> {
  const { run } = s
  const source = Array.from((await replica(q, run, 'Source')).values())
  const target = Array.from((await replica(q, run, 'Target')).values())
  const digests = { Source: await fingerprint(source), Target: await fingerprint(target) }
  const checkpoint = await fingerprint({ s, digests })
  const matched = s.delivered === s.head && digests.Source === digests.Target
  const authority = await q<{ doc: Authority }>(
    'SELECT doc FROM galactique_authority WHERE run=$1 ORDER BY epoch DESC LIMIT 50',
    [run],
  )
  const last = await q<{ doc: Log; delivered: number | null }>(
    'SELECT d.doc,x.at_ms::float8 AS delivered FROM galactique_deltas d LEFT JOIN galactique_delta_acks x USING(run,sequence) WHERE d.run=$1 ORDER BY d.sequence DESC LIMIT 50',
    [run],
  )
  return {
    ...s,
    rows: s.writer === 'Source' ? source : target,
    digests,
    checkpoint,
    matched,
    callers,
    authority: authority.map((r) => r.doc),
    recent: last.map((r) => ({ ...r.doc, deliveredAt: r.delivered })),
  }
}
export async function handoff(app: Platform, write: boolean, body: unknown, params: URLSearchParams) {
  app.admin()
  const { q, user } = app,
    actor = user.name
  const c = write ? handoffCommand.parse(body) : null
  const run = c?.run ?? sha.parse(params.get('run'))
  const [base] = await q<{ source: string; header: Header }>(
    "SELECT source,header FROM galactique_stage WHERE id=$1 AND status='Verified'" +
      (c?.action === 'open' ? ' FOR UPDATE' : ''),
    [run],
  )
  check(base, 'Choose a verified history package', 409)
  const callers = base.header.manifest.people.map((p) => p.source)
  async function control() {
    const [state] = await q<Control>(
      'SELECT * FROM galactique_drills WHERE run=$1' + (write ? ' FOR UPDATE' : ''),
      [run],
    )
    return state
  }
  let s = await control()
  if (!c) {
    if (!s) return null
    if (params.has('after')) {
      const after = z.coerce.number().int().nonnegative().parse(params.get('after'))
      const logs = await q<{ doc: Log; actor: string | null; at: number | null; digest: string | null }>(
        'SELECT d.doc,x.actor,x.at_ms::float8 AS at,x.digest FROM galactique_deltas d LEFT JOIN galactique_delta_acks x USING(run,sequence) WHERE d.run=$1 AND d.sequence>$2 ORDER BY d.sequence LIMIT 100',
        [run, after],
      )
      return {
        control: s,
        logs: logs.map(({ doc, ...ack }) => ({ ...doc, ack: ack.actor ? ack : null })),
      }
    }
    return snapshot(q, s, callers)
  }
  const authority = async (digest: string) => {
    const doc: Authority = {
      writer: s.writer,
      epoch: s.epoch,
      head: s.head,
      at: Date.now(),
      actor,
      digest,
    }
    await q('INSERT INTO galactique_authority VALUES($1,$2,$3)', [run, s.epoch, JSON.stringify(doc)])
  }
  if (c.action === 'open') {
    if (!s) {
      await seed(q, run, base.source, base.header)
      s = await control()
      const view = await snapshot(q, s, callers)
      check(view.matched, 'Replicas differ', 409)
      await authority(view.digests.Source)
    }
    return s
  }
  check(s, 'Initialize the rehearsal first', 409)
  if (c.action === 'switch') {
    const view = await snapshot(q, s, callers)
    check(view.matched, 'Deliver remaining events and reconcile both digests before switching', 409)
    check(
      s.epoch === c.epoch && view.checkpoint === c.checkpoint,
      'Writer or checkpoint changed. Compare again.',
      409,
    )
    s.writer = alternate(s.writer)
    s.epoch++
    await authority(view.digests.Source)
  } else if (c.action === 'send') {
    const rows = await replica(q, run, s.writer)
    const changed = new Map<string, Mirror>()
    for (const event of c.events) {
      const [prior] = await q<{ doc: Log }>(
        'SELECT doc FROM galactique_deltas WHERE run=$1 AND token=$2',
        [run, event.token],
      )
      if (prior) {
        check(
          (await fingerprint(prior.doc.event)) === (await fingerprint(event)),
          'Event token reused with different content',
          409,
        )
        continue
      }
      check(
        event.writer === s.writer && event.epoch === s.epoch,
        'Writer was replaced. Read the current epoch.',
        409,
      )
      check(
        event.sequence === s.head + 1,
        'Expected event ' + (s.head + 1) + '. Recover the missing sequence before continuing.',
        409,
      )
      const old = rows.get(event.external)
      const created = event.change.kind === 'Create' ? crypto.randomUUID() : undefined
      const next = apply(rows, event, callers, created)
      const log: Log = {
        event,
        actor,
        at: Date.now(),
        before: old ? await fingerprint(old) : null,
        after: await fingerprint(next),
        created,
      }
      await q('INSERT INTO galactique_deltas VALUES($1,$2,$3,$4)', [
        run,
        event.sequence,
        event.token,
        JSON.stringify(log),
      ])
      changed.set(next.external, next)
      s.head++
    }
    await saveRows(q, run, s.writer, Array.from(changed.values()))
  } else {
    check(c.epoch === s.epoch, 'Delivery worker has a stale epoch', 409)
    check(
      c.through <= s.head && c.through <= s.delivered + 100,
      'Deliver up to 100 pending events in one step',
      409,
    )
    const side = alternate(s.writer)
    const rows = await replica(q, run, side)
    const changed = new Map<string, Mirror>()
    const entries = await q<{ doc: Log }>(
      'SELECT doc FROM galactique_deltas WHERE run=$1 AND sequence>$2 AND sequence<=$3 ORDER BY sequence',
      [run, s.delivered, c.through],
    )
    for (const { doc: log } of entries) {
      const { event } = log
      check(
        event.writer === s.writer && event.epoch === s.epoch && event.sequence === s.delivered + 1,
        'Delivery gap or obsolete writer',
        409,
      )
      const prior = rows.get(event.external)
      check(
        (prior ? await fingerprint(prior) : null) === log.before,
        'Receiving copy diverged. Inspect the previous revision.',
        409,
      )
      const next = apply(rows, event, callers, log.created)
      check((await fingerprint(next)) === log.after, 'Receiving copy failed digest validation', 409)
      await q('INSERT INTO galactique_delta_acks VALUES($1,$2,$3,$4,$5)', [
        run,
        event.sequence,
        actor,
        Date.now(),
        log.after,
      ])
      s.delivered++
      changed.set(next.external, next)
    }
    check(s.delivered >= c.through, 'Delivery log is incomplete', 409)
    await saveRows(q, run, side, Array.from(changed.values()))
  }
  await q('UPDATE galactique_drills SET writer=$2,epoch=$3,head=$4,delivered=$5 WHERE run=$1', [
    run,
    s.writer,
    s.epoch,
    s.head,
    s.delivered,
  ])
  return s
}
