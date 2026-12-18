import { betaDomain } from '../../shared/brand.ts'
import { readFileSync, writeFileSync } from 'node:fs'
import { builtins } from '../../shared/apps.ts'
import { guides } from '../../shared/guides.ts'
import {
  areas,
  availability,
  editions,
  examples,
  limits,
  prompts,
  summary,
  terms,
  type Edition,
  type Feature,
} from './catalog.ts'

const local = (path: string) => new URL(path, import.meta.url)
const template = () => readFileSync(local('template.html'), 'utf8')
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const markdown = (s: string) => s.replaceAll('|', '\\|').replaceAll('\n', ' ')
const label = (edition: Edition) => '<span class="tag ' + edition + '">' + editions[edition] + '</span>'
const releases = Object.keys(editions) as Edition[]
const appRows = builtins.map((app) => ({
  edition: 'core' as const,
  name: app.name,
  action: app.purpose,
  start: app.steps.length
    ? 'Playbook · ' + app.steps.map((s) => s.title).join(' → ')
    : 'Views · ' + app.views.map((v) => v.name).join(' · '),
  route: 'app/' + app.slug,
  outcomes: [] as string[],
}))
export const sections = [
  ...areas.map((a) => ({
    ...a,
    library: a.workflows
      .split(' ')
      .filter(Boolean)
      .map((key) => {
        const guide = guides[key]
        return {
          edition: 'core' as const,
          name: guide.label,
          action: guide.purpose,
          start: 'Workflow library → ' + guide.label,
          route: 'guides/' + key,
          outcomes: [] as string[],
        }
      }),
  })),
  {
    id: 'apps',
    name: 'Built-in applications',
    audience: 'All applications',
    intro:
      'Open an application to see related work together. Some include a playbook that starts and coordinates tasks.',
    scope:
      'Application access depends on your role and the records you can use. A view lists work. Only applications with a playbook start a sequence of tasks.',
    features: appRows,
    library: [],
  },
]
const counts = {
  guides: sections.reduce((n, s) => n + s.library.length, 0),
  apps: appRows.length,
  steps: appRows.filter((f) => f.start.startsWith('Playbook')).length,
}
const directory =
  'The Workflow library includes ' +
  counts.guides +
  ' guided processes with staged forms. Of the ' +
  counts.apps +
  ' built-in applications, ' +
  counts.steps +
  ' include a playbook.'
