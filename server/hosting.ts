import { z } from 'zod'
import { availableJobs, basePrice, validCompanyName } from '../shared/hosting.ts'
import type { Instance, Job, HostingOverview } from '../shared/hosting.ts'
import { check } from './platform.ts'
import { bound } from './directory.ts'
import type { Identity } from './directory.ts'
import type { Query } from './tables.ts'

const age = 30 * 86400000
const slug = z.string().trim().toLowerCase().refine(validCompanyName)
const form = z
  .object({
    company: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .regex(/^[^\p{Cc}\p{Cf}]+$/u),
    slug,
    email: z.email().max(254).toLowerCase(),
    purpose: z
      .string()
      .trim()
      .min(8)
      .max(500)
      .regex(/^[^\p{Cf}]+$/u),
  })
  .strict()
const month = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/)
const count = z.number().int().nonnegative()
const cents = count.max(100000000)
const selected = z.object({ id: z.uuid(), version: count }).strict()
const decision = z.discriminatedUnion('action', [
  selected.extend({
    action: z.literal('approve'),
    verified: z.literal(true),
    price: z.literal(basePrice),
    slug,
  }),
  selected.extend({ action: z.literal('cost'), month, hosting: cents, ai: cents }),
  selected.extend({
    action: z.enum([
      'decline',
      'delivered',
      'retry',
      'interrupt',
      'check',
      'upgrade',
      'drill',
      'suspend',
      'resume',
      'retire',
    ]),
    slug,
  }),
])
const result = z.discriminatedUnion('action', [
  selected.extend({ action: z.literal('claim') }),
  selected.extend({ action: z.literal('failed') }),
  selected.extend({
    action: z.literal('complete'),
    report: z
      .object({
        release: z.string().regex(/^[a-f0-9]{64}$/),
        backup: count,
        month,
        requests: count,
        input: count,
        output: count,
        missing: count,
      })
      .strict(),
  }),
])

export async function hostingSchema(q: Query) {
  await q(`CREATE TABLE IF NOT EXISTS galactique_hosting(
 id uuid PRIMARY KEY,company text NOT NULL,slug text NOT NULL,email text NOT NULL,purpose text NOT NULL,
 created bigint NOT NULL, updated bigint NOT NULL,state text NOT NULL,job text,version int NOT NULL DEFAULT 0,
 delivered boolean NOT NULL DEFAULT false,report jsonb)`)
  await q(
    "CREATE UNIQUE INDEX IF NOT EXISTS galactique_host_pending ON galactique_hosting(email,slug) WHERE state='pending'",
  )
  await q(
    "CREATE UNIQUE INDEX IF NOT EXISTS galactique_host_reserved ON galactique_hosting(slug) WHERE state<>'pending'",
  )
  await q(`CREATE TABLE IF NOT EXISTS galactique_host_costs(
 id uuid REFERENCES galactique_hosting(id),month text,hosting int NOT NULL,ai int NOT NULL,PRIMARY KEY(id,month))`)
}
export async function expireRequests(q: Query, now: number) {
  await q("DELETE FROM galactique_hosting WHERE state='pending' AND created<$1", [now - age])
}
export async function requestInstance(q: Query, input: unknown) {
  const data = form.parse(input)
  const now = Date.now()
  await expireRequests(q, now)
  const [row] = await q<{ n: number }>(
    "SELECT count(*)::int n FROM galactique_hosting WHERE state='pending'",
  )
  check(row.n < 250, 'Requests are temporarily full. Try again later.', 429)
  // Never disclose an existing request, account, or hostname via the receipt.
  await q(
    `INSERT INTO galactique_hosting(id,company,slug,email,purpose,created,updated,state)
 VALUES($1,$2,$3,$4,$5,$6,$6,'pending') ON CONFLICT DO NOTHING`,
    [crypto.randomUUID(), data.company, data.slug, data.email, data.purpose, now],
  )
  return { ok: true }
}
const columns =
  'id,company,slug,email,purpose,created::float8,updated::float8,state,job,version,delivered,report'
