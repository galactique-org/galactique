import { z } from 'zod'
import { base } from './catalog.ts'
import { groups } from './model.ts'
import { businessClock, businessWeek, instant, serviceClock } from './incident-clock.ts'

export const maxReviewBytes = 4 * 1024 * 1024
const token = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/)
const column = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/)
const count = z.int().nonnegative().max(1000000)
const mapping = z.record(token, z.string().min(1).max(100))
const choiceTable = z.strictObject({
  state: mapping,
  priority: mapping,
  category: mapping,
  assignment_group: mapping,
})
export const extract = z.strictObject({
  format: z.literal('galactique-incident-review-1'),
  manifest: z.strictObject({
    source: token,
    asOf: instant,
    expectedRows: z.int().positive().max(2000),
    expectedPages: z.int().positive().max(20),
    fields: z.array(column).min(1).max(80),
    people: z.array(z.strictObject({ source: token, account: token })).max(5000),
    choices: choiceTable,
    automations: z.array(token).max(250),
    calendar: businessWeek,
  }),
  pages: z
    .array(
      z.strictObject({
        page: z.int().positive().max(20),
        result: z
          .array(
            z.strictObject({
              record: z.record(column, z.string().max(32000)).refine((r) => Object.keys(r).length <= 80),
              journal: z.strictObject({ total: count, public: count, internal: count }).optional(),
              attachments: z.strictObject({ total: count, verified: count }).optional(),
              clock: serviceClock.optional(),
            }),
          )
          .max(100),
      }),
    )
    .max(20),
})
export type Extract = z.infer<typeof extract>
export type Choices = Extract['manifest']['choices']
export type ChoiceKey = keyof Choices

// A reviewed codebook contains no source records and is scoped to one source instance.
export function readMappings(text: string, source: string): Choices {
  const invalid = Error('Choose a mapping file for this source. Check the source ID and choice codes.')
  if (new TextEncoder().encode(text).length > maxReviewBytes) throw invalid
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw invalid
  }
  const result = z
    .strictObject({
      format: z.literal('galactique-incident-mapping-1'),
      source: z.literal(source),
      choices: choiceTable,
    })
    .safeParse(raw)
  if (!result.success) throw invalid
  return result.data.choices
}

// Return only fixed errors to clients. A schema exception may include parts of an uploaded file.
export function parseExtract(text: string): Extract {
  if (new TextEncoder().encode(text).length > maxReviewBytes)
    throw Error('Choose a JSON file up to 4 MiB.')
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw Error('Invalid JSON. Check the downloaded example for the expected format.')
  }
  const validated = extract.safeParse(raw)
  if (!validated.success) {
    const path = validated.error.issues[0]?.path ?? []
    const where =
      path[0] === 'pages' && typeof path[1] === 'number'
        ? 'page entry ' + (path[1] + 1) + (typeof path[3] === 'number' ? ' · row ' + (path[3] + 1) : '')
        : 'format and manifest'
    throw Error(
      'Check the ' + where + ' against the example. Use one galactique-incident-review-1 snapshot.',
    )
  }
  return validated.data
}

const incident = base.find((model) => model.key === 'incident')!
export const targets: Record<ChoiceKey, string[]> = {
  state: [...incident.states, 'Canceled'],
  priority: ['1', '2', '3', '4'],
  category: incident.fields.find((field) => field.label === 'Category')!.options!,
  assignment_group: groups,
}
const required = [
  'sys_id',
  'sys_mod_count',
  'number',
  'short_description',
  'caller_id',
  'state',
  'priority',
  'opened_at',
]
const fields = new Set([
  ...required,
  'description',
  'assigned_to',
  'category',
  'assignment_group',
  'parent_incident',
  'hold_reason',
  'resolved_at',
  'closed_at',
  'close_notes',
])
export const reasons = {
  scope: [
    'Incomplete snapshot',
    'Compare the expected row count, unique IDs and numbered pages to the source. Supply every page exactly once.',
  ],
  schema: [
    'Field inventory differs',
    'Declare all exported fields once. Include the required columns on every row.',
  ],
  unsupported: [
    'Unsupported field',
    'Define a reviewed destination for this column before relying on its contents.',
  ],
  automation: [
    'Unverified automation',
    'Document the rule and replay its outcomes in isolation. Scripts are never executed here.',
  ],
  identifier: [
    'Invalid source key',
    'Supply a stable source ID, incident number and a nonnegative integer revision.',
  ],
  duplicate: [
    'Duplicate record',
    'Remove repeated rows from the extract and verify the expected unique count.',
  ],
  conflict: [
    'Conflicting revision',
    'Re-extract the incident at a consistent cutoff. Reconcile conflicting versions before retrying.',
  ],
  number: ['Reused incident number', 'Resolve aliases before attaching history to an incident.'],
  content: [
    'Invalid text field',
    'Provide a title of 1–180 characters and keep description, notes and hold reason within 24,000 characters.',
  ],
  choice: [
    'Unmapped choice',
    'Match the source code to a permitted value in Choices. Check the source dictionary before deciding.',
  ],
  identity: [
    'Unresolved person',
    'Map each caller and assignee to one unique account. Resolve duplicates with the directory owner.',
  ],
  parent: [
    'Unresolved parent',
    'Include the parent in the same snapshot. Resolve duplicate, circular or missing references.',
  ],
  journal: [
    'Journal visibility unverified',
    'Reconcile the public and internal counts with the source total. Keep private notes separate.',
  ],
  files: [
    'Attachments unverified',
    'Provide counts and verify each file against its source checksum before marking it verified.',
  ],
  lifecycle: [
    'Incomplete lifecycle',
    'Verify opening, resolution and closure dates and notes, or the reason for the current hold.',
  ],
  calendar: [
    'Unsupported calendar',
    'Supply an IANA time zone and unambiguous weekday shift boundaries.',
  ],
  clock: [
    'Incomplete service clock',
    'Provide the service budget, source balance and ordered hold intervals. Check lifecycle dates and the 366-day review window.',
  ],
  drift: [
    'Service clock differs',
    'Compare holidays, time zone, hold segments and budget with the source. Preserve any overdue minutes.',
  ],
} as const
export type Reason = keyof typeof reasons
type Finding = {
  code: Reason
  id?: string
  page?: number
  row?: number
  field?: string
  detail?: string
}
export type Review = ReturnType<typeof reviewIncidents>

