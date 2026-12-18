import { z } from 'zod'
import { day, mayWork } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'
import { isExternal } from '../shared/participation.ts'
import { assetStates, feedbackTopics, ratedServices } from '../shared/service.ts'
import { check, Platform } from './platform.ts'

const ref = { id: z.string().max(32), version: z.number().int().positive() }
const inUse = "entity='asset' AND lifecycle='In use' AND ended=0"
const holder = "doc->'fields'->>'Assigned to'"
const auditStatus = "COALESCE(doc->'confirmation'->>'status','Unrequested')"
const eligible = `r.reporter=$1 AND r.ended>0 AND r.ended>=$2 AND r.entity=ANY($3::text[])
 AND r.lifecycle NOT IN ('Canceled','Rejected')
 AND NOT EXISTS (SELECT 1 FROM galactique_ratings f WHERE f.record=r.id)`
const invitations = (app: Platform) => [app.user.name, Date.now() - 90 * day, ratedServices]

export async function outstanding(app: Platform) {
  if (isExternal(app.user)) return
  const [row] = await app.q<{ equipment: number; feedback: number }>(
    `
    SELECT (SELECT count(*)::int FROM galactique_records WHERE ${inUse} AND ${holder}=$1 AND ${auditStatus}='Pending') equipment,
    (SELECT count(*)::int FROM galactique_records r WHERE ${eligible}) feedback`,
    invitations(app),
  )
  return row
}
function offset(p: URLSearchParams) {
  return z.coerce
    .number()
    .int()
    .min(0)
    .max(10000000)
    .parse(p.get('offset') || 0)
}

// Possession grants a small projection of a device, never general inventory access.
export async function hardware(app: Platform, p: URLSearchParams) {
  const staff = p.get('view') === 'audit'
  check(
    !isExternal(app.user) && (!staff || mayWork(app.schema('asset'), app.user)),
    'Hardware access required',
    403,
  )
  const status = z.enum(['', ...assetStates]).parse(p.get('status') || '')
  const term = z
    .string()
    .trim()
    .max(180)
    .parse(p.get('q') || '')
  const rows = await app.q<{ doc: Item }>(
    `SELECT doc FROM galactique_records WHERE ${inUse}
    AND ($1::boolean OR ${holder}=$2)
    AND ($3='' OR ${auditStatus}=$3)
    AND ($4='' OR strpos(lower(concat_ws(' ',id,doc->>'title',doc->'fields'->>'Model',doc->'fields'->>'Serial number',${holder})),lower($4))>0)
    ORDER BY CASE ${auditStatus} WHEN 'Pending' THEN 0 WHEN 'Missing' THEN 1 ELSE 2 END,id
    LIMIT 21 OFFSET $5`,
    [staff, app.user.name, status, term, offset(p)],
  )
  return {
    more: rows.length > 20,
    rows: rows.slice(0, 20).map(({ doc: r }) => ({
      id: r.id,
      version: r.version,
      title: r.title,
      model: r.fields.Model || '',
      serial: r.fields['Serial number'] || '',
      holder: r.fields['Assigned to'] || '',
      status: r.confirmation?.status || 'Unrequested',
      at: r.confirmation?.reviewed || r.confirmation?.answered || r.confirmation?.requested,
    })),
  }
}

const hardwareAction = z
  .object({
    ...ref,
    action: z.enum(['request', 'confirm', 'missing', 'review']),
    note: z.string().trim().max(1200).optional(),
  })
  .strict()
