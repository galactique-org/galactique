import { betaDomain } from '../shared/brand.ts'
import { acceptance } from './scope.ts'
import { workflowEntries } from './enterprise/render.ts'
import { guides } from '../shared/guides.ts'
import { readFileSync, writeFileSync } from 'node:fs'
import { builtins } from '../shared/apps.ts'
import { base, areas } from '../shared/catalog.ts'
export function coverage() {
  const workflows = workflowEntries()
  let md = '# Galactique coverage ledger\n\n'
  md +=
    'Run `npm run inventory` to regenerate this guide from the project definitions and workflow register. The beta includes ' +
    base.length +
    ' record types, ' +
    builtins.length +
    ' application packages and ' +
    Object.keys(guides).length +
    ' guided workflows. Each count describes a different part of the product. See [open acceptance work](#open-acceptance-work) and the [verification guide](enterprise/CHECKS.md) before planning a rollout.\n\n'
  md +=
    '## Application packages\n\nEach package composes existing data. The [lifecycle suite](../tests/lifecycle.test.ts) republishes every bundled definition and drives each supplied playbook through its success path.\n\nApplication | Views | Work steps\n---|---|---\n'
  for (const spec of builtins)
    md +=
      [
        spec.name,
        spec.views.map((v) => v.name).join(', '),
        spec.steps.map((s) => s.title).join(' · ') || 'Views only',
      ].join(' | ') + '\n'
  md +=
    '\n## Built-in models\n\nEach row uses the shared record API, versioned writes, journal, attachments and list UI. Task types also receive a deadline. Each schema has a create, retrieve and update check in [the platform tests](../tests/platform.test.ts). The lifecycle suite also covers one path to completion per model, including all nine catalog offerings. See [the guide](../README.md) for tested paths and limits.\n'
  for (const area of areas) {
    const group = base.filter((s) => s.area === area)
    if (!group.length) continue
    md +=
      '\n### ' +
      area +
      '\n\nModel | Key | Lifecycle | Approval at | Linked follow-up types\n---|---|---|---|---\n'
    for (const s of group)
      md +=
        [s.label, s.key, s.states.join(' → '), s.gate || '—', s.links.join(', ') || '—'].join(' | ') +
        '\n'
  }

  md +=
    '\n## Guided workflows\n\nOpen **Workflow library** to find these guides. Stage requirements apply to the browser and API. The [lifecycle tests](../tests/lifecycle.test.ts) exercise each path and [decision tests](../tests/guides.test.ts) include invalid inputs.\n\nGuide | Responsible group | Business outcome\n---|---|---\n'
  for (const [key, g] of Object.entries(guides)) {
    if (!base.find((s) => s.key === key)) throw Error('Missing guide model ' + key)
    md +=
      '[' +
      g.label +
      '](' +
      'https://' +
      betaDomain +
      '/#guides/' +
      key +
      ') | ' +
      g.group +
      ' | ' +
      g.purpose +
      '\n'
  }
  md +=
    '\n## Business scope\n\nThe [workflow register](enterprise/WORKFLOWS.md) describes ' +
    workflows.length +
    ' outcomes. The [offline explorer](enterprise/index.html) lets a reviewer select a pilot and export its requirements. Each row below points to a local test or implementation. A customer still needs to verify its own variants and exception paths.\n'
  const cell = (text: string) => text.replaceAll('|', '\\|')
  md +=
    '\n## What each workflow cites\n\nThe register links one primary source per outcome. A browser scenario exercises selected user actions. A logic test checks rules or stored results. An implementation link identifies code to inspect. None of these counts measures usability or customer sign-off. See the [review](enterprise/REVIEW.md) and [checks](enterprise/CHECKS.md) for observed results and gaps.\n\nArea | Outcomes | Browser scenarios | Logic tests | Implementation only\n--- | --- | --- | --- | ---\n'
  for (const area of new Set(workflows.map((w) => w.area))) {
    const group = workflows.filter((w) => w.area === area)
    const ids = (matches: (path: string) => boolean) =>
      group
        .filter((w) => matches(w.evidence.label))
        .map((w) => w.id)
        .join(', ') || '—'
    md +=
      [
        cell(area),
        group.length,
        ids((p) => p.startsWith('tests/') && !p.endsWith('.test.ts')),
        ids((p) => p.endsWith('.test.ts')),
        ids((p) => !p.startsWith('tests/')),
      ].join(' | ') + '\n'
  }
  md += '\n## Evidence by outcome\n'
  for (const area of new Set(workflows.map((w) => w.area))) {
    md +=
      '\n### ' +
      area +
      '\n\nID | Workflow | Reviewer | Coverage | Evidence\n--- | --- | --- | --- | ---\n'
    for (const row of workflows.filter((w) => w.area === area)) {
      const path = row.evidence.label
      md +=
        [row.id, cell(row.title), cell(row.role), row.status, '[' + path + '](../' + path + ')'].join(
          ' | ',
        ) + '\n'
    }
  }
  md +=
    '\n## Open acceptance work\n\nThese checks cover selected paths in the beta. Treat the remaining conditions as proposed tests. See the [roadmap](enterprise/ROADMAP.md) for the next collaboration and migration exercises.\n\nWorkflow | Current exercise | Still to verify | Test file\n--- | --- | --- | ---\n'
  for (const [name, current, next, file] of acceptance) {
    const href = '../tests/' + file
    if (!readFileSync(new URL(href, import.meta.url), 'utf8').trim()) throw Error('Missing test ' + file)
    md += [name, current, next, '[' + file + '](' + href + ')'].join(' | ') + '\n'
  }
  return md
}
if (import.meta.main) writeFileSync(new URL('COVERAGE.md', import.meta.url), coverage())
