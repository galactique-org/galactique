import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const local = (path: string) => new URL(path, import.meta.url)
const read = (path: string) => readFileSync(local(path), 'utf8')
const waves = [
  'Shared foundations',
  'Service delivery',
  'People and CRM',
  'Operations',
  'Financial control',
  'Other suites',
]
const pilot = 'P01 P02 P03 P04 P05 P06 P07 P08 S01 S03 S04'.split(' ')

// The markdown is the editable register. Fail on a malformed row rather than excluding a blocker.
export function workflowEntries() {
  const source = read('WORKFLOWS.md')
  const ids = new Set<string>()
  const entries = source
    .split(/^## /m)
    .slice(1)
    .flatMap((section) => {
      const [heading, ...blocks] = section.split(/^### /m)
      const area = heading.trim()
      assert(area && blocks.length, 'Empty area')
      return blocks.map((block) => {
        const [header, meta, todayLine, testLine, agentLine, carryLine, evidenceLine, ...extra] = block
          .trim()
          .split(/\r?\n/)
          .filter(Boolean)
        assert.equal(extra.length, 0, header)
        const [id, title] = header.split(' · ')
        assert(/^[A-Z]\d{2}$/.test(id) && title && !ids.has(id), header)
        ids.add(id)
        const match = /^Wave ([0-5]) · (Gap|Partial) · (.+)$/.exec(meta)
        assert(match, header)
        const [, wave, status, role] = match
        const field = (line: string, label: string) => {
          const prefix = '- **' + label + '** '
          assert(line.startsWith(prefix) && line.length > prefix.length, header)
          return line.slice(prefix.length)
        }
        const link =
          /^\*\*Local evidence\*\* \[((?:tests|shared|server|src)\/[a-z0-9-]+(?:\/[a-z0-9-]+)*(?:\.test)?\.(?:tsx?|mjs))\]\(\.\.\/\.\.\/\1\)$/.exec(
            evidenceLine,
          )
        assert(link, 'Expected a local implementation or test link for ' + id)
        const evidence = { label: link[1], href: '../../' + link[1] }
        assert(existsSync(local(evidence.href)), 'Missing evidence for ' + id)
        return {
          area,
          id,
          title,
          wave: Number(wave),
          role,
          status,
          today: field(todayLine, 'Today'),
          test: field(testLine, 'Test'),
          agent: field(agentLine, 'Agent'),
          carry: field(carryLine, 'Carry over'),
          evidence,
        }
      })
    })
  assert.equal(entries.length, source.match(/^### /gm)?.length)
  assert(pilot.every((id) => ids.has(id)))
  return entries
}

export function register() {
  const data = { entries: workflowEntries(), waves, pilot }
  return read('../../scripts/enterprise-view.html').replace('/*REGISTER*/', () =>
    JSON.stringify(data).replaceAll('<', '\\u003c'),
  )
}

if (import.meta.main) writeFileSync(local('index.html'), register())
