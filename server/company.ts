import { z } from 'zod'
import type { Platform } from './platform.ts'
import { Fault } from './platform.ts'
import type { Inbox } from '../shared/company.ts'
import { check, codeSchema, validate, utcToday } from './company/core.ts'
import type { Context, Definition, Panel } from './company/core.ts'
import type { Detail, Form, Module, Workspace } from '../shared/company.ts'
import { fingerprint, sha } from '../shared/staging.ts'
import { workforce } from './company/workforce.ts'
import { payroll } from './company/payroll.ts'
import { finance } from './company/finance.ts'
import { programs } from './company/programs.ts'
import { collaboration } from './company/collaboration.ts'

const definitions: Definition<unknown>[] = [
  ...workforce,
  ...payroll,
  ...finance,
  ...programs,
  ...collaboration,
]
const command = z.strictObject({
  kind: z.string(),
  code: codeSchema,
  version: z.int().nonnegative(),
  action: z.string().max(50),
  token: z.uuid(),
  values: z
    .record(z.string().max(60), z.string().max(500000))
    .refine((v) => Object.keys(v).length <= 40),
})
const form = ({ id, label, fields }: Form): Form => ({ id, label, fields })
function moduleFor(app: Platform, spec: Definition<unknown>): Module {
  const { key, section, title, description } = spec
  return {
    key,
    section,
    title,
    description,
    ...(spec.canStart(app) ? { start: { id: 'start', label: 'Create', fields: spec.fields(app) } } : {}),
  }
}
type Case = { version: number; doc: unknown; code: string }
// Routine actions like changing a title do not represent work waiting for a decision.
const attention: Record<string, string[]> = {
  conversion: ['approve', 'end', 'hire'],
  benefits: ['ack'],
  awards: ['decide', 'publish'],
  talent: ['assess', 'release', 'calibrate'],
  pay: ['reverse', 'settle', 'journal'],
  contracts: ['invoice', 'earn'],
  receiving: ['close'],
  payments: ['confirm', 'release', 'journal'],
  equipment: ['depreciate'],
  projects: ['bill'],
  group: ['approve'],
  grants: ['review', 'close', 'bill'],
  admissions: ['reply', 'review', 'material'],
  handoff: ['consent', 'receive'],
}
export async function inbox(app: Platform, params: URLSearchParams): Promise<Inbox> {
  const page = z.coerce
    .number()
    .int()
    .min(0)
    .max(100000)
    .parse(params.get('page') || 0)
  const actor = app.user.name
  const broad = definitions.filter((d) => attention[d.key] && d.all?.(app)).map((d) => d.key)
  const records = await app.q<Case & { kind: string }>(
    'SELECT kind,code,version,doc FROM galactique_company_cases WHERE kind=ANY($1::text[]) AND (kind=ANY($2::text[]) OR participants @> ARRAY[$3::text]) ORDER BY updated DESC,kind,code LIMIT 41 OFFSET $4',
    [Object.keys(attention), broad, actor, 40 * page],
  )
  const result: Inbox = { items: [], more: records.length > 40 }
  for (const { kind, code, doc } of records.slice(0, 40)) {
    const spec = definitions.find((d) => d.key === kind)!
    try {
      const view = await spec.render(
        {
          kind,
          code,
          actor,
          app,
          today: utcToday(),
          reserve: async () => {
            throw Error('Read only')
          },
        },
        doc,
      )
      if (!view) continue
      const step = attention[kind].map((id) => view.actions.find((a) => a.id === id)).find(Boolean)
      if (step)
        result.items.push({
          kind,
          module: spec.title,
          code,
          title: view.title,
          status: view.status,
          step: step.id,
          label: step.label,
        })
    } catch (e) {
      if (!(e instanceof Fault)) throw e
      // A dependency may no longer be available to the actor. Omit its details.
    }
  }
  return result
}
export async function company(app: Platform, write: boolean, body: unknown, params: URLSearchParams) {
  const { q, user } = app,
    actor = user.name
  const c = write ? command.parse(body) : null
  const kind = c?.kind ?? params.get('kind')
  if (!kind && !write) return definitions.map((d) => moduleFor(app, d))
  const spec = definitions.find((d) => d.key === kind)
  check(spec && kind, 'Unknown workflow', 404)
  const team = params.get('team') === '1'
  if (team) check(kind === 'channels' || kind === 'mail', 'Choose a channel or mailbox')
  const module = moduleFor(app, spec)
  const code = c?.code ?? (params.get('code') ? codeSchema.parse(params.get('code')) : '')
  const broad = spec.all?.(app) ?? false
  function ctx(code: string): Context {
    return {
      actor,
      app,
      team,
      code,
      kind: module.key,
      today: utcToday(),
      reserve: async (scope, key) => {
        check(write, 'Read only')
        const added = await q(
          'INSERT INTO galactique_company_links VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING source',
          [scope, key, module.key, code],
        )
        check(added.length, 'Reference already used for ' + scope, 409)
      },
    }
  }
  async function load(r: Case) {
    return spec!.render(ctx(r.code), r.doc)
  }
  function detail(r: Case, p: Panel): Detail {
    return {
      code: r.code,
      version: r.version,
      title: p.title,
      status: p.status,
      facts: p.facts,
      rows: p.rows,
      actions: p.actions.map(form),
    }
  }
  const [existing] = code
    ? await q<Case>(
        'SELECT code,version,doc FROM galactique_company_cases WHERE kind=$1 AND code=$2 AND ($3 OR participants @> ARRAY[$4::text])' +
          (write ? ' FOR UPDATE' : ''),
        [kind, code, broad, actor],
      )
    : []
  const visible = existing ? await load(existing) : undefined
  if (!c) {
    if (code) check(existing && visible, 'Workspace unavailable', 404)
    if (team) {
      check(existing && visible?.team, 'Workspace unavailable', 404)
      return { ...visible.team, version: existing.version }
    }
    if (params.has('file')) {
      const hash = sha.parse(params.get('file'))
      check(
        visible?.rows.some((r) => r.file === hash),
        'File unavailable',
        404,
      )
      const [file] = await q<{ bytes: string }>(
        "SELECT encode(body,'base64') AS bytes FROM galactique_company_files WHERE kind=$1 AND code=$2 AND digest=$3",
        [kind, code, hash],
      )
      check(file, 'File unavailable', 404)
      return file
    }
    const search = params.get('search')?.trim().toUpperCase() || ''
    const cases = await q<Case>(
      'SELECT code,version,doc FROM galactique_company_cases WHERE kind=$1 AND ($2 OR participants @> ARRAY[$3::text]) AND strpos(code,$4)>0 ORDER BY updated DESC,code LIMIT 101',
      [kind, broad, actor, search],
    )
    const result: Workspace = { module, items: [], more: cases.length > 100 }
    for (const r of cases.slice(0, 100)) {
      const p = r.code === code ? visible : await load(r)
      if (!p) continue
      result.items.push({ code: r.code, title: p.title, status: p.status, version: r.version })
      if (!code && !result.detail) result.detail = detail(r, p)
    }
    if (visible && existing) result.detail = detail(existing, visible)
    return result
  }
  const sig = await fingerprint(c)
  const [prior] = await q<{ actor: string; signature: string; version: number }>(
    'SELECT actor,signature,version FROM galactique_company_actions WHERE token=$1',
    [c.token],
  )
  if (prior) {
    check(prior.actor === actor && prior.signature === sig, 'Request ID already used', 409)
    return { code, version: prior.version }
  }
  let doc: unknown
  if (c.action === 'start') {
    check(module.start, 'Creation unavailable', 403)
    check(!existing && c.version === 0, 'Choose an unused code', 409)
    doc = await spec.create(ctx(code), await validate(app, module.start.fields, c.values))
  } else {
    check(existing && visible, 'Workspace unavailable', 404)
    check(c.version === existing.version, 'Work changed. Refresh before acting.', 409)
    const action = visible.actions.find((a) => a.id === c.action)
    check(action, 'Action unavailable for this role or state', 403)
    await action.run(await validate(app, action.fields, c.values))
    doc = existing.doc
  }
  const participants = [...new Set(spec.members(doc).filter(Boolean))]
  const version = c.version + 1,
    at = Date.now(),
    json = JSON.stringify(doc)
  check(
    new TextEncoder().encode(json).length <= 2000000,
    'This workspace has reached its 2 MB record limit',
  )
  const saved = await q(
    c.action === 'start'
      ? 'INSERT INTO galactique_company_cases VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING code'
      : 'UPDATE galactique_company_cases SET version=$3,updated=$4,participants=$5,doc=$6 WHERE kind=$1 AND code=$2 AND version=$3-1 RETURNING code',
    [kind, code, version, at, participants, json],
  )
  check(saved.length, 'Code or version conflict', 409)
  await q('INSERT INTO galactique_company_actions VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
    c.token,
    kind,
    code,
    version,
    actor,
    c.action,
    at,
    sig,
    await fingerprint(doc),
  ])
  return { code, version }
}
