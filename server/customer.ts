import { callback, type MailService } from './mail.ts'
import { betaDomain } from '../shared/brand.ts'
import type { OwnerConfig } from './owner.ts'
import { operatorDomain } from '../shared/hosting.ts'
import { requestInstance, hosting, expireRequests } from './hosting.ts'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { z } from 'zod'
import { payload, types } from './http.ts'
import type { Store, Query } from './tables.ts'
import { passkey } from './passkeys.ts'
import { Sessions } from './customer-auth.ts'
import { actingUser, impersonate } from './impersonation.ts'
import { recovery } from './recovery.ts'
import { accountActivity, users } from './users.ts'
import type { Deployment } from './customer-auth.ts'
import { bound, resolveIdentity, worker } from './directory.ts'
import type { Identity } from './directory.ts'
import { digest } from './access.ts'
import { dispatch } from './router.ts'
import { agent, agentEnabled } from './agent.ts'
import type { Brain } from './agent.ts'
import { scheduledReports } from './team-reports.ts'
import { Platform, check, Fault } from './platform.ts'
import { Apps } from './apps.ts'

const within = (q: Query): Store => ({ transaction: (fn) => fn(q), close: async () => {} })
async function command(
  db: Store,
  actor: Identity,
  url: URL,
  method: string,
  body: unknown,
  key?: string,
) {
  if (!key) return dispatch(db, actor, url, method, body)
  check(
    method === 'POST' &&
      /^\/api\/(orders|records\/[a-z][a-z0-9_]{1,39})$/.test(url.pathname) &&
      /^[A-Za-z0-9_-]{12,100}$/.test(key),
    'Idempotency keys require a record or catalog create',
  )
  const signature = digest(JSON.stringify([url.pathname, body]))
  return db.transaction(async (q) => {
    const user = await resolveIdentity(q, actor)
    const [lock] = await q<{ signature: string; result: { id: string } | null }>(
      `INSERT INTO galactique_requests(actor,token,signature,at_ms) VALUES ($1,$2,$3,$4)
 ON CONFLICT(actor,token) DO UPDATE SET token=EXCLUDED.token RETURNING signature,result`,
      [user.name, key, signature, Date.now()],
    )
    check(lock.signature === signature, 'Key used for another request', 409)
    if (lock.result)
      return dispatch(within(q), actor, new URL('/api/records/' + lock.result.id, url), 'GET', null)
    const saved = await dispatch(within(q), actor, url, method, body)
    await q('UPDATE galactique_requests SET result=$3 WHERE actor=$1 AND token=$2', [
      user.name,
      key,
      JSON.stringify({ id: saved.id }),
    ])
    return saved
  })
}
export async function work(db: Store, config: Deployment, now = Date.now()) {
  // Isolate periodic jobs so a broken escalation cannot starve playbooks.
  const errors: unknown[] = []
  for (const task of ['timers', 'breaches', 'cleanup', 'monthly reports']) {
    try {
      await db.transaction(async (q) => {
        await bound(q, config)
        const claim = await q(
          `INSERT INTO galactique_runstate VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET at_ms=EXCLUDED.at_ms
 WHERE galactique_runstate.at_ms <= $3 RETURNING name`,
          [task, now, now - (task === 'cleanup' || task === 'monthly reports' ? 3600000 : 30000)],
        )
        if (!claim.length) return
        if (task === 'monthly reports') return scheduledReports(q, now)
        if (task === 'cleanup') {
          await expireRequests(q, now)
          await q('DELETE FROM galactique_trial_requests WHERE created<$1', [now - 30 * 86400000])
          await q('DELETE FROM galactique_sessions WHERE expires<=$1', [now])
          await q('DELETE FROM galactique_agent_quota WHERE bucket::bigint<$1', [
            Math.floor(now / 3600000) - 48,
          ])
          await q('DELETE FROM galactique_requests WHERE at_ms<$1', [now - 7 * 86400000])
          await q('DELETE FROM galactique_threads WHERE updated<$1', [now - 30 * 86400000])
          return
        }
        const app = await new Platform(q, worker).load()
        if (task === 'timers') await new Apps(app).timers(now)
        else await app.tick()
      })
    } catch (error) {
      errors.push(error)
    }
  }
  if (errors.length) throw new AggregateError(errors, 'Worker tasks failed')
}
type Options = {
  db: Store
  config: Deployment
  mail?: MailService
  ownerAuth?: OwnerConfig
  allowImpersonation?: boolean
  brain?: Brain
  external?: (token: string) => Promise<string>
  log?: (info: object) => void
}
export async function customer({
  db,
  config,
  ownerAuth,
  mail,
  allowImpersonation = false,
  brain,
  external,
  log = (info) => console.log(JSON.stringify(info)),
}: Options) {
  check(!!external === !!config.introspection, 'Invalid authentication configuration')
  const beta = config.tenant === 'beta' && config.origin === 'https://' + betaDomain && !external
  check(
    !mail || (!external && !beta && config.origin !== 'https://' + betaDomain),
    'Mail requires a dedicated browser workspace',
  )
  const sessions = new Sessions(db, config, external, false, ownerAuth)
  const operatorSessions = new Sessions(db, config, undefined, true, ownerAuth)
  const checkDb = () =>
    db.transaction(async (q) => {
      await bound(q, config)
      const [ready] = await q(
        "SELECT 1 FROM galactique_principals WHERE active AND role='admin' LIMIT 1",
      )
      check(ready, 'No active administrator', 503)
    })
  await checkDb()
  let draining = false,
    active = 0,
    failures = 0,
    completed = 0,
    aiInFlight = 0
  const buckets = new Map<string, { n: number; until: number }>()
  function throttle(key: string, limit: number) {
    const t = Date.now()
    let bucket = buckets.get(key)
    if (!bucket || bucket.until < t) {
      bucket = { n: 0, until: t + 60000 }
      buckets.set(key, bucket)
    }
    check(++bucket.n <= limit, 'Request limit reached. Retry in a minute.', 429)
  }
  const server = createServer(
    { requestTimeout: 30000, headersTimeout: 12000, keepAliveTimeout: 5000 },
    async (req, res) => {
      const request = crypto.randomUUID(),
        started = Date.now()
      let area = 'static'
      active++
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('X-Request-ID', request)
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('X-Frame-Options', 'DENY')
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader('Strict-Transport-Security', 'max-age=31536000')
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'",
      )
      const send = (value: unknown) => res.end(JSON.stringify(value))
      try {
        const method = req.method || 'GET',
          operator = beta && req.headers.host === operatorDomain,
          origin = operator ? 'https://' + operatorDomain : config.origin,
          url = new URL(req.url || '/', origin)
        let path = url.pathname
        if (method === 'GET' && ['/health/live', '/health/ready'].includes(path)) {
          area = 'health'
          if (path.endsWith('ready')) {
            check(!draining, 'Draining', 503)
            try {
              await checkDb()
            } catch {
              throw new Fault('Database unavailable', 503)
            }
          }
          send({ ok: true })
          return
        }
        check(!draining && active <= 100, 'Server busy', 503)
        check(url.origin === origin && req.headers.host === url.host, 'Unexpected host', 403)
        check(!req.headers.origin || req.headers.origin === origin, 'Unexpected origin', 403)
        check(['GET', 'POST', 'PATCH'].includes(method), 'Unsupported method', 405)
        if (
          mail &&
          method === 'GET' &&
          ['/mail-return/google', '/mail-return/microsoft'].includes(path)
        ) {
          const nonce = crypto.randomUUID()
          res.setHeader(
            'Content-Security-Policy',
            "default-src 'none'; script-src 'nonce-" +
              nonce +
              "'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
          )
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(callback(nonce))
          return
        }
        if (!path.startsWith('/api/')) {
          check(method === 'GET', 'Unsupported method', 405)
          if (beta && !operator && ['/workspace', '/workspace/', '/index.html'].includes(path)) {
            // Discard old hash routes and enrollment fragments at the demo boundary.
            res.statusCode = 302
            res.setHeader('Location', '/#overview')
            res.end('')
            return
          }
          if (beta && (operator || path === '/internal'))
            res.setHeader('X-Robots-Tag', 'noindex, nofollow')
          const file =
            path === '/' || (beta && !operator && ['/internal', '/access', '/request'].includes(path))
              ? '/index.html'
              : path
          const type = types[extname(file)]
          check(/^\/(assets\/)?[\w.-]+$/.test(file) && type, 'Not found', 404)
          const bytes = await readFile('dist' + file).catch(() => {
            throw new Fault('Not found', 404)
          })
          res.setHeader('Content-Type', type)
          if (file.startsWith('/assets/'))
            res.setHeader('Cache-Control', 'public,max-age=31536000,immutable')
          res.end(bytes)
          return
        }
        area = 'api'
        const write = method !== 'GET'
        if (write && !req.headers.authorization)
          check(req.headers.origin === origin, 'Same-origin write required', 403)
        if (path.startsWith('/api/passkeys/')) {
          check(
            sessions.passkeys &&
              method === 'POST' &&
              !req.headers.authorization &&
              !req.headers['x-galactique-impersonation'] &&
              !req.headers['x-persona'],
            'Use passkey sign-in',
            403,
          )
          throttle(operator ? 'owner-passkey' : 'workspace-passkey', operator ? 30 : 120)
          send(
            await passkey(
              operator ? operatorSessions : sessions,
              req,
              res,
              origin,
              path.slice('/api/passkeys/'.length),
              await payload(req, 65536),
            ),
          )
          return
        }
        if (operator) {
          check(
            !req.headers['x-galactique-impersonation'] &&
              !req.headers['x-persona'] &&
              method !== 'PATCH',
            'Use the owner console',
            403,
          )
          const runner = path === '/api/jobs'
          if (runner)
            check(
              !!req.headers.authorization && !req.headers.cookie && !req.headers.origin,
              'Worker authentication required',
              403,
            )
          else check(!req.headers.authorization, 'Use operator sign-in', 403)
          if (path === '/api/session' || path === '/api/session/end') {
            check(write, 'POST required', 405)
            throttle('operator-login', 12)
            send(
              await operatorSessions.session(req, res, await payload(req, 1024), path.endsWith('/end')),
            )
            return
          }
          check(runner || path === '/api/hosting', 'Not found', 404)
          throttle('operator:' + (runner ? 'worker' : 'console'), 90)
          const owner = await operatorSessions.identify(req, request)
          const input = write ? await payload(req, 4096) : undefined
          send(await db.transaction((q) => hosting(q, owner, runner, input)))
          return
        }
        if (beta && path === '/api/instance-request') {
          check(
            method === 'POST' &&
              req.headers.origin === config.origin &&
              !req.headers.authorization &&
              !req.headers['x-galactique-impersonation'],
            'Use the instance request form',
            403,
          )
          throttle('instance', 12)
          throttle(
            'instance:' + digest(String(req.headers['x-real-ip'] || req.socket?.remoteAddress)),
            2,
          )
          const form = await payload(req, 4096)
          send(
            await db.transaction(async (q) => {
              await bound(q, config)
              return requestInstance(q, form)
            }),
          )
          return
        }
        if (path === '/api/trial-request' || path === '/api/trial-requests')
          throw new Fault('Use the instance request form', 410)
        const enabled = allowImpersonation && !external && !req.headers.authorization
        // Both the route prefix and the tab selector are mandatory. Losing
        // either in transit must never turn a user's action into an admin write.
        const acting = path.startsWith('/api/acting/')
        const selector = req.headers['x-galactique-impersonation']
        if (acting || selector !== undefined) {
          check(enabled && acting && selector, 'Invalid impersonation context', 403)
          path = url.pathname = '/api/' + path.slice('/api/acting/'.length)
          check(
            ![
              'session',
              'users',
              'operations',
              'recovery',
              'impersonation',
              'mail',
              'acting',
              'trial-requests',
              'instance-request',
              'hosting',
              'jobs',
            ].includes(path.split('/')[2]),
            'Return to admin before managing access',
            403,
          )
        }
        if (path === '/api/session' || path === '/api/session/end') {
          check(method === 'POST', 'POST required', 405)
          if (path === '/api/session') throttle('login', 60)
          send(await sessions.session(req, res, await payload(req), path.endsWith('/end')))
          mail?.disconnect(sessions.cookie(req))
          return
        }
        if (path === '/api/recovery/redeem' || path === '/api/recovery/enroll') {
          check(!sessions.passkeys, 'Ask an administrator for a new passkey invitation', 403)
          check(!external && !req.headers.authorization && method === 'POST', 'Use local sign-in', 403)
          const enroll = path.endsWith('/enroll')
          throttle(enroll ? 'enroll' : 'recover', enroll ? 20 : 12)
          if (enroll) await sessions.identify(req, request)
          const data = await payload(req)
          send(
            await db.transaction(async (q) => {
              await bound(q, config)
              return recovery(q, request, data, enroll ? sessions.cookie(req) : undefined)
            }),
          )
          return
        }
        let actor = await sessions.identify(req, request)
        throttle('user:' + digest(actor.subject), 180)
        const body = write ? await payload(req) : null
        const route = path.split('/')[2]
        check(!['hosting', 'jobs', 'instance-request'].includes(route), 'Not found', 404)
        if (route === 'impersonation') {
          check(enabled, 'Use a beta administrator session', 403)
          const end = path === '/api/impersonation/end'
          check(
            (path === '/api/impersonation' && method === 'GET') ||
              ((end || path === '/api/impersonation') && method === 'POST'),
            'Invalid operation',
            405,
          )
          if (write && !end) throttle('impersonation:' + digest(actor.subject), 30)
          send(
            await db.transaction((q) =>
              impersonate(q, actor, sessions.cookie(req), end ? 'end' : write ? 'start' : 'list', body),
            ),
          )
          return
        }
        if (acting) {
          const session = sessions.cookie(req)
          const id = z.uuid().parse(selector)
          const { subject, administrator } = await db.transaction((q) => actingUser(q, session, id))
          actor = { ...actor, subject, impersonation: { session, id, administrator } }
        }
        if (path === '/api/session/end-others') {
          check(method === 'POST' && !external && !req.headers.authorization, 'Use a local session', 403)
          send(
            await db.transaction(async (q) => {
              const me = await resolveIdentity(q, actor)
              const ended = await q(
                'DELETE FROM galactique_sessions WHERE subject=$1 AND digest<>$2 RETURNING 1',
                [actor.subject, sessions.cookie(req)],
              )
              await q(
                "INSERT INTO galactique_audit(at_ms,request,actor,verb,route) VALUES($1,$2,$3,'END_OTHERS','session')",
                [Date.now(), actor.request, me.name],
              )
              return { count: ended.length }
            }),
          )
          return
        }
        if (path === '/api/users/activity') {
          check(
            method === 'GET' && !external && !req.headers.authorization,
            'Use a local admin session',
            403,
          )
          send(await db.transaction((q) => accountActivity(q, actor, url.searchParams)))
          return
        }
        if (route === 'mail') {
          check(
            mail && path === '/api/mail' && method === 'POST' && !acting && !req.headers.authorization,
            'Personal mail unavailable',
            403,
          )
          area = 'mail'
          const key = sessions.cookie(req)
          const expires = await db.transaction(async (q) => {
            const person = await resolveIdentity(q, actor)
            check(person.role !== 'external', 'Internal account required', 403)
            const [session] = await q<{ expires: string }>(
              'SELECT expires FROM galactique_sessions WHERE digest=$1 AND subject=$2',
              [key, actor.subject],
            )
            check(session && Number(session.expires) > Date.now(), 'Sign in again', 401)
            return Number(session.expires)
          })
          if (['authorize', 'connect', 'finish'].includes(body?.action))
            throttle('mail-login:' + key, 10)
          if (body?.command?.action === 'send') throttle('mail-send:' + key, 15)
          send(await mail.handle(key, expires, body))
          return
        }
        if (route === 'users') {
          check(
            path === '/api/users' && (method === 'GET' || method === 'POST'),
            'Invalid operation',
            405,
          )
          check(!external && !req.headers.authorization, 'Use a local admin session', 403)
          if (write) throttle('directory:' + digest(actor.subject), 30)
          send(
            await db.transaction((q) =>
              users(
                q,
                actor,
                sessions.cookie(req),
                write ? body : undefined,
                sessions.passkeys ? origin : undefined,
              ),
            ),
          )
          return
        }
        if (route === 'operations') {
          const state = await db.transaction(async (q) => {
            const u = await resolveIdentity(q, actor)
            check(u.role === 'admin', 'Administrator required', 403)
            if (write) {
              check(method === 'POST' && path === '/api/operations/agent', 'Invalid operation', 405)
              const { enabled } = z.object({ enabled: z.boolean() }).strict().parse(body)
              await q(
                "INSERT INTO galactique_config(id,doc) VALUES('agent:enabled',$1) ON CONFLICT(id) DO UPDATE SET doc=excluded.doc",
                [JSON.stringify(enabled)],
              )
              await q(
                "INSERT INTO galactique_audit(at_ms,request,actor,verb,route) VALUES($1,$2,$3,$4,'agent')",
                [Date.now(), request, u.name, enabled ? 'resume' : 'pause'],
              )
              return { enabled }
            }
            const [jobs] = await q(
              "SELECT count(*) FILTER(WHERE status='failed')::int failed,count(*) FILTER(WHERE status='pending' AND run_at<$1)::int overdue FROM galactique_jobs",
              [Date.now() - 120000],
            )
            const [quota] = await q(
              "SELECT uses FROM galactique_agent_quota WHERE bucket=$1 AND account='*'",
              [String(Math.floor(Date.now() / 3600000))],
            )
            const actions = await q(
              "SELECT actor,verb,at_ms::float8 AS at FROM galactique_audit WHERE route='agent' ORDER BY id DESC LIMIT 25",
            )
            return {
              jobs,
              actions,
              agentEnabled: await agentEnabled(q),
              model: brain?.model,
              requests: quota?.uses || 0,
              workers: await q('SELECT name,at_ms::float8 AS at FROM galactique_runstate'),
              counts: { active, completed, failures, aiInFlight },
              agentConfigured: !!brain,
            }
          })
          send(state)
          return
        }
        if (route === 'agent') {
          area = 'agent'
          const useAI = write && brain && !body?.action && !body?.local
          if (useAI) {
            check(aiInFlight < 4, 'Agent busy', 429)
            aiInFlight++
          }
          try {
            send(await agent(db, actor, url, method, body, beta && acting ? undefined : brain, beta))
          } finally {
            if (useAI) aiInFlight--
          }
          return
        }
        const key = req.headers['idempotency-key']
        check(!Array.isArray(key), 'Invalid request key')
        const value = await command(db, actor, url, method, body, key)
        if (route === 'files' && value?.file) {
          res.setHeader('Content-Type', 'application/octet-stream')
          res.setHeader(
            'Content-Disposition',
            "attachment; filename*=UTF-8''" + encodeURIComponent(value.name),
          )
          res.end(value.file)
          return
        }
        send(
          route === 'workspace'
            ? {
                ...value,
                workspace: config.tenant,
                model: false,
                externalLogin: !!external,
                passkeys: sessions.passkeys,
                internalTesting: beta,
                mailEnabled:
                  !!mail && !acting && !req.headers.authorization && value.user.role !== 'external',
                canImpersonate: enabled && !acting && value.user.role === 'admin',
                impersonatedBy: actor.impersonation?.administrator,
                canRecover:
                  !sessions.passkeys &&
                  !acting &&
                  !external &&
                  !req.headers.authorization &&
                  (await db.transaction(
                    async (q) =>
                      (
                        await q(
                          "SELECT 1 FROM galactique_principals WHERE subject=$1 AND ui_managed AND active AND role NOT IN ('admin','external')",
                          [actor.subject],
                        )
                      ).length > 0,
                  )),
              }
            : value,
        )
      } catch (e) {
        const code = e instanceof Fault ? e.status : e instanceof z.ZodError ? 422 : 500
        if (code >= 500) failures++
        res.statusCode = code
        if (code === 429) res.setHeader('Retry-After', '60')
        if (code === 401)
          res.setHeader(
            'X-Galactique-Login',
            external ? 'gateway' : sessions.passkeys ? 'passkey' : 'managed',
          )
        send({
          error:
            e instanceof Fault
              ? e.message
              : e instanceof z.ZodError
                ? 'Check required fields and values'
                : 'Request failed',
          request,
        })
      } finally {
        active--
        completed++
        if (area !== 'health' || res.statusCode !== 200)
          log({ request, area, method: req.method, status: res.statusCode, ms: Date.now() - started })
      }
    },
  )
  let running: Promise<void> | undefined
  function tick() {
    mail?.expire()
    if (!draining && !running)
      running = work(db, config)
        .catch(() => {
          failures++
          log({ area: 'worker', status: 'error' })
        })
        .finally(() => {
          running = undefined
        })
    for (const [key, bucket] of buckets) if (bucket.until <= Date.now()) buckets.delete(key)
  }
  const timer = setInterval(tick, 30000)
  timer.unref()
  return {
    server,
    tick,
    async close() {
      draining = true
      clearInterval(timer)
      if (server.listening) await new Promise<void>((done) => server.close(() => done()))
      await running
      await db.close()
    },
  }
}
