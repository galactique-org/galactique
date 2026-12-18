import { z } from 'zod'
import { businessWeek, deadline } from '../shared/incident-clock.ts'
import type { ServicePolicy } from '../shared/incident-clock.ts'
import { check, Fault } from './platform.ts'
import type { Platform } from './platform.ts'
import type { Query } from './tables.ts'

export async function servicePolicy(q: Query): Promise<ServicePolicy> {
  const [row] = await q<{ doc: ServicePolicy }>(
    "SELECT doc FROM galactique_config WHERE id='service-calendar'",
  )
  return row?.doc ?? { calendar: null, version: 0, actor: '', at: 0 }
}
export async function calendar(app: Platform, write: boolean, body: unknown) {
  app.admin()
  const { q } = app
  const current = await servicePolicy(q)
  if (!write) return current
  const { calendar, version } = z
    .strictObject({ calendar: businessWeek.nullable(), version: z.int().nonnegative() })
    .parse(body)
  check(version === current.version, 'Calendar changed. Reload before publishing.', 409)
  const policy = { version: version + 1, calendar, at: Date.now(), actor: app.user.name }
  if (calendar)
    try {
      deadline({ calendar, version: policy.version, holds: [] }, policy.at, 4)
    } catch {
      throw new Fault('Choose a valid time zone with unambiguous shift boundaries')
    }
  await q(
    "INSERT INTO galactique_config VALUES('service-calendar',$1) ON CONFLICT(id) DO UPDATE SET doc=excluded.doc",
    [JSON.stringify(policy)],
  )
  await q('INSERT INTO galactique_service_policies VALUES($1,$2)', [
    policy.version,
    JSON.stringify(policy),
  ])
  return policy
}
