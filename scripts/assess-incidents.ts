import { open } from 'node:fs/promises'
import { incidentExample } from '../shared/incident-example.ts'
import {
  parseExtract,
  readMappings,
  reviewIncidents,
  maxReviewBytes,
} from '../shared/incident-review.ts'

async function load(path: string) {
  const file = await open(path, 'r')
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > maxReviewBytes) throw Error()
    return await file.readFile('utf8')
  } finally {
    await file.close()
  }
}

const args = process.argv.slice(2)
if (
  !args.length ||
  args.length > 2 ||
  (args[0].startsWith('-') && (args[0] !== '--example' || args.length !== 1))
) {
  console.error('Usage: npm run --silent assess:incidents -- <file.json [mappings.json] | --example>')
  process.exitCode = 2
} else if (args[0] === '--example') {
  console.log(JSON.stringify(incidentExample(), null, 2))
} else {
  // Never print a path, parser exception or source document on failure.
  const text = await load(args[0]).catch(() => undefined)
  if (text === undefined) {
    console.error('Choose a readable JSON file up to 4 MiB.')
    process.exitCode = 2
  } else {
    try {
      const input = parseExtract(text)
      const choices =
        args.length === 2
          ? readMappings(await load(args[1]), input.manifest.source)
          : input.manifest.choices
      const report = reviewIncidents(input, choices)
      console.log(JSON.stringify(report, null, 2))
      if (report.findings.length) process.exitCode = 1
    } catch {
      console.error(
        'Check the extract against --example and verify any mapping file belongs to this source.',
      )
      process.exitCode = 2
    }
  }
}
