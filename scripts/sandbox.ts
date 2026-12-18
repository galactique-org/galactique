import { readFile, access } from 'node:fs/promises'
import { boot } from '../server/http.ts'
import { secret, digest } from '../server/access.ts'
import { people } from '../shared/model.ts'
import { template } from '../server/sample.ts'
await access('dist/index.html')
if (process.argv.length > 3) throw Error('Provide only a sample template file')
const data = template.parse(
  process.argv[2]
    ? JSON.parse(await readFile(process.argv[2], 'utf8'))
    : { format: 'galactique-sample-1', tasks: [1, 2, 3, 2], incidents: [1, 2, 3, 2] },
)
const key = secret(),
  expires = Date.now() + 60 * 60000
const app = await boot(
  'memory://',
  false,
  false,
  [{ person: people[0].name, workspace: 'sandbox', digest: digest(key) }],
  undefined,
  { expires, data },
)
let closing = false
async function close() {
  if (closing) return
  closing = true
  clearTimeout(timer)
  app.server.closeAllConnections()
  await app.close()
}
const timer = setTimeout(close, expires - Date.now())
app.server.once('error', async (err) => {
  console.error(err.message)
  process.exitCode = 1
  await close()
})
process.once('SIGINT', close)
process.once('SIGTERM', close)
app.server.listen(0, '127.0.0.1', () => {
  const address = app.server.address()
  if (!address || typeof address === 'string') throw Error('Sandbox failed to start')
  console.log(
    'Isolated workspace · http://127.0.0.1:' +
      address.port +
      ' · expires ' +
      new Date(expires).toISOString(),
  )
  console.log('Temporary workspace key · ' + key)
  console.log('Verified synthetic records. Export reviewed application definitions before closing.')
})