export async function ownerOnly(q: Query, actor: Identity) {
  await bound(q, actor)
  const [owner] = await q(
    "SELECT 1 FROM galactique_principals WHERE subject=$1 AND account='admin' AND role='admin' AND active AND NOT ui_managed",
    [actor.subject],
  )
  check(owner && !actor.impersonation, 'Only the hosting operator can access this page.', 403)
}
export async function hosting(q: Query, actor: Identity, worker: boolean, input?: unknown) {
  await ownerOnly(q, actor)
  const now = Date.now()
  if (input === undefined) {
    if (worker)
      return q(
        "SELECT id,version,slug,job FROM galactique_hosting WHERE state='queued' ORDER BY updated",
      )
    await expireRequests(q, now)
    const overview: HostingOverview = {
      instances: await q(`SELECT ${columns} FROM galactique_hosting ORDER BY created DESC`),
      events: await q(`SELECT at_ms::float8 AS at, verb AS action, split_part(route,'/',2) AS slug
 FROM galactique_audit WHERE route LIKE 'hosting/%' ORDER BY id DESC LIMIT 100`),
      costs: await q('SELECT id,month,hosting,ai FROM galactique_host_costs ORDER BY month DESC'),
    }
    return overview
  }
  const cmd = worker ? result.parse(input) : decision.parse(input)
  const [row] = await q<Instance>(
    `SELECT ${columns} FROM galactique_hosting WHERE id=$1 AND version=$2 FOR UPDATE`,
    [cmd.id, cmd.version],
  )
  check(
    row && (!('slug' in cmd) || cmd.slug === row.slug),
    'Request changed. Refresh before continuing.',
    409,
  )
  const audit = async (action: string) =>
    q("INSERT INTO galactique_audit(at_ms,request,actor,verb,route) VALUES($1,$2,'admin',$3,$4)", [
      now,
      actor.request,
      action,
      'hosting/' + row.slug + '/' + row.id,
    ])
  const expect = (ok: boolean) =>
    check(ok, 'This action is no longer available. Refresh and try again.', 409)
  let state = row.state,
    job = row.job,
    report = row.report,
    delivered = row.delivered
  switch (cmd.action) {
    case 'decline':
      expect(state === 'pending')
      await q('DELETE FROM galactique_hosting WHERE id=$1', [row.id])
      await audit('Declined')
      return { ok: true }
    case 'approve': {
      expect(state === 'pending' && row.created >= now - age)
      const existing = await q("SELECT id FROM galactique_hosting WHERE slug=$1 AND state<>'pending'", [
        row.slug,
      ])
      check(!existing.length, 'This address has already been assigned.', 409)
      state = 'queued'
      job = 'provision'
      break
    }
    case 'claim':
      expect(state === 'queued')
      state = 'running'
      break
    case 'failed':
      expect(state === 'running')
      state = 'failed'
      break
    case 'interrupt':
      expect(state === 'running' && row.updated < now - 3600000)
      state = 'failed'
      break
    case 'retry':
      expect(state === 'failed')
      state = 'queued'
      break
    case 'complete':
      expect(state === 'running' && !!job)
      report = cmd.report
      state = job === 'suspend' ? 'suspended' : job === 'retire' ? 'archived' : 'ready'
      job = null
      break
    case 'delivered':
      expect(state === 'ready' && !delivered)
      delivered = true
      break
    case 'cost':
      expect(state !== 'pending' && state !== 'running')
      await q(
        `INSERT INTO galactique_host_costs VALUES($1,$2,$3,$4) ON CONFLICT(id,month)
 DO UPDATE SET hosting=excluded.hosting,ai=excluded.ai`,
        [row.id, cmd.month, cmd.hosting, cmd.ai],
      )
      break
    default:
      expect(!!availableJobs[state]?.includes(cmd.action as Job))
      job = cmd.action
      state = 'queued'
  }
  await q(
    `UPDATE galactique_hosting SET version=version+1,state=$2,job=$3,updated=$4,report=$5,delivered=$6,
 purpose=CASE WHEN state='pending' THEN '' ELSE purpose END WHERE id=$1`,
    [row.id, state, job, now, report, delivered],
  )
  await audit(
    cmd.action === 'cost'
      ? `cost ${cmd.month} ${cmd.hosting}+${cmd.ai} cents`
      : `${cmd.action} ${job ?? row.job ?? ''}`.trim(),
  )
  return {
    id: row.id,
    slug: row.slug,
    job,
    version: row.version + 1,
    state,
    ...(worker && cmd.action === 'claim' && job === 'provision' ? { email: row.email } : {}),
  }
}