export function reviewIncidents(input: Extract, choices: Choices = input.manifest.choices) {
  const { manifest: m, pages } = input
  const asOf = Date.parse(m.asOf)
  const findings: Finding[] = []
  const declared = new Set(m.fields)
  const columns = new Set([...m.fields, ...required])
  const rows = pages.flatMap((p) => p.result.map((entry, i) => ({ ...entry, page: p.page, row: i + 1 })))
  const coverage = new Map<string, number>()
  const seen = new Map<string, typeof rows>()
  const numbers = new Map<string, Set<string>>()
  const people = new Map<string, string>(),
    accounts = new Set<string>(),
    ambiguous = new Set<string>(),
    sharedAccounts = new Set<string>()
  for (const { source, account } of m.people) {
    if (people.has(source)) ambiguous.add(source)
    if (accounts.has(account)) sharedAccounts.add(account)
    people.set(source, account)
    accounts.add(account)
  }
  if (ambiguous.size || sharedAccounts.size) findings.push({ code: 'identity', field: 'people' })
  const validKey = (s: string) => token.safeParse(s).success
  for (const entry of rows) {
    const r = entry.record
    for (const key of Object.keys(r)) {
      columns.add(key)
      coverage.set(key, (coverage.get(key) ?? 0) + 1)
    }
    if (!validKey(r.sys_id)) continue
    const list = seen.get(r.sys_id) ?? []
    list.push(entry)
    seen.set(r.sys_id, list)
    const ids = numbers.get(r.number) ?? new Set<string>()
    ids.add(r.sys_id)
    numbers.set(r.number, ids)
  }
  const pageSet = new Set(pages.map((p) => p.page))
  if (
    pageSet.size !== m.expectedPages ||
    pages.length !== pageSet.size ||
    pages.some((p) => p.page > m.expectedPages || !p.result.length) ||
    rows.length !== m.expectedRows ||
    seen.size !== m.expectedRows
  )
    findings.push({ code: 'scope' })
  if (declared.size !== m.fields.length) findings.push({ code: 'schema' })
  const inventory = Array.from(columns, (field) => {
    const supported = fields.has(field),
      present = coverage.get(field) ?? 0
    if (!declared.has(field) || present !== rows.length) findings.push({ code: 'schema', field })
    if (!supported) findings.push({ code: 'unsupported', field })
    return { field, supported, declared: declared.has(field), present }
  })
  for (const id of m.automations) findings.push({ code: 'automation', id })
  let minutes: ReturnType<typeof businessClock> | undefined
  try {
    minutes = businessClock(m.calendar, asOf)
  } catch {
    findings.push({ code: 'calendar' })
  }

  // Follow only unambiguous paths. Memoization also flags children of a cycle or missing parent.
  const parents = new Map<string, boolean>()
  function linked(start: string) {
    const path = new Set<string>()
    let id = start
    while (id && !path.has(id) && !parents.has(id)) {
      const hits = seen.get(id)
      if (hits?.length !== 1) break
      path.add(id)
      id = hits[0].record.parent_incident
    }
    const ok = !id || parents.get(id) === true
    for (const key of path) parents.set(key, ok)
    return ok
  }
  const duplicates = new Map<string, Reason>()
  for (const [id, hits] of seen) {
    if (hits.length < 2) continue
    const signatures = new Set(
      hits.map(({ record, journal, attachments, clock }) =>
        JSON.stringify([
          Object.keys(record)
            .sort()
            .map((k) => [k, record[k]]),
          journal,
          attachments,
          clock,
        ]),
      ),
    )
    duplicates.set(id, signatures.size === 1 ? 'duplicate' : 'conflict')
  }
  const codes = new Map<string, { field: ChoiceKey; value: string; count: number; target: string }>()
  const clocks: { id: string; source: number; calculated: number }[] = []
  let blockedRows = 0,
    internalNotes = 0,
    attachments = 0
  for (const { record: r, page, row, journal, attachments: files, clock } of rows) {
    const id = validKey(r.sys_id) ? r.sys_id : undefined
    const start = findings.length
    function flag(code: Reason, field?: string, detail?: string) {
      findings.push({ code, id, page, row, field, detail })
    }
    if (!id || !validKey(r.number) || !/^\d{1,18}$/.test(r.sys_mod_count)) flag('identifier')
    const repeated = id && duplicates.get(id)
    if (repeated) flag(repeated)
    if ((numbers.get(r.number)?.size ?? 0) > 1) flag('number', 'number')
    for (const key of required) if (!Object.hasOwn(r, key)) flag('schema', key)
    for (const key of Object.keys(r)) {
      if (!fields.has(key)) flag('unsupported', key)
      else if (!declared.has(key)) flag('schema', key)
    }
    if (!r.short_description?.trim() || r.short_description.trim().length > 180)
      flag('content', 'short_description')
    for (const field of ['description', 'close_notes', 'hold_reason'])
      if (r[field]?.length > 24000) flag('content', field)
    for (const field of ['caller_id', 'assigned_to']) {
      const key = r[field]
      if (!key && field === 'assigned_to') continue
      const account = people.get(key)
      if (!account || ambiguous.has(key) || sharedAccounts.has(account)) flag('identity', field)
    }
    if (r.parent_incident && (!id || !linked(id))) flag('parent', 'parent_incident')
    function mapped(field: ChoiceKey) {
      const value = r[field]
      if (!value && (field === 'category' || field === 'assignment_group')) return
      const target = Object.hasOwn(choices[field], value) ? choices[field][value] : undefined
      const destination = target && targets[field].includes(target) ? target : ''
      if (value && validKey(value)) {
        const key = field + '/' + value
        const issue = codes.get(key) ?? { field, value, count: 0, target: destination }
        issue.count++
        codes.set(key, issue)
        if (destination) return destination
      }
      flag(
        'choice',
        field,
        validKey(value) ? 'Source code ' + value + '.' : 'Supply a nonempty code in the snapshot.',
      )
    }
    const state = mapped('state')
    mapped('priority')
    mapped('category')
    mapped('assignment_group')
    if (!journal || journal.total !== journal.public + journal.internal)
      flag(
        'journal',
        undefined,
        journal
          ? journal.public + journal.internal + ' classified against ' + journal.total + ' recorded.'
          : 'Missing journal counts.',
      )
    if (!files || files.total !== files.verified)
      flag(
        'files',
        undefined,
        files
          ? files.verified + ' verified against ' + files.total + ' recorded.'
          : 'Missing attachment counts.',
      )
    internalNotes += journal?.internal ?? 0
    attachments += files?.total ?? 0
    function at(value: string) {
      return instant.safeParse(value).success ? Date.parse(value) : NaN
    }
    const opened = at(r.opened_at),
      resolved = at(r.resolved_at),
      closed = at(r.closed_at)
    const final = state === 'Closed' || state === 'Canceled'
    const fixed = state === 'Resolved' || state === 'Closed'
    const until = fixed ? resolved : final ? closed : asOf
    const lifecycle =
      opened <= asOf &&
      (fixed ? resolved >= opened && resolved <= asOf && !!r.close_notes?.trim() : !r.resolved_at) &&
      (final ? closed >= until && closed <= asOf && closed >= opened : !r.closed_at) &&
      (state !== 'On hold' || !!r.hold_reason?.trim())
    if (!lifecycle) flag('lifecycle')
    const calculated =
      minutes && clock && lifecycle && state
        ? minutes(opened, until, clock, state === 'On hold')
        : undefined
    if (calculated === undefined || !clock) flag('clock')
    else {
      if (id) clocks.push({ id, source: clock.remainingMinutes, calculated })
      if (Math.abs(clock.remainingMinutes - calculated) > 1e-8)
        flag(
          'drift',
          undefined,
          'Source ' +
            clock.remainingMinutes +
            ' min, calculated ' +
            Number(calculated.toFixed(4)) +
            ' min.',
        )
    }
    if (findings.length !== start) blockedRows++
  }
  const actions = (Object.keys(reasons) as Reason[])
    .map((code) => ({
      code,
      count: findings.filter((issue) => issue.code === code).length,
      title: reasons[code][0],
      fix: reasons[code][1],
    }))
    .filter((a) => a.count)
  return {
    format: 'galactique-incident-report-1',
    source: m.source,
    asOf: m.asOf,
    calendar: m.calendar,
    status: findings.length ? 'Blocked' : 'Checks passed',
    cutoverApproved: false,
    summary: {
      rows: rows.length,
      pages: pageSet.size,
      expectedPages: m.expectedPages,
      unique: seen.size,
      expected: m.expectedRows,
      blockedRows,
      internalNotes,
      attachments,
    },
    actions,
    inventory,
    codes: [...codes.values()],
    clocks,
    findings,
  }
}
