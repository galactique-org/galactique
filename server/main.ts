import { productName } from '../shared/brand.ts'
import { execFile } from 'node:child_process'
import { loadAI } from './openai.ts'
import { boot } from './http.ts'
import { resolve } from 'node:path'
import { mkdir, open, unlink, readFile } from 'node:fs/promises'
if (process.env.NODE_ENV === 'production' || process.env.GALACTIQUE_TENANT)
  throw Error('Use npm run serve for customer deployments')
const brain = await loadAI()
console.log(brain ? 'Agent configured • ' + brain.model : 'Local command mode')
const data = process.env.GALACTIQUE_DATABASE || resolve('.data/postgres')
const port = Number(process.env.PORT || 4310)
const file = resolve(data + '.lock')
const disk = !data.includes('://')
async function lock() {
  if (!disk) return
  await mkdir(data, { recursive: true })
  const pid = Number(await readFile(file, 'utf8').catch(() => ''))
  if (pid) {
    try {
      process.kill(pid, 0)
      throw new Error('Workspace is running in another process')
    } catch (e: any) {
      if (e.code !== 'ESRCH') throw e
    }
    await unlink(file)
  }
  const handle = await open(file, 'wx')
  await handle.writeFile(String(process.pid))
  await handle.close()
}
const access = process.env.GALACTIQUE_ACCESS_FILE
const grants = access === undefined ? undefined : JSON.parse(await readFile(access, 'utf8'))
await lock()
const app = await boot(
  data,
  access === undefined
    ? process.env.GALACTIQUE_SEED !== 'empty'
    : process.env.GALACTIQUE_SEED === 'demo',
  process.argv.includes('--dev'),
  grants,
  brain,
).catch(async (e) => {
  if (disk) await unlink(file)
  throw e
})
let closing = false
async function shutdown() {
  if (closing) return
  closing = true
  await app.close()
  if (disk) await unlink(file)
}
app.server.once('error', async (err) => {
  console.error(err)
  await shutdown()
  process.exitCode = 1
})
app.server.listen(port, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + port
  console.log(productName + ' • ' + url)
  if (process.env.GALACTIQUE_OPEN_BROWSER === '1' && process.platform === 'darwin')
    execFile('/usr/bin/open', [url])
})
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
