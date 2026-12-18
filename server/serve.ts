import { mailConfig, mailService } from './mail.ts'
import { hostedOwnerSite, ownerConfig } from './owner.ts'
import { readFile } from 'node:fs/promises'
import { connection } from './storage.ts'
import { customer } from './customer.ts'
import { deployment, introspector } from './customer-auth.ts'
import { migrateManaged, provision } from './directory.ts'
import { grants, assertRuntime } from './postgres.ts'
import { loadAI } from './openai.ts'
import { check, Fault } from './platform.ts'

const env = process.env
async function file(name: string) {
  const raw = (await readFile('/run/secrets/' + name, 'utf8')).trim()
  check(raw.length > 0, 'Missing ' + name)
  return raw
}
async function run() {
  const config = deployment.parse(JSON.parse(await file('config')))
  const migrate = process.argv[2] === '--migrate'
  const password = await file('runtime')
  const db = await connection({
    host: 'db',
    port: 5432,
    database: 'galactique',
    user: migrate ? 'postgres' : 'galactique_runtime',
    password: migrate ? await file('migrator') : password,
  })
  try {
    if (migrate) {
      const users = JSON.parse(await file('directory'))
      if (config.introspection)
        check(
          Array.isArray(users) && users.every((u) => !u.digest),
          'Remove local login keys before enabling introspection',
        )
      if (!config.introspection)
        check(
          Array.isArray(users) && users.some((u) => u.role === 'admin' && u.digest),
          'Administrator sign-in key required',
        )
      await migrateManaged(db, config)
      await provision(db, config, users)
      await grants(db, password)
      await db.close()
      console.log('Customer database prepared')
      return
    }
    await assertRuntime(db)
    const brain = await loadAI(true)
    check(
      brain || env.GALACTIQUE_LOCAL_ONLY === '1',
      'OpenAI key file required unless local commands are explicitly enabled',
    )
    const external = config.introspection ? introspector(config, await file('introspection')) : undefined
    const connectionFile = await readFile('/run/secrets/mail', 'utf8').catch(
      (e: NodeJS.ErrnoException) => {
        if (e.code !== 'ENOENT') throw e
      },
    )
    const mail =
      connectionFile === undefined
        ? undefined
        : mailService(config.origin, mailConfig.parse(JSON.parse(connectionFile)))
    const app = await customer({
      mail,
      db,
      config,
      brain,
      external,
      ownerAuth: hostedOwnerSite(config)
        ? ownerConfig.parse(JSON.parse(await file('owner')))
        : undefined,
      allowImpersonation: hostedOwnerSite(config),
    })
    app.server.on('error', () => {
      console.error('HTTP server failed')
      process.exit(1)
    })
    app.server.listen(4310, '0.0.0.0', () => {
      app.tick()
      console.log(JSON.stringify({ ready: true, provider: brain?.model || 'local' }))
    })
    let closed = false
    const stop = async () => {
      if (closed) return
      closed = true
      const deadline = setTimeout(() => process.exit(1), 105000)
      deadline.unref()
      await app.close()
      clearTimeout(deadline)
    }
    process.once('SIGTERM', stop)
    process.once('SIGINT', stop)
  } catch (e) {
    await db.close()
    throw e
  }
}
run().catch((e) => {
  console.error(
    e instanceof Fault
      ? e.message
      : 'Startup failed. Verify secret mounts, configuration, directory and database access.',
    /^([A-Z0-9_]{3,20})$/.test(e?.code) ? e.code : '',
  )
  process.exitCode = 1
})
