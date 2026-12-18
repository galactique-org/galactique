import { z } from 'zod'
import { check } from './platform.ts'
import type { Platform } from './platform.ts'
import { reviewIncidents } from '../shared/incident-review.ts'
import { digest, fingerprint, headerSchema, pageSchema, sha } from '../shared/staging.ts'
import type { Header, HistoryPage, StageDetail, StageRow } from '../shared/staging.ts'

const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('begin'), header: headerSchema }),
  z.strictObject({ action: z.literal('page'), id: sha, page: pageSchema }),
  z.strictObject({ action: z.literal('verify'), id: sha }),
  z.strictObject({ action: z.enum(['select', 'restore']), id: sha, version: z.int().nonnegative() }),
])
type Run = { id: string; source: string; header: Header; status: StageRow['status'] }
export async function staging(app: Platform, write: boolean, raw: unknown, id?: string) {
  app.admin()
  const { q, user } = app
  async function run(key: string, lock = false) {
    const [r] = await q<Run>(
      'SELECT id,source,header,status FROM galactique_stage WHERE id=$1' + (lock ? ' FOR UPDATE' : ''),
      [key],
    )
    check(r, 'Rehearsal unavailable', 404)
    return r
  }
  async function pages(key: string) {
    return (
      await q<{ doc: HistoryPage }>(
        'SELECT doc FROM galactique_stage_pages WHERE run=$1 ORDER BY part',
        [key],
      )
    ).map((p) => p.doc)
  }
  async function list(key = '') {
    return q<StageRow>(
      "SELECT t.id,t.actor,t.created::float8 AS created,t.status,t.issues,t.source,t.header->'manifest'->>'asOf' AS \"asOf\",(t.header->'manifest'->>'expectedRows')::int AS rows,jsonb_array_length(t.header->'hashes') AS expected,ARRAY(SELECT part FROM galactique_stage_pages WHERE run=t.id ORDER BY part) AS received,s.current_run AS current,s.version,w.prev AS previous FROM galactique_stage t JOIN galactique_shadows s USING(source) LEFT JOIN galactique_switches w ON w.source=t.source AND w.version=s.version WHERE ($1='' OR t.id=$1) ORDER BY t.created DESC LIMIT 100",
      [key],
    )
  }
  if (!write) {
    if (!id) return list()
    const { source, header, status } = await run(sha.parse(id))
    check(status === 'Verified', 'Verify the snapshot before inspecting history', 409)
    const keys = await q<{ external: string; local_id: string }>(
      'SELECT external,local_id FROM galactique_source_keys WHERE source=$1',
      [source],
    )
    const switches = await q<StageDetail['switches'][number]>(
      'SELECT version,target,actor,at_ms::float8 AS at FROM galactique_switches WHERE source=$1 ORDER BY version DESC LIMIT 50',
      [source],
    )
    return {
      bundle: { format: header.format, manifest: header.manifest, pages: await pages(id) },
      keys: Object.fromEntries(keys.map((k) => [k.external, k.local_id])),
      switches,
    } satisfies StageDetail
  }
  const parsed = command.safeParse(raw)
  check(parsed.success, 'Check the rehearsal package format')
  const c = parsed.data
  if (c.action === 'begin') {
    const { manifest: m, hashes } = c.header
    check(hashes.length === m.expectedPages, 'Page count differs')
    const key = await fingerprint(c.header)
    await q('INSERT INTO galactique_shadows VALUES($1,NULL,-1,0) ON CONFLICT DO NOTHING', [m.source])
    await q(
      "INSERT INTO galactique_stage VALUES($1,$2,$3,$4,$5,'Collecting',NULL) ON CONFLICT DO NOTHING",
      [key, m.source, JSON.stringify(c.header), user.name, Date.now()],
    )
    return (await list(key))[0]
  }
  const r = await run(c.id, true)
  if (c.action === 'page') {
    const { page } = c
    check(
      new TextEncoder().encode(JSON.stringify(page)).length <= 1000000,
      'Limit each history page to 1 MB',
    )
    check(
      r.header.hashes[page.page - 1] === (await fingerprint(page)),
      'Page changed. Begin a new rehearsal.',
      409,
    )
    // Exact page retries are safe, even after verification.
    await q('INSERT INTO galactique_stage_pages VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [
      r.id,
      page.page,
      JSON.stringify(page),
    ])
  } else {
    const [shadow] = await q<{ current_run: string | null; version: number; highwater: string }>(
      'SELECT * FROM galactique_shadows WHERE source=$1 FOR UPDATE',
      [r.source],
    )
    if (c.action === 'verify') {
      if (r.status === 'Collecting') {
        const data = await pages(r.id)
        check(data.length === r.header.hashes.length, 'Resume the upload to supply missing pages', 409)
        const issues = await verify(app, r, data)
        await q('UPDATE galactique_stage SET status=$2,issues=$3 WHERE id=$1', [
          r.id,
          issues.length ? 'Blocked' : 'Verified',
          JSON.stringify(issues.slice(0, 100)),
        ])
      }
    } else {
      check(r.status === 'Verified', 'Only verified history can be selected', 409)
      check(c.version === shadow.version, 'Comparison changed. Refresh before switching.', 409)
      let target: string | null = r.id
      let time = Date.parse(r.header.manifest.asOf)
      if (c.action === 'restore') {
        check(shadow.current_run === r.id, 'Choose the current comparison', 409)
        const [last] = await q<{ prev: string | null }>(
          'SELECT prev FROM galactique_switches WHERE source=$1 AND version=$2',
          [r.source, c.version],
        )
        target = last.prev
        time = Number(shadow.highwater)
      } else {
        check(
          shadow.current_run !== r.id && time >= Number(shadow.highwater),
          'Snapshot is current or predates the latest comparison',
          409,
        )
        const data = await pages(r.id)
        const issues = await revisions(app, r, data, false)
        check(!issues.length, 'Newer source revisions exist. Verify a fresh snapshot.', 409)
      }
      await q('INSERT INTO galactique_switches VALUES($1,$2,$3,$4,$5,$6)', [
        r.source,
        c.version + 1,
        shadow.current_run,
        target,
        user.name,
        Date.now(),
      ])
      await q(
        'UPDATE galactique_shadows SET version=version+1,current_run=$2,highwater=$3 WHERE source=$1',
        [r.source, target, time],
      )
    }
  }
  return (await list(r.id))[0]
}
async function verify(app: Platform, r: Run, data: HistoryPage[]) {
  const { manifest } = r.header
  const report = reviewIncidents({ format: 'galactique-incident-review-1', manifest, pages: data })
  const issues = report.findings.map(
    (f) => (f.id || 'Snapshot') + ' · ' + f.code + (f.field ? ' · ' + f.field : ''),
  )
  if (issues.length) return issues
  const authors = new Set(manifest.people.map((p) => p.source))
  const ids = new Set<string>()
  for (const page of data) {
    const history = new Map(page.history.map((h) => [h.incident, h]))
    if (history.size !== page.result.length || history.size !== page.history.length)
      issues.push('History count differs on page ' + page.page)
    for (const { record: row, journal, attachments } of page.result) {
      const id = row.sys_id
      const h = history.get(id)
      if (
        !h ||
        h.files.length !== attachments!.total ||
        h.notes.length !== journal!.total ||
        h.notes.filter((n) => n.audience === 'internal').length !== journal!.internal
      ) {
        issues.push(id + ' · Missing history or incorrect audience counts')
        continue
      }
      for (const entry of [...h.notes, ...h.files]) {
        const at = Date.parse(entry.at)
        if (
          ids.has(entry.id) ||
          !authors.has(entry.author) ||
          at < Date.parse(row.opened_at) ||
          at > Date.parse(manifest.asOf)
        )
          issues.push(id + ' · Check history identity, author and time')
        ids.add(entry.id)
      }
      for (const file of h.files) {
        const bytes = Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0))
        if ((await digest(bytes)) !== file.sha256) issues.push(id + ' · Attachment digest differs')
      }
    }
  }
  return issues.length ? issues : revisions(app, r, data, true)
}
async function revisions(app: Platform, r: Run, data: HistoryPage[], record: boolean) {
  const { q } = app
  const latest = await q<{ external: string; revision: string; signature: string }>(
    'SELECT DISTINCT ON (external) external,revision,signature FROM galactique_source_versions WHERE source=$1 ORDER BY external,revision DESC',
    [r.source],
  )
  const prior = new Map(latest.map((row) => [row.external, row]))
  const issues: string[] = [],
    pending: { external: string; revision: string; signature: string }[] = []
  for (const page of data) {
    const history = new Map(page.history.map((h) => [h.incident, h]))
    for (const row of page.result) {
      const { sys_id: external, sys_mod_count: revision } = row.record
      const old = prior.get(external)
      prior.delete(external)
      // Remaining minutes change with the snapshot time even for an unchanged record.
      const signature = await fingerprint({
        ...row,
        clock: { budget: row.clock!.budgetMinutes, holds: row.clock!.holds },
        history: history.get(external),
      })
      if (
        old &&
        (BigInt(old.revision) > BigInt(revision) ||
          (BigInt(old.revision) === BigInt(revision) && old.signature !== signature))
      )
        issues.push(external + ' · Source revision regressed or changed without a new version')
      if (!old || BigInt(old.revision) < BigInt(revision))
        pending.push({ external, revision, signature })
    }
  }
  if (prior.size)
    issues.push(
      'Snapshot omits ' + prior.size + ' previously verified incidents. Reconcile deletions first.',
    )
  const identities = await q<{ external: string; account: string }>(
    'SELECT external,account FROM galactique_source_people WHERE source=$1',
    [r.source],
  )
  const byId = new Map(identities.map((p) => [p.external, p.account]))
  const byAccount = new Map(identities.map((p) => [p.account, p.external]))
  for (const p of r.header.manifest.people) {
    if (
      (byId.has(p.source) && byId.get(p.source) !== p.account) ||
      (byAccount.has(p.account) && byAccount.get(p.account) !== p.source)
    )
      issues.push(p.source + ' · Previously verified author mapping changed')
  }
  if (!issues.length && record) {
    await q(
      'INSERT INTO galactique_source_people SELECT $1,source,account FROM jsonb_to_recordset($2::jsonb) AS p(source text,account text) ON CONFLICT(source,external) DO NOTHING',
      [r.source, JSON.stringify(r.header.manifest.people)],
    )
  }
  if (!issues.length && record && pending.length) {
    const batch = JSON.stringify(pending.map((p) => ({ ...p, local_id: crypto.randomUUID() })))
    await q(
      'INSERT INTO galactique_source_keys SELECT $1,external,local_id FROM jsonb_to_recordset($2::jsonb) AS rows(external text,local_id text) ON CONFLICT DO NOTHING',
      [r.source, batch],
    )
    await q(
      'INSERT INTO galactique_source_versions SELECT $1,external,revision,signature,$3 FROM jsonb_to_recordset($2::jsonb) AS rows(external text,revision bigint,signature text)',
      [r.source, batch, r.id],
    )
  }
  return issues
}
