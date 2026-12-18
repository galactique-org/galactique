import { amount } from '../shared/business.ts'
import { z } from 'zod'
import { builtins } from '../shared/apps.ts'
import type { Run, Application } from '../shared/apps.ts'
import { groups, mayWork, hour } from '../shared/model.ts'
import { Platform, check } from './platform.ts'
import type { Query } from './tables.ts'

import { manifest, label } from '../shared/manifest.ts'
const json = JSON.stringify
type Row<T> = { doc: T }
export class Apps {
  app: Platform
  q: Query
  constructor(app: Platform) {
    this.app = app
    this.q = app.q
  }
  async directory() {
    const versions = await this.q<Row<Application>>(
      'SELECT DISTINCT ON(slug) doc FROM galactique_packages ORDER BY slug,revision DESC',
    )
    const catalog = new Map(builtins.map((x) => [x.slug, x]))
    for (const { doc } of versions) catalog.set(doc.slug, doc)
    return [...catalog.values()]
  }
  async version(slug: string, revision?: number) {
    const [row] = await this.q<Row<Application>>(
      'SELECT doc FROM galactique_packages WHERE slug=$1 AND ($2::int IS NULL OR revision=$2) ORDER BY revision DESC LIMIT 1',
      [slug, revision ?? null],
    )
    const result =
      row?.doc || builtins.find((v) => v.slug === slug && (!revision || revision === v.revision))
    check(result, 'Application unavailable', 404)
    return result
  }
  async revisions(slug: string) {
    const saved = await this.q<Row<Application>>(
      'SELECT doc FROM galactique_packages WHERE slug=$1 ORDER BY revision DESC LIMIT 50',
      [slug],
    )
    return [...saved.map((s) => s.doc), ...builtins.filter((s) => s.slug === slug)]
  }
  async publish(body: unknown) {
    const developer = this.app.user.role === 'developer'
    if (!developer) this.app.admin()
    const spec = manifest.parse(body)
    if (developer) {
      check(
        spec.slug.startsWith('dev-') && !builtins.some((v) => v.slug === spec.slug),
        'Developer packages require a dev- ID',
        403,
      )
      check(
        [...spec.views.flatMap((v) => v.models), ...spec.steps.map((s) => s.model)].every((k) =>
          mayWork(this.app.schema(k), this.app.user),
        ),
        'Use models you can work on',
        403,
      )
    }
    const catalog = await this.directory()
    const old = catalog.find((v) => v.slug === spec.slug)
    if (old && developer)
      check(
        (
          await this.q('SELECT 1 FROM galactique_publishers WHERE slug=$1 AND account=$2', [
            spec.slug,
            this.app.user.name,
          ])
        ).length,
        'Only the application owner or an administrator may revise it',
        403,
      )
    check(
      spec.revision === (old?.revision || 0) + 1,
      'Application changed. Publish the next revision.',
      409,
    )
    check(
      !catalog.some((v) => v.slug !== spec.slug && v.name === spec.name),
      'Application name already used',
    )
    const known = new Map(catalog.map((s) => [s.slug, s]))
    known.set(spec.slug, spec)
    const walked = new Set<string>(),
      path = new Set<string>()
    function visit(slug: string) {
      const node = known.get(slug)
      check(node, 'Missing dependency • ' + slug)
      check(!path.has(slug), 'Circular application dependency')
      if (walked.has(slug)) return
      path.add(slug)
      for (const key of node.dependencies) visit(key)
      path.delete(slug)
      walked.add(slug)
    }
    visit(spec.slug)
    check(
      new Set(spec.views.map((v) => v.name)).size === spec.views.length,
      'Each view needs a unique name',
    )
    spec.views.forEach((v) => v.models.forEach((m) => this.app.schema(m)))
    spec.steps.forEach((step, i) => {
      const model = this.app.schema(step.model)
      check(
        model.kind !== 'data' &&
          !['catalog_task', 'request_item', 'request'].includes(step.model) &&
          !model.fields.some((f) => f.required),
        'Choose an action that supports automatic creation',
      )
      check(!step.group || groups.includes(step.group), 'Unknown team')
      check(
        step.link === undefined || step.after.includes(step.link),
        'The linked record must be a prerequisite',
      )
      check(
        !step.completeAt ||
          (model.states.slice(1).includes(step.completeAt) && step.completeAt !== model.gate),
        'Select a milestone after approval or submission',
      )
      check(
        step.after.every((j) => j < i),
        'A step can only depend on earlier steps',
      )
    })
    const result = await this.q(
      'INSERT INTO galactique_packages VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING slug',
      [spec.slug, spec.revision, json(spec), Date.now()],
    )
    check(result.length, 'Concurrent publication. Try again.', 409)
    if (!old)
      await this.q('INSERT INTO galactique_publishers VALUES($1,$2)', [spec.slug, this.app.user.name])
    await this.app.log('', 'Published', spec.name + ' v' + spec.revision, true)
    return spec
  }
  allowed(steps: Application['steps']) {
    return (
      this.app.user.role !== 'employee' &&
      steps.every((s) => mayWork(this.app.schema(s.model), this.app.user))
    )
  }
  async list(slug: string) {
    const spec = await this.version(slug)
    if (!this.allowed(spec.steps)) return []
    const rows = await this.q<Row<Run>>(
      'SELECT doc FROM galactique_runs WHERE slug=$1 ORDER BY updated DESC LIMIT 100',
      [slug],
    )
    return rows.map((r) => r.doc).filter((r) => this.allowed(r.steps))
  }
  async run(id: string, lock = false) {
    const [row] = await this.q<Row<Run>>(
      'SELECT doc FROM galactique_runs WHERE id=$1' + (lock ? ' FOR UPDATE' : ''),
      [id],
    )
    check(row && this.allowed(row.doc.steps), 'Playbook unavailable', 404)
    return row.doc
  }
  async policy(slug: string) {
    const spec = await this.version(slug)
    check(spec.steps.length && this.allowed(spec.steps), 'Playbook unavailable', 404)
    const [row] = await this.q<Row<{ version: number; paused: boolean; reason: string; actor: string }>>(
      'SELECT doc FROM galactique_config WHERE id=$1 FOR SHARE',
      ['launch-policy:' + slug],
    )
    const current = row?.doc || { version: 0, paused: false, reason: '', actor: '' }
    return this.app.user.role === 'admin' ? current : { paused: current.paused }
  }
  async setPolicy(slug: string, body: unknown) {
    this.app.admin()
    const spec = await this.version(slug)
    check(spec.steps.length, 'This application has no playbook')
    const { version, paused, reason } = z
      .object({
        version: z.number().int().min(0),
        paused: z.boolean(),
        reason: z.string().trim().min(3).max(240),
      })
      .strict()
      .parse(body)
    const next = { version: version + 1, paused, reason, actor: this.app.user.name }
    const key = 'launch-policy:' + slug
    const result =
      version === 0
        ? await this.q(
            'INSERT INTO galactique_config VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id',
            [key, json(next)],
          )
        : await this.q(
            "UPDATE galactique_config SET doc=$2 WHERE id=$1 AND (doc->>'version')::int=$3 RETURNING id",
            [key, json(next), version],
          )
    check(result.length, 'Launch policy changed. Refresh first.', 409)
    await this.app.log(
      '',
      'Launch policy',
      slug + ' · ' + (paused ? 'Paused' : 'Resumed') + ' new runs · ' + reason,
      true,
    )
    return next
  }
  async start(slug: string, body: unknown) {
    const { name, token, revision } = z
      .object({ name: label, token: z.string().min(8).max(128), revision: z.number().int() })
      .parse(body)
    const spec = await this.version(slug)
    check(spec.revision === revision, 'Application has changed. Reload before starting.', 409)
    check(spec.steps.length, 'This application has no playbook')
    check(this.allowed(spec.steps), 'You need access to each participating team', 403)
    const now = Date.now()
    const r: Run = {
      id: crypto.randomUUID(),
      slug,
      revision,
      name,
      actor: this.app.user.name,
      version: 0,
      created: now,
      updated: now,
      state: 'Running',
      steps: spec.steps.map((s) => ({ ...s, state: 'Waiting' })),
    }
    const [existing] = await this.q<{ run: string }>(
      'INSERT INTO galactique_runs_token VALUES ($1,$2,$3) ON CONFLICT(actor,token) DO UPDATE SET token=EXCLUDED.token RETURNING run',
      [r.actor, token, r.id],
    )
    if (existing.run !== r.id) {
      const prior = await this.run(existing.run)
      check(
        prior.slug === slug && prior.name === name && prior.revision === revision,
        'Start token already used',
        409,
      )
      return prior
    }
    check(
      !(await this.policy(slug)).paused,
      'New runs of this playbook are paused by an administrator.',
      409,
    )
    await this.q('INSERT INTO galactique_runs VALUES ($1,$2,$3,$4,$5,$6)', [
      r.id,
      slug,
      revision,
      r.state,
      now,
      json(r),
    ])
    await this.app.log('', 'Playbook', spec.name + ' started • ' + r.name, true)
    await this.advance(r)
    return r
  }
  async schedule(r: Run, i: number, kind: 'start' | 'remind', at: number) {
    const step = r.steps[i]
    const payload = { kind, run: r.id, index: i, attempt: step.attempt || 0 }
    await this.q(
      'INSERT INTO galactique_jobs(id,record,run_at,payload) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
      [r.id + '/' + i + '/' + kind + '/' + payload.attempt, step.record || '', at, json(payload)],
    )
  }
  async advance(r: Run, now = Date.now()) {
    if (r.state === 'Running') {
      for (const [i, step] of r.steps.entries()) {
        if (step.state === 'Waiting' && step.after.every((j) => r.steps[j].state === 'Completed')) {
          if (step.waitMinutes) {
            step.state = 'Scheduled'
            step.scheduled = now + step.waitMinutes * 60000
            await this.schedule(r, i, 'start', step.scheduled)
            continue
          }
        } else if (step.state !== 'Scheduled' || !step.scheduled || step.scheduled > now) continue
        const source =
          step.link === undefined ? null : await this.app.require(r.steps[step.link].record!)
        const fields: Record<string, string> = {}
        if (source) {
          const origin = this.app.schema(source.table)
          for (const f of this.app.schema(step.model).fields) {
            if (f.ref === source.table) fields[f.label] = source.id
            else if (
              f.ref &&
              origin.fields.some((old) => old.label === f.label && old.ref === f.ref) &&
              source.fields[f.label]
            )
              fields[f.label] = source.fields[f.label]
          }
          if (source.table === 'purchase' && step.model === 'invoice')
            fields.Amount = String(amount(source))
        }
        const item = await this.app.create(step.model, {
          related: source ? [source.id] : [],
          fields,
          title: step.title + ' · ' + r.name,
          description: 'Playbook • ' + r.name,
          group: step.group,
          requester: r.actor,
        })
        step.record = item.id
        step.started = now
        step.state = 'Active'
        await this.q('INSERT INTO galactique_assignments VALUES ($1,$2,$3)', [item.id, r.id, i])
        if (step.hours) await this.schedule(r, i, 'remind', now + hour * step.hours)
      }
      if (r.steps.every((s) => s.state === 'Completed')) r.state = 'Completed'
    }
    r.updated = now
    r.version++
    await this.q('UPDATE galactique_runs SET doc=$2,status=$3,updated=$4 WHERE id=$1', [
      r.id,
      json(r),
      r.state,
      now,
    ])
  }
  async sync() {
    // An explicit milestone or a terminal transition unlocks dependent work. The run
    // and all records share the same transaction, even on simultaneous completions.
    const changed = this.app.items.filter((r) => this.app.changed.has(r.id))
    if (!changed.length) return
    const assignments = await this.q<{ record: string; run: string; ordinal: number }>(
      'SELECT * FROM galactique_assignments WHERE record=ANY($1::text[]) ORDER BY run,ordinal',
      [changed.map((r) => r.id)],
    )
    for (const a of assignments) {
      const [row] = await this.q<Row<Run>>('SELECT doc FROM galactique_runs WHERE id=$1 FOR UPDATE', [
        a.run,
      ])
      const run = row.doc,
        step = run.steps[a.ordinal]
      if (step.record !== a.record || step.state !== 'Active' || run.state === 'Canceled') continue
      const work = changed.find((r) => r.id === a.record)!
      if (
        !work.ended &&
        (!step.completeAt || step.completeAt !== work.state || work.approval === 'Pending')
      )
        continue
      step.ended = work.ended || Date.now()
      if (['Canceled', 'Rejected', 'Lost'].includes(work.state)) {
        step.state = 'Blocked'
        run.state = 'Blocked'
      } else step.state = 'Completed'
      await this.q("UPDATE galactique_jobs SET status='done' WHERE record=$1 AND status='pending'", [
        work.id,
      ])
      // Execute published continuations with the original sponsor's permissions.
      const sponsor = await this.app.member(run.actor)
      const engine = sponsor ? new Apps(await new Platform(this.q, sponsor).load()) : null
      if (!engine?.allowed(run.steps)) {
        run.state = 'Blocked'
        step.notes = 'Sponsor access unavailable. Restore access before resuming.'
        await this.advance(run)
      } else await engine.advance(run)
    }
  }
  async command(id: string, body: unknown) {
    const { action, version } = z
      .object({ action: z.enum(['retry', 'stop']), version: z.number().int() })
      .parse(body)
    const r = await this.run(id, true)
    check(this.app.user.role === 'admin' || this.app.user.name === r.actor, 'Owner only', 403)
    check(r.version === version, 'Playbook changed. Reload before continuing.', 409)
    if (action === 'stop') {
      check(['Blocked', 'Running'].includes(r.state), 'Playbook already ended')
      r.state = 'Canceled'
      for (const s of r.steps) if (['Waiting', 'Scheduled'].includes(s.state)) s.state = 'Canceled'
      await this.q(
        "UPDATE galactique_jobs SET status='canceled' WHERE payload->>'run'=$1 AND status='pending'",
        [id],
      )
    } else {
      check(r.state === 'Blocked', 'Only blocked playbooks can retry')
      r.state = 'Running'
      for (const s of r.steps)
        if (s.state === 'Blocked') {
          s.state = 'Waiting'
          s.attempt = (s.attempt || 0) + 1
          delete s.record
          delete s.ended
          delete s.scheduled
          delete s.notes
        }
    }
    await this.app.log('', 'Playbook', action + ' • ' + r.name, true)
    if (action === 'retry') {
      const sponsor = await this.app.member(r.actor)
      check(sponsor, 'Sponsor unavailable', 403)
      const engine = new Apps(await new Platform(this.q, sponsor).load())
      check(engine.allowed(r.steps), 'Sponsor access required', 403)
      await engine.advance(r)
    } else await this.advance(r)
    return r
  }
  async timers(now = Date.now()) {
    this.app.admin()
    const jobs = await this.q<{
      id: string
      payload: { run: string; index: number; kind: string; attempt: number }
    }>(
      "SELECT id,payload FROM galactique_jobs WHERE status='pending' AND run_at<=$1 ORDER BY run_at,id LIMIT 40 FOR UPDATE SKIP LOCKED",
      [now],
    )
    for (const job of jobs) {
      await this.q('SAVEPOINT job')
      try {
        const r = await this.run(job.payload.run, true)
        const step = r.steps[job.payload.index]
        if ((step.attempt || 0) === job.payload.attempt && r.state !== 'Canceled') {
          if (job.payload.kind === 'remind' && step.record && step.state === 'Active')
            await this.app.log(
              step.record,
              'Notification',
              'Playbook step overdue • ' + step.title,
              true,
            )
          if (job.payload.kind === 'start' && step.state === 'Scheduled' && r.state === 'Running') {
            const sponsor = await this.app.member(r.actor)
            check(sponsor, 'Sponsor unavailable')
            const engine = new Apps(await new Platform(this.q, sponsor).load())
            check(engine.allowed(r.steps), 'Playbook permissions changed')
            await engine.advance(r, now)
          }
        }
        await this.q("UPDATE galactique_jobs SET status='done' WHERE id=$1", [job.id])
      } catch (e) {
        await this.q('ROLLBACK TO SAVEPOINT job')
        const [status] = await this.q<{ status: string }>(
          "UPDATE galactique_jobs SET attempts=attempts+1,status=CASE WHEN attempts>=4 THEN 'failed' ELSE 'pending' END,run_at=$2::bigint+60000*(1+attempts),message=$3 WHERE id=$1 RETURNING status",
          [job.id, now, String(e).slice(0, 240)],
        )
        if (status.status === 'failed') {
          await this.app.log('', 'Job failure', 'Five failed attempts for ' + job.id, true)
          if (job.payload.kind === 'start') {
            const failed = await this.run(job.payload.run, true)
            const step = failed.steps[job.payload.index]
            if (step.state === 'Scheduled' && failed.state === 'Running') {
              step.state = 'Blocked'
              step.notes =
                'Automatic start failed after five attempts. Review the configuration before retrying.'
              failed.state = 'Blocked'
              await this.advance(failed, now)
            }
          }
        }
      }
      await this.q('RELEASE SAVEPOINT job')
    }
  }
}