export const productUrl = (f: Feature) => {
  const beta = 'https://' + betaDomain
  if (f.route === '/request') return beta + '/request'
  if (f.edition === 'managed')
    return (
      'https://github.com/galactique-org/galactique/blob/main/docs/' +
      (f.route === 'hosting' ? 'HOSTING.md' : 'DEPLOYMENT.md#people-and-permissions')
    )
  return beta + '/#' + f.route
}
const rowMd = (f: Feature) => {
  const title =
    f.edition === 'managed'
      ? f.name
      : '[' +
        f.name +
        '](../Galactique.html' +
        (f.edition === 'preview' ? '?practice=company' : '') +
        '#' +
        f.route +
        ')'
  return (
    '| **' +
    title +
    '** | ' +
    markdown(f.action) +
    (prompts[f.name] ? ' **Ask Agent** · `' + prompts[f.name] + '`' : '') +
    ' | ' +
    '[' +
    markdown(f.start) +
    '](' +
    productUrl(f) +
    ')' +
    ' | ' +
    editions[f.edition] +
    ' |'
  )
}
export function reference() {
  const lines = [
    '# Galactique feature guide',
    '',
    '[Search the guide](product/index.html) · [Workflow guide](WORKFLOWS.md) · [Team space](enterprise/TEAM.md) · [Practice company](enterprise/PRACTICE.md) · [Company workspace](enterprise/COMPANY.md)',
    '',
    summary,
    '',
    '**December 17, 2026** · ' + limits,
    '',
    '## Where to try it',
    '',
    ...releases.map((key) => '- **' + editions[key] + '** · ' + availability[key]),
    '',
    'Menu links open the [public demo](BETA.md) on beta.galactique.org. Managed links open the request form or setup guides. See the [beta role walkthrough](BETA-DEMO.md) for examples. For a separate local practice database with a role switcher, open [the portable demo](../Galactique.html) in Chrome or Edge and choose **Practice company**. Linked task names open that local file, with a separate practice database for new workflows.',
    '',
    '**Ask Agent** · Use the prompts below in a general conversation. Substitute dates, book codes and record numbers from your workspace. Agent can preview supported changes. People make approval and posting decisions. [More example prompts](enterprise/PRACTICE.md#9-ask-the-general-agent) · [Integrations and API](API.md#integration-protocol)',
    '',
    '## See the work across teams',
    '',
    ...examples.flatMap((e) => [
      '### [' + e.title + '](' + e.path + ')',
      '',
      '**' + editions[e.edition] + '** · ' + e.text,
      '',
    ]),
    '### When a customer pays up front',
    '',
    '**New in beta** · [Bill Harbor Supply for three months](enterprise/PRACTICE.md#8-collect-recognize-and-renew) and apply its $300 payment. The customer owes nothing. After the first month, $100 has been earned and $200 remains deferred. A second person reviews the entries.',
    '',
    '## Find a use case',
    '',
    directory,
    '',
    ...sections.map((s) => '- [' + s.name + '](#area-' + s.id + ') · ' + s.audience),
    '',
    ...sections.flatMap((s) => [
      '<a id="area-' + s.id + '"></a>',
      '',
      '## ' + s.name,
      '',
      s.intro,
      '',
      '**Scope** · ' + s.scope,
      '',
      '| Task | What you can do | ' +
        (s.id === 'apps' ? 'Included steps or views' : 'Where to start') +
        ' | Availability |',
      '| --- | --- | --- | --- |',
      ...s.features.map(rowMd),
      '',
      ...(s.library.length
        ? [
            '### Guided workflows in ' + s.name,
            '',
            '| 0.5 workflow | What you can do |',
            '| --- | --- |',
            ...s.library.map(
              (f) => '| [' + f.name + '](' + productUrl(f) + ') | ' + markdown(f.action) + ' |',
            ),
            '',
          ]
        : []),
      '[Back to use cases](#find-a-use-case)',
      '',
    ]),
    '## Plan an evaluation',
    '',
    '1. Choose one outcome and agree on who should act, what each person should see and the expected result. Use [sample roles](PARTICIPATION.md) and fictional records.',
    '2. Try a correction, a retry and an unauthorized view. For migration, [compare a staged incident package](enterprise/INCIDENT-REVIEW.md) or [map a CSV](enterprise/COMPANY.md#move-a-first-batch). Check amounts, history and attachments independently.',
    '3. Find the remaining acceptance tests in the [outcome register](enterprise/WORKFLOWS.md). Only **Today** describes implemented behavior. See the [release checks](STATUS.md), [local checks](enterprise/PRACTICE.md#engineering-checks) and [migration plan](enterprise/MIGRATION.md) before scoping a pilot.',
    '',
    '<!-- Generated by npm run docs from docs/product/catalog.ts, shared/guides.ts and shared/apps.ts. -->',
    '',
  ]
  return lines.join('\n')
}
function entry(f: Feature) {
  return (
    '<article data-edition="' +
    f.edition +
    '" data-ids="' +
    f.outcomes.join(' ') +
    '"><div class="task"><h4>' +
    escape(f.name) +
    '</h4>' +
    label(f.edition) +
    '</div><div><p>' +
    escape(f.action) +
    '</p><small>' +
    '<a href="' +
    escape(productUrl(f)) +
    '" target="_blank" rel="noopener noreferrer">' +
    escape(f.start) +
    ' ↗</a>' +
    '</small>' +
    (prompts[f.name]
      ? '<div class="prompt"><b>Ask Agent</b> <code>' + escape(prompts[f.name]) + '</code></div>'
      : '') +
    '</div></article>'
  )
}
export function website() {
  const html: Record<string, string> = {
    summary,
    limits,
    directory,
    availability: releases
      .map((r) => '<div>' + label(r) + '<p>' + escape(availability[r]) + '</p></div>')
      .join(''),
    filters: releases
      .map((r) => '<button data-mode="' + r + '" aria-pressed="false">' + editions[r] + '</button>')
      .join(''),
    examples: examples
      .map(
        (e, i) =>
          '<div class="story" id="story-' +
          i +
          '" ' +
          (i ? 'hidden' : '') +
          '><div>' +
          label(e.edition) +
          '<h2>' +
          escape(e.title) +
          '</h2><p>' +
          escape(e.text) +
          '</p><a href="#' +
          e.area +
          '">Explore ' +
          escape(areas.find((a) => a.id === e.area)!.name) +
          ' →</a></div><button class="photo" aria-label="Enlarge ' +
          escape(e.tab) +
          ' screenshot"><img alt="' +
          escape(e.alt) +
          '" src="data:image/png;base64,' +
          readFileSync(local(e.image)).toString('base64') +
          '"></button></div>',
      )
      .join(''),
    tabs: examples
      .map(
        (e, i) =>
          '<button aria-pressed="' +
          (i === 0) +
          '" aria-controls="story-' +
          i +
          '">' +
          escape(e.tab) +
          '</button>',
      )
      .join(''),
    nav: sections.map((s) => '<a href="#' + s.id + '">' + escape(s.name) + '</a>').join(''),
    areas: sections
      .map(
        (s, i) =>
          '<section id="' +
          s.id +
          '" data-terms="' +
          escape(terms[s.id] ?? 'apps packages built in playbooks') +
          '"><div class="eyebrow">' +
          (i + 1).toString().padStart(2, '0') +
          ' &nbsp;/&nbsp; ' +
          escape(s.audience) +
          '</div><h2>' +
          escape(s.name) +
          '</h2><p class="lede">' +
          escape(s.intro) +
          '</p><div class="list"><h3>' +
          (s.id === 'apps' ? 'Applications' : 'Tasks') +
          '</h3>' +
          s.features.map(entry).join('') +
          '</div>' +
          (s.library.length
            ? '<div class="list"><h3>Guided workflows</h3>' + s.library.map(entry).join('') + '</div>'
            : '') +
          '<aside><b>Scope</b> ' +
          escape(s.scope) +
          '</aside><a class="up" href="#browse">Back to search ↑</a></section>',
      )
      .join(''),
  }
  return template().replace(/<!--(\w+)-->/g, (_, key: string) => {
    if (!(key in html)) throw Error('Unknown product placeholder ' + key)
    return html[key]
  })
}
if (import.meta.main) {
  writeFileSync(local('index.html'), website())
  writeFileSync(local('../FEATURES.md'), reference())
}
