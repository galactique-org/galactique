import { inventory as capabilityInventory } from '../shared/capabilities.ts'
import { automations } from './automations.ts'
import { revenue } from './revenue.ts'
import { staffing } from './staffing.ts'
import { ledger } from './ledger.ts'
import { hiring } from './hiring.ts'
import { timekeeping } from './timekeeping.ts'
import { handoff } from './handoff.ts'
import { expenses } from './expenses.ts'
import { company, inbox } from './company.ts'
import { companyImport } from './company-import.ts'
import { shape } from './sample.ts'
import { staging } from './staging.ts'
import { calendar } from './calendars.ts'
import { procedures, suggestTransfer } from './procedures.ts'
import { protectedNote } from './sealed.ts'
import { publications } from './publications.ts'
import { inventory } from './inventory.ts'
import { answers, acknowledge, tune } from './answers.ts'
import { projections } from './projections.ts'
import { analyse, recordAnalysis } from './work-analysis.ts'
import type { AnalysisKey } from '../shared/work-analysis.ts'
import { workTools } from './work-tools.ts'
import { prioritiesFor } from './priorities.ts'
import { review, rationalize } from './reviews.ts'
import { hardware, confirmHardware, feedback, rate } from './service.ts'
import { approvalBrief } from './approval.ts'
import { publish, statistics } from './specialists.ts'
import { Planning } from './planning.ts'
import { inspectAccess } from './access-review.ts'
import { ResponseDesk } from './response.ts'
import { Support } from './support.ts'
import { isExternal } from '../shared/participation.ts'
import { participate } from './participate.ts'
import { resolveIdentity } from './directory.ts'
import type { Identity } from './directory.ts'
import { Attention } from './attention.ts'
import { Signals } from './signals.ts'
import { Connect } from './connect.ts'
import { Apps } from './apps.ts'
import { ReadModel } from './read.ts'
import { z } from 'zod'
import { mayWork } from '../shared/model.ts'
import type { Person, Item } from '../shared/model.ts'
import { Platform, check, Fault } from './platform.ts'
import type { Store } from './storage.ts'
export async function dispatch(
  db: Store,
  actor: Person | Identity,
  url: URL,
  method: string,
  body: unknown,
  model?: string,
): Promise<any> {
  const write = method === 'POST' || method === 'PATCH'
  const [route, id, part] = url.pathname.slice(5).split('/')
  return db.transaction(async (q) => {
    const identity = 'subject' in actor ? actor : undefined
    const user = 'subject' in actor ? await resolveIdentity(q, actor) : actor
    const app = await new Platform(q, user).load()
    const read = new ReadModel(app)
    const apps = new Apps(app)
    const connect = new Connect(app)
    async function execute() {
      if (route === 'reviews' && method === 'GET') return review(app, id, url.searchParams)
      if (route === 'reviews' && id === 'application' && method === 'POST') return rationalize(app, body)
      if (route === 'specialists' && method === 'GET') return statistics(app)
      if (route === 'specialists' && method === 'POST') return publish(app, body)
      if (route === 'access-review' && method === 'POST') return inspectAccess(app, body)
      if (route === 'planning' && method === 'GET') return new Planning(app).list()
      if (route === 'planning' && method === 'POST') return new Planning(app).act(body)
      if (route === 'response') {
        const desk = new ResponseDesk(app)
        if (method === 'GET') return desk.get(id, url.searchParams)
        if (method === 'POST') return desk.act(body)
        throw new Fault('Unsupported response action', 405)
      }
      if (route === 'support') {
        check(user.external?.kind !== 'supplier', 'Chat unavailable', 403)
        const support = new Support(app)
        if (id === 'capacity' && method === 'GET') return support.availability()
        if (id === 'capacity' && method === 'POST') return support.capacity(body)
        if (id === 'route' && method === 'POST') return support.route(body)
        if (method === 'GET')
          return id === 'workload'
            ? support.workload()
            : id
              ? support.transcript(id)
              : support.list(url.searchParams)
        if (method === 'POST') return id ? support.act(id, body) : support.open(body)
        throw new Fault('Unsupported chat action', 405)
      }
      if (isExternal(user)) {
        if (!write && route === 'apps' && !id) return []
        check(
          (!write && ['workspace', 'tables', 'query', 'records'].includes(route)) ||
            (!write && route === 'files' && user.external?.kind !== 'supplier') ||
            (write && ['preferences', 'records'].includes(route)),
          'Unavailable in this portal',
          403,
        )
      }
      if (route === 'capabilities' && method === 'GET' && !id) {
        const { q: term } = z
          .strictObject({ q: z.string().max(100).default('') })
          .parse(Object.fromEntries(url.searchParams))
        const models = read.schemas().filter((s) => mayWork(s, user))
        check(models.length, 'Staff access required', 403)
        return capabilityInventory(models, term)
      }
      if (route === 'automations') return automations(app, method, url.pathname, body)
      if (route === 'staging' && !part && (method === 'GET' || (!id && method === 'POST')))
        return staging(app, write, body, id)
      if (route === 'service-calendar' && !id && ['GET', 'POST'].includes(method))
        return calendar(app, write, body)
      if (route === 'revenue' && !id && ['GET', 'POST'].includes(method))
        return revenue(app, write, body, url.searchParams)
      if (route === 'staffing' && !id && ['GET', 'POST'].includes(method))
        return staffing(app, write, body, url.searchParams)
      if (route === 'ledger' && !id && ['GET', 'POST'].includes(method))
        return ledger(app, write, body, url.searchParams)
      if (route === 'hiring' && !id && ['GET', 'POST'].includes(method))
        return hiring(app, write, body, url.searchParams)
      if (route === 'timekeeping' && !id && ['GET', 'POST'].includes(method))
        return timekeeping(app, write, body, url.searchParams)
      if (route === 'handoff' && !id && ['GET', 'POST'].includes(method))
        return handoff(app, write, body, url.searchParams)
      if (route === 'expenses' && !id && ['GET', 'POST'].includes(method))
        return expenses(app, write, body, url.searchParams)
      if (route === 'company' && id === 'inbox' && !part && method === 'GET')
        return inbox(app, url.searchParams)
      if (route === 'company' && id === 'import' && !part && method === 'POST')
        return companyImport(app, body)
      if (route === 'company' && !id && ['GET', 'POST'].includes(method))
        return company(app, write, body, url.searchParams)
      if (route === 'sample-template' && !id && method === 'GET') return shape(app)
      if (route === 'procedures' && id && !part && method === 'GET') return suggestTransfer(app, id)
      if (route === 'procedures' && !id && ['GET', 'POST'].includes(method))
        return procedures(app, write, body)
      if (route === 'protected' && id && !part && ['GET', 'POST'].includes(method))
        return protectedNote(app, id, write, body)
      if (route === 'library' && !id && ['GET', 'POST'].includes(method))
        return publications(app, write, body, url.searchParams.get('q') || '')
      if (route === 'search-settings' && !id && ['GET', 'POST'].includes(method))
        return tune(read, method === 'POST' ? body : undefined)
      if (route === 'launch-policy' && id && !part) {
        if (method === 'GET') return apps.policy(id)
        if (method === 'POST') return apps.setPolicy(id, body)
        throw new Fault('Unsupported action', 405)
      }
      if (route === 'answers' && !id) {
        if (method === 'GET') return answers(read, url.searchParams)
        if (method === 'POST') return acknowledge(read, body)
        throw new Fault('Unsupported action', 405)
      }
      if (route === 'equipment' || route === 'service-feedback') {
        check(!id && ['GET', 'POST'].includes(method), 'Invalid operation', 405)
        if (route === 'equipment')
          return write ? confirmHardware(app, body) : hardware(app, url.searchParams)
        return write ? rate(app, body) : feedback(app, url.searchParams)
      }
      if (
        method === 'PATCH' &&
        route === 'records' &&
        id &&
        body &&
        typeof body === 'object' &&
        'participate' in body
      )
        return participate(app, id, body)
      if (route === 'feedback' && method !== 'PATCH') {
        const article = await app.require(id)
        check(
          article.table === 'knowledge' && article.state === 'Published',
          'Published article required',
          404,
        )
        if (write) {
          const { helpful } = z.object({ helpful: z.boolean() }).parse(body)
          await q(
            'INSERT INTO galactique_feedback VALUES ($1,$2,$3) ON CONFLICT (record,actor) DO UPDATE SET helpful=excluded.helpful',
            [id, user.name, helpful],
          )
        }
        return (
          await q(
            'SELECT count(*)::int total,count(*) FILTER (WHERE helpful)::int yes, bool_or(helpful) FILTER (WHERE actor=$2) AS mine FROM galactique_feedback WHERE record=$1',
            [id, user.name],
          )
        )[0]
      }
      if (!write) {
        if (route === 'analytics' && !part && method === 'GET')
          return projections(read, id, url.searchParams)
        if (route === 'analysis' && id && method === 'GET') return analyse(read, id as AnalysisKey)
        if (route === 'connections' && id && method === 'GET') return recordAnalysis(read, id)
        if (route === 'work-tools' && method === 'GET' && !part)
          return workTools(read, id, url.searchParams)
        if (route === 'priorities') return prioritiesFor(read, url.searchParams)
        if (route === 'approval' && id) return approvalBrief(app, id)
        if (route === 'movements') return app.movements(id)
        if (route === 'attention') return new Attention(app).list(url.searchParams)
        if (route === 'signals') return new Signals(app).readings(id)
        if (route === 'feeds') return id ? connect.failures(id) : connect.status()
        if (route === 'apps')
          return id ? (part === 'revisions' ? apps.revisions(id) : apps.version(id)) : apps.directory()
        if (route === 'runs') return id ? apps.run(id) : apps.list(url.searchParams.get('app') || '')
        if (route === 'workspace') return read.workspace()
        if (route === 'tables') return read.schemas()
        if (route === 'transitions')
          return read.transitions(
            url.searchParams.get('table'),
            Number(url.searchParams.get('days') || 30),
          )
        if (route === 'graph') return read.graph(id)
        if (route === 'metrics') return read.metrics(url.searchParams)
        if (route === 'stream') return read.events(Number(url.searchParams.get('after') || 0))
        if (route === 'query') return read.page(url.searchParams)
        if (route === 'records') {
          if (id && part === 'detail') return read.detail(id)
          if (id && part === 'history') return read.history(id)
          if (id) return (await read.sanitize([await app.require(id)]))[0]
          return (await read.page(url.searchParams, false)).rows
        }
        if (route === 'files') {
          const [f] = await q<{ record: string; body: Uint8Array; name: string; internal: boolean }>(
            'SELECT * FROM galactique_files WHERE id=$1',
            [id],
          )
          check(f, 'File unavailable', 404)
          const record = await app.require(f.record)
          check(!isExternal(user) || record.table === 'case', 'File unavailable', 404)
          check(!f.internal || mayWork(app.schema(record.table), user), 'File unavailable', 404)
          return { file: f.body, name: f.name }
        }
        if (route === 'logs') {
          app.admin()
          return (
            await q<{ id: number; doc: object }>(
              'SELECT * FROM galactique_events ORDER BY id DESC LIMIT 2000',
            )
          ).map((e) => ({ ...e.doc, id: e.id }))
        }
      } else if (method === 'PATCH' && route === 'records' && id) return app.mutate(id, body)
      else if (method === 'POST') {
        switch (route) {
          case 'movements':
            return app.moveStock(id, body)
          case 'attention':
            return new Attention(app).act(body)
          case 'signals':
            return new Signals(app).record(id, body)
          case 'intake':
            return connect.receive(body)
          case 'feeds':
            return id ? connect.operate(id, part, body) : connect.create(body)
          case 'test-app': {
            // Use an independent identity map so that a rolled-back launch
            // cannot appear in the outer router's end-of-request sync.
            await q('SAVEPOINT test_app')
            const trial = new Apps(await new Platform(q, user).load())
            const spec = await trial.publish(body)
            const run = await trial.start(spec.slug, {
              revision: spec.revision,
              name: 'Draft test',
              token: crypto.randomUUID(),
            })
            const outcomes = run.steps.map((s) => ({ title: s.title, state: s.state, model: s.model }))
            await q('ROLLBACK TO SAVEPOINT test_app')
            await q('RELEASE SAVEPOINT test_app')
            return outcomes
          }
          case 'apps':
            return id && part === 'start' ? apps.start(id, body) : apps.publish(body)
          case 'runs':
            return apps.command(id, body)
          case 'records':
            if (id && part === 'files') return app.attach(id, body)
            return app.create(id, body)
          case 'orders':
            return app.order(body)
          case 'flows':
            return app.flow(body)
          case 'preferences':
            return app.preferences(body)
          case 'tables':
            return app.configure(body)
          case 'package':
            return app.install(body)
          case 'inventory':
            return inventory(app, body)
          case 'reconcile':
            return app.reconcile(body)
          case 'import': {
            app.admin()
            const rows = z
              .array(z.object({ table: z.string(), data: z.unknown() }))
              .min(1)
              .max(250)
              .parse(body)
            const ids = []
            for (const row of rows) ids.push((await app.create(row.table, row.data)).id)
            return { ids }
          }
          case 'batch': {
            const rows = z
              .array(z.object({ id: z.string(), version: z.number(), patch: z.unknown() }))
              .min(1)
              .max(250)
              .parse(body)
            for (const row of rows) await app.mutate(row.id, { version: row.version, patch: row.patch })
            return { count: rows.length }
          }
          case 'assist': {
            const [r] = await read.sanitize([await app.require(id)])
            check(mayWork(app.schema(r.table), app.user), 'Staff access required', 403)
            check(model, 'Local model is not configured', 503)
            const target = new URL(model)
            check(
              ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname),
              'Only local models are supported',
            )
            return {
              prompt: JSON.stringify({
                id: r.id,
                title: r.title,
                state: r.state,
                description: r.description,
                fields: r.fields,
              }),
              target,
            }
          }
        }
      }
      throw new Fault('Route not found', 404)
    }
    const result = await execute()
    if (write && route !== 'staging' && route !== 'handoff' && !(route === 'company' && id === 'import'))
      await apps.sync()
    if (identity)
      await q(
        'INSERT INTO galactique_audit(at_ms,request,actor,verb,route,administrator) VALUES ($1,$2,$3,$4,$5,$6)',
        [
          Date.now(),
          identity.request,
          user.name,
          method,
          route,
          identity.impersonation?.administrator ?? null,
        ],
      )
    if (write && (route === 'orders' || (route === 'records' && part !== 'files')))
      return (await read.sanitize([result as Item]))[0]
    return result
  })
}