export async function confirmHardware(app: Platform, input: unknown) {
  const { id, version, action, note } = hardwareAction.parse(input)
  const staff = action === 'request' || action === 'review'
  check(
    !isExternal(app.user) && (!staff || mayWork(app.schema('asset'), app.user)),
    'Hardware access required',
    403,
  )
  await app.collect('id=$1 AND ' + inUse, [id])
  const r = app.items.find((r) => r.id === id)
  check(r && (staff || r.fields['Assigned to'] === app.user.name), 'Device unavailable', 404)
  check(r.version === version, 'Device changed. Refresh before continuing.', 409)
  const current = r.confirmation
  const now = Date.now()
  let text: string
  if (action === 'request') {
    check(
      !current || ['Confirmed', 'Reviewed'].includes(current.status),
      'Finish the current review first',
      409,
    )
    const person = await app.member(r.fields['Assigned to'])
    check(person && !isExternal(person), 'Choose an active internal account as the equipment holder')
    check(r.fields['Serial number'], 'Add a serial number before requesting confirmation')
    r.confirmation = { status: 'Pending', requested: now }
    text = 'Confirmation requested from ' + person.name
  } else if (action === 'review') {
    check(current?.status === 'Missing', 'No discrepancy to review', 409)
    check(note, 'Describe the investigation outcome')
    current.status = 'Reviewed'
    current.reviewed = now
    text = 'Discrepancy reviewed · ' + note
  } else {
    check(current?.status === 'Pending', 'No pending confirmation', 409)
    current.status = action === 'confirm' ? 'Confirmed' : 'Missing'
    current.answered = now
    text = action === 'confirm' ? 'Possession confirmed' : 'Holder reported missing equipment'
  }
  await app.log(id, 'Equipment', text, true)
  await app.save(r)
  return { id, version: r.version, status: r.confirmation!.status }
}

export async function feedback(app: Platform, p: URLSearchParams) {
  check(!isExternal(app.user), 'Internal account required', 403)
  const rows = await app.q<{ id: string; version: number; title: string; ended: number; table: string }>(
    `
    SELECT r.id,r.version::int AS version,r.doc->>'title' AS title,r.ended::float8 AS ended,r.entity AS "table"
    FROM galactique_records r WHERE ${eligible} ORDER BY r.ended DESC,r.id LIMIT 11 OFFSET $4`,
    [...invitations(app), offset(p)],
  )
  const models = ratedServices.filter((key) => mayWork(app.schema(key), app.user))
  const results = models.length
    ? await app.q<{ table: string; responses: number; average: number; low: number; topics: number[] }>(
        `
    SELECT r.entity AS "table",count(*)::int AS responses,round(avg(f.score),1)::float8 AS average,
    count(*) FILTER (WHERE score<=2)::int AS low,
    ARRAY[${feedbackTopics.map((_, i) => 'count(*) FILTER (WHERE f.topic=$' + (3 + i) + ')::int').join(',')}] AS topics
    FROM galactique_ratings f JOIN galactique_records r ON r.id=f.record
    WHERE f.at_ms>=$1 AND f.score IS NOT NULL AND r.entity=ANY($2::text[])
    GROUP BY r.entity ORDER BY r.entity`,
        [Date.now() - 90 * day, models, ...feedbackTopics],
      )
    : []
  return {
    rows: rows.slice(0, 10),
    more: rows.length > 10,
    staff: !!models.length,
    results: results.map(({ topics, ...r }) => ({
      ...r,
      topics: feedbackTopics.map((label, i) => ({ label, count: topics[i] })),
    })),
  }
}

const survey = z.union([
  z.object({ ...ref, skip: z.literal(true) }).strict(),
  z
    .object({ ...ref, score: z.number().int().min(1).max(5), topic: z.enum(feedbackTopics).optional() })
    .strict(),
])
export async function rate(app: Platform, input: unknown) {
  const data = survey.parse(input)
  const r = await app.require(data.id)
  check(
    !isExternal(app.user) && r.requester === app.user.name && ratedServices.includes(r.table),
    'Only the requester can rate this service',
    403,
  )
  check(r.version === data.version, 'Record changed. Refresh before continuing.', 409)
  check(
    r.ended >= Date.now() - 90 * day && !['Canceled', 'Rejected'].includes(r.state),
    'Only recently completed services can be rated',
  )
  const saved = await app.q(
    `INSERT INTO galactique_ratings(record,actor,score,topic,at_ms) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT DO NOTHING RETURNING record`,
    [
      r.id,
      app.user.name,
      'skip' in data ? null : data.score,
      'skip' in data ? null : data.topic || null,
      Date.now(),
    ],
  )
  check(saved.length, 'Feedback already recorded', 409)
  return { id: r.id }
}
