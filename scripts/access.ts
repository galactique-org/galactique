import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { accessList, digest, secret, workspaceName } from '../server/access.ts'
import { people } from '../shared/model.ts'

const [id, person] = process.argv.slice(2)
if (!workspaceName.safeParse(id).success || !people.some((p) => p.name === person)) {
  console.error(
    'Usage: npm run access -- workspace "Person Name"\n' +
      people.map((p) => p.name + ' (' + p.role + ')').join('\n'),
  )
  process.exit(1)
}
const file = resolve(process.env.GALACTIQUE_ACCESS_FILE || '.data/access.json')
await mkdir(dirname(file), { recursive: true })
const current = await readFile(file, 'utf8').catch((e) => {
  if (e.code === 'ENOENT') return null
  throw e
})
const entries =
  current === null
    ? []
    : accessList(JSON.parse(current)).filter((g) => !(g.workspace === id && g.person === person))
const key = secret()
const next = accessList([...entries, { workspace: id, person, digest: digest(key) }])
const temp = file + '.' + process.pid
await writeFile(temp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
await rename(temp, file)
console.log(
  'Workspace key for ' +
    person +
    ' in ' +
    id +
    ' (shown once)\n' +
    key +
    '\nRestart with GALACTIQUE_ACCESS_FILE=' +
    file,
)
