import { z } from 'zod'
import { mayWork } from '../shared/model.ts'
import { Platform, check } from './platform.ts'
export class Signals {
  app: Platform
  constructor(app: Platform) {
    this.app = app
  }
  async monitor(id: string) {
    const record = await this.app.require(id)
    check(
      record.table === 'monitor' && mayWork(this.app.schema('monitor'), this.app.user),
      'Monitor unavailable',
      404,
    )
    return record
  }
  async readings(id: string) {
    await this.monitor(id)
    return this.app.q(
      'SELECT external_id AS key,at_ms::float8 AS at,value_ms AS value,limit_ms AS threshold,incident_event AS event FROM galactique_samples WHERE monitor=$1 ORDER BY at_ms DESC,external_id LIMIT 100',
      [id],
    )
  }
  async record(id: string, input: unknown) {
    const { key, value } = z
      .object({
        key: z.string().trim().min(1).max(150),
        value: z.number().finite().nonnegative().max(86400000),
      })
      .parse(input)
    const { app } = this
    const m = await this.monitor(id)
    const [existing] = await app.q<{ value: number; event: string | null }>(
      'SELECT value_ms AS value,incident_event AS event FROM galactique_samples WHERE monitor=$1 AND external_id=$2',
      [id, key],
    )
    if (existing) {
      check(existing.value === value, 'Reading has different value', 409)
      return { ...existing, replayed: true }
    }
    const threshold = Number(m.fields['Threshold (ms)'])
    check(
      m.state === 'Active' && threshold > 0,
      'Activate the monitor and set a positive threshold first',
    )
    const at = Date.now()
    let event: string | null = null
    if (value > threshold) {
      const e = await app.create('event', {
        title: 'Slow response · ' + m.title.slice(0, 140),
        parent: id,
        priority: value >= 2 * threshold ? 1 : 2,
        fields: {
          Source: 'Service monitor',
          'Message key': id,
          'Configuration item': m.fields['Configuration item'] || '',
          Metric: 'Latency (ms)',
          'Observed value': String(value),
          Threshold: String(threshold),
        },
      })
      event = e.id
    } else {
      const [open] = await app.q<{ id: string }>(
        `SELECT id FROM galactique_records WHERE entity='event' AND parent_id=$1 AND ended=0 AND lifecycle IN ('Open','Acknowledged') AND doc->'fields'->>'Source'='Service monitor' ORDER BY updated DESC LIMIT 1`,
        [id],
      )
      if (open) {
        let e = await app.require(open.id)
        if (e.state === 'Open')
          e = await app.mutate(e.id, {
            version: e.version,
            to: 'Acknowledged',
            note: 'Monitor returned to threshold',
          })
        await app.mutate(e.id, {
          version: e.version,
          to: 'Cleared',
          note: 'Recovered at ' + value + ' ms',
        })
        event = e.id
      }
    }
    await app.q('INSERT INTO galactique_samples VALUES($1,$2,$3,$4,$5,$6)', [
      id,
      key,
      at,
      value,
      threshold,
      event,
    ])
    return { event, value, replayed: false }
  }
}
