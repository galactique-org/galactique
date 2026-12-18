import { readFile, stat } from 'node:fs/promises'
import { historyExample } from '../shared/staging.ts'
import { rehearse } from './queue-rehearsal.ts'
const [path, ...extra] = process.argv.slice(2)
try {
  if (!path || extra.length) throw Error()
  if (path !== '--example' && (await stat(path)).size > 21000000) throw Error()
  const result = await rehearse(
    path === '--example' ? await historyExample() : JSON.parse(await readFile(path, 'utf8')),
  )
  console.log(JSON.stringify(result, null, 2))
  if (result.status === 'Blocked') process.exitCode = 1
} catch {
  console.error(
    'Rehearsal failed. Supply one galactique-history-1 synthetic package up to 21 MB or --example. Check the package and access rules.',
  )
  process.exitCode = 2
}
