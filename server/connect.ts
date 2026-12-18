import { z } from 'zod'
import { Platform, check } from './platform.ts'
import type { Query } from './tables.ts'
const name = z.string().regex(/^[a-z][a-z0-9_-]{1,48}$/)
const external = z.string().trim().min(1).max(160)
const seq = z.string().regex(/^[1-9][0-9]{0,17}$/)
export class Connect {
  app: Platform
  q: Query
  constructor(app: Platform) {
    this.app = app
    this.q = app.q
  }
  async receive(input: unknown) {
    this.app.admin()
    const rows = z
      .array(z.object({ source: name, external, model: name, data: z.record(z.string(), z.unknown()) }))
      .min(1)
      .max(250)
      .parse(input)
    const results = []
    for (const r of rows) {
      const actor = 'intake/' + r.source
      const [request] = await this.q<{ result: { id: string } | null; same: boolean }>(
        `
 INSERT INTO galactique_commands(actor,token,signature) VALUES($1,$2,($3::jsonb)::text)
 ON CONFLICT(actor,token) DO UPDATE SET token=EXCLUDED.token RETURNING result,signature=($3::jsonb)::text AS same`,
        [actor, r.external, JSON.stringify({ model: r.model, data: r.data })],
      )
      check(request.same, 'Source ID already has different input', 409)
      if (request.result) {
        results.push({ ...request.result, replayed: true })
        continue
      }
      const row = await this.app.create(r.model, r.data)
      const result = { id: row.id, version: row.version }
      await this.q('UPDATE galactique_commands SET result=$3 WHERE actor=$1 AND token=$2', [
        actor,
        r.external,
        JSON.stringify(result),
      ])
      await this.app.log(row.id, 'Imported', r.source + ' • ' + r.external, true)
      results.push({ ...result, replayed: false })
    }
    return results
  }
  async create(input: unknown) {
    this.app.admin()
    const spec = z.object({ name, models: z.array(name).min(1).max(100) }).parse(input)
    for (const model of spec.models) this.app.schema(model)
    const rows = await this.q(
      'INSERT INTO galactique_feeds VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING name',
      [spec.name, spec.models, Date.now()],
    )
    check(rows.length, 'Feed already exists', 409)
    await this.app.log('', 'Integration', 'Created delivery feed ' + spec.name, true)
    return spec
  }
  async status(now = Date.now()) {
    this.app.admin()
    return this.q(
      `SELECT f.name,f.models,
 count(d.seq) FILTER(WHERE d.status IN ('ready','leased') AND d.available<=$1 AND attempts<5)::int ready,
 count(d.seq) FILTER(WHERE d.status='leased' AND d.available>$1)::int leased,
 count(d.seq) FILTER(WHERE d.status='ready' AND d.available>$1)::int delayed,
 count(d.seq) FILTER(WHERE d.status='failed' OR (d.status='leased' AND attempts>=5 AND d.available<=$1))::int failed,
 count(d.seq) FILTER(WHERE d.status='done')::int delivered
 FROM galactique_feeds f LEFT JOIN galactique_deliveries d ON d.feed=f.name GROUP BY f.name ORDER BY f.name`,
      [now],
    )
  }
  async failures(feed: string) {
    this.app.admin()
    return this.q(
      `SELECT d.seq::text,e.topic,e.record,d.reason FROM galactique_deliveries d JOIN galactique_stream e USING(seq)
 WHERE feed=$1 AND (status='failed' OR (status='leased' AND attempts>=5 AND available<=$2)) ORDER BY d.seq LIMIT 100`,
      [feed, Date.now()],
    )
  }
  async operate(feed: string, op: string, input: unknown, now = Date.now()) {
    this.app.admin()
    check(
      (await this.q('SELECT 1 FROM galactique_feeds WHERE name=$1', [feed])).length,
      'Unknown feed',
      404,
    )
    if (op === 'claim') {
      const { limit } = z.object({ limit: z.number().int().min(1).max(100).default(25) }).parse(input)
      const lease = crypto.randomUUID()
      const rows = await this.q(
        `WITH batch AS (
 SELECT seq FROM galactique_deliveries WHERE feed=$1 AND status IN ('leased','ready') AND attempts<5 AND available<=$2
 ORDER BY seq LIMIT $3 FOR UPDATE SKIP LOCKED
 ), taken AS (
 UPDATE galactique_deliveries d SET status='leased',lease=$4,attempts=attempts+1,available=$5
 FROM batch WHERE d.feed=$1 AND d.seq=batch.seq RETURNING d.seq,d.attempts
 ) SELECT e.seq::text,e.topic,e.record,e.revision,t.attempts,v.doc AS snapshot
 FROM taken t JOIN galactique_stream e USING(seq) JOIN galactique_versions v ON v.record=e.record AND v.version=e.revision ORDER BY e.seq`,
        [feed, now, limit, lease, now + 60000],
      )
      return { lease, expires: now + 60000, rows }
    }
    if (op === 'replay') {
      const id = z.object({ seq }).parse(input).seq
      const restored = await this.q(
        `UPDATE galactique_deliveries SET status='ready',attempts=0,available=0,lease=NULL,reason=NULL
 WHERE feed=$1 AND seq=$2 AND (status='failed' OR (status='leased' AND attempts>=5 AND available<=$3)) RETURNING seq`,
        [feed, id, now],
      )
      check(restored.length, 'Delivery is not failed', 409)
      await this.app.log('', 'Integration', 'Retried delivery ' + feed + ' • ' + id, true)
      return { restored: id }
    }
    check(['ack', 'retry'].includes(op), 'Unsupported feed operation', 404)
    const batch = z
      .object({
        lease: z.uuid(),
        ids: z.array(seq).min(1).max(100),
        reason: z.string().max(256).optional(),
      })
      .parse(input)
    const updated = await this.q(
      `UPDATE galactique_deliveries SET
 status=CASE WHEN $5::boolean THEN 'done' WHEN attempts>=5 THEN 'failed' ELSE 'ready' END,
 available=$4::bigint+30000*(1<<attempts),lease=NULL,reason=$6
 WHERE feed=$1 AND lease=$2 AND seq=ANY($3::bigint[]) AND status='leased' AND available>$4 RETURNING seq`,
      [feed, batch.lease, batch.ids, now, op === 'ack', batch.reason || ''],
    )
    check(updated.length === batch.ids.length, 'Invalid or expired delivery lease', 409)
    return { count: updated.length }
  }
}
