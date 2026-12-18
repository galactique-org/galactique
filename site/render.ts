import { writeFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  Check,
  ChevronLeft,
  ChevronRight,
  CodeXml,
  FileText,
  GitFork,
  Headset,
  Kanban,
  Layers,
  Server,
  Maximize2,
  Menu,
  MessagesSquare,
  Search,
  Sheet,
  Sparkles,
  TrendingUp,
  UsersRound,
  Wallet,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react'
import { productUrl, sections } from '../docs/product/render.ts'
import { terms, prompts } from '../docs/product/catalog.ts'
import { betaDomain, productOrigin } from '../shared/brand.ts'

const demo = 'https://' + betaDomain + '/'
const repo = 'https://github.com/galactique-org/galactique'
const dock = 'team?kind=channels&code=DOCK'
const safe = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const icon = (shape: LucideIcon, size = 18) =>
  renderToStaticMarkup(createElement(shape, { size, 'aria-hidden': true, strokeWidth: 1.85 }))
const logo = `<svg width="36" height="36" viewBox="0 0 32 32" aria-hidden="true">
  <path d="M2 12 15 4a2 2 0 0 1 2 0l13 8-7 4.3L16 12l-7 4.3Z" fill="#345cf6"/>
  <path d="M2 19.7 9 15.4 16 19.7 23 15.4 30 19.7 17 28a2 2 0 0 1-2 0Z" fill="#345cf6"/>
  <path d="M9 15.4 16 11 23 15.4 16 20Z" fill="#83abff"/></svg>`

export const tour = [
  {
    id: 'team',
    name: 'Team space',
    icon: MessagesSquare,
    route: dock,
    title: 'Turn a conversation into a task.',
    copy: 'Create a task from a channel message and give the service desk a clear title. The discussion and its files stay with the original team.',
    features: [
      'Reply in threads and react to messages',
      'Share a team inbox or connect your own mail server on a dedicated installation',
    ],
    alt: 'A channel conversation with a task, a reaction and a reply in the thread',
  },
  {
    id: 'board',
    name: 'Projects',
    icon: Kanban,
    route: dock + '&view=board',
    title: 'Know what’s ready to start.',
    copy: 'Bring an open backlog onto a board, link prerequisites and plan a sprint. See which tasks are waiting on other work before committing to a deadline.',
    features: [
      'Review CSV imports before creating tasks',
      'Carry unfinished tasks into the next sprint',
    ],
    alt: 'A sample sprint with tasks grouped by New, In progress and Completed',
  },
  {
    id: 'pages',
    name: 'Documents',
    icon: FileText,
    route: dock + '&view=pages',
    title: 'Keep decisions with the work.',
    copy: 'Turn a completed task into a draft decision. Use headings, lists and highlights. Review suggestions and compare revisions before publishing.',
    features: [
      'Import Word paragraphs and export a copy',
      'Restore a previous version without losing history',
    ],
    alt: 'Editing a handoff page with formatting controls and revision history',
  },
  {
    id: 'budget',
    name: 'Sheets',
    icon: Sheet,
    route: dock + '&view=sheet',
    title: 'Build a budget together.',
    copy: 'Paste quantities and rates together to see costs update. Use Sheets for a separate table of text, numbers and formulas.',
    features: [
      'Fill formulas down and undo a change',
      'Import a single Excel sheet or export CSV values',
    ],
    alt: 'A shipping budget with quantities, rates and calculated totals',
  },
  {
    id: 'desk',
    name: 'Service',
    icon: Headset,
    route: 'work?status=open',
    title: 'Keep requests moving.',
    copy: 'Give employees one place to ask for help and follow a request. The service desk can see who owns each issue and which deadlines are approaching.',
    features: [
      'Route approvals to eligible reviewers',
      'Keep internal notes separate from customer replies',
    ],
    alt: 'Open service records with owners, priorities and deadlines',
  },
  {
    id: 'people',
    name: 'People',
    icon: UsersRound,
    route: 'staffing/hiring',
    title: 'From an offer to day one.',
    copy: 'Compare offer revisions and turn an accepted offer into an assignment. Onboarding creates linked tasks for equipment, system access and orientation.',
    features: ['Review time and leave requests', 'Coordinate team transfers with both managers'],
    alt: 'Hiring dashboard with approved vacancies and a proposed position',
  },
  {
    id: 'sales',
    name: 'Sales',
    icon: TrendingUp,
    route: 'revenue/forecast',
    title: 'Keep the forecast current.',
    copy: 'Track a lead through qualification, assign the opportunity and compare weighted pipeline against sales targets. A saved forecast shows what changed after a handoff.',
    features: ['Review open deals by seller', 'Keep closed sales with their original owner'],
    alt: 'Monthly sales forecast and weighted pipeline by seller',
  },
  {
    id: 'finance',
    name: 'Finance',
    icon: Wallet,
    route: 'ledger?book=WEST',
    title: 'Follow the money.',
    copy: 'Trace an invoice through payment and recognition. Check that debits and credits balance before an independent reviewer posts a journal entry.',
    features: [
      'Reconcile customer payments and outstanding balances',
      'Correct posted entries with a linked reversal',
    ],
    alt: 'General ledger showing equal debits and credits',
  },
  {
    id: 'reports',
    name: 'Reports',
    icon: ChartNoAxesCombined,
    route: dock + '&view=reports',
    title: 'See what changed after sign-off.',
    copy: 'Trace a monthly completion count back to the tasks behind it. Compare the approved result with current work while keeping the original record intact.',
    features: [
      'Schedule monthly snapshots on a managed server',
      'Export the board and budget to PowerPoint',
    ],
    alt: 'Team review showing completed tasks and the current monthly result',
  },
  {
    id: 'agent',
    name: 'Agent',
    icon: Sparkles,
    route: 'agent?replay=1',
    title: 'Set up recurring work once.',
    copy: 'Describe how to handle a critical incident. Check the proposed routing and tasks against examples. Once an administrator activates the rule, each new matching incident starts the work automatically.',
    features: [
      'Watch four recorded AI examples or build a rule in Automations',
      'Use built-in commands without an AI provider',
    ],
    alt: 'Galactique Agent with local commands and example questions',
  },
]
const link = icon(ArrowUpRight)
const arrow = icon(ArrowRight)
const brand = `<a class="brand" href="/" aria-label="Galactique home">${logo}Galactique</a>`
function page(body: string, features = false) {
  const title = features
    ? 'Explore all features · Galactique'
    : 'Galactique — Open-source, AI-native enterprise software'
  const description = features
    ? 'Find a Galactique workflow by team, task or record type and try it in the public demo.'
    : 'Connect projects, documents, service, HR, sales and finance in an open-source workspace. Host it yourself and choose where AI fits.'
  return `<!doctype html>
<!-- Generated by npm run docs. Edit site/render.ts and docs/product/catalog.ts. -->
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title>
<meta name="description" content="${description}"/>
<meta property="og:title" content="${title}"/>
<meta property="og:description" content="${description}"/>
<meta property="og:image" content="${productOrigin}/board.png"/>
<link rel="canonical" href="${productOrigin}/${features ? 'features.html' : ''}"/>
<link rel="stylesheet" href="/home.css"/>
<script src="/home.js" defer></script>
</head>
<body>
<a href="#main" class="skip">Skip to content</a>
<header><div class="wrap mast">
${brand}
<nav id="nav" aria-label="Main">
<a href="/#tour">Product tour</a>
<a href="/features.html"${features ? ' aria-current="page"' : ''}>Features</a>
<a href="/#pricing">Pricing</a>
<a class="github" href="${repo}">${icon(GitFork, 17)} GitHub ${icon(ArrowUpRight, 14)}</a>
</nav>
<div class="end"><a class="login" href="${demo}request">Request an instance</a>
<button class="menu" aria-label="Menu" aria-expanded="false" aria-controls="nav">${icon(Menu, 23)}${icon(X, 23)}</button></div>
</div></header>
<main id="main">${body}</main>
<footer><div class="wrap foot">
<div>${brand}<p>Independent beta. Unaffiliated with ServiceNow.</p></div>
<div class="footlinks"><a href="https://github.com/galactique-org">Galactique Org</a>
<a href="${repo}/blob/main/LICENSE">MIT license</a>
<a href="${repo}/blob/main/CONTRIBUTING.md">Contribute</a>
<a href="${repo}/blob/main/docs/DEPLOYMENT.md">Self-host ${link}</a></div>
</div></footer>
</body></html>
`
}

const principles = [
  [CodeXml, 'Open source', 'MIT licensed'],
  [Server, 'Self-hosting', 'Control your data'],
  [ShieldCheck, 'Role-based access', 'Set who can act'],
  [Sparkles, 'Optional AI', 'Review changes first'],
] as const

export function homepage() {
  const tiles = ['team', 'pages', 'people', 'sales', 'budget', 'agent']
    .map((id) => {
      const item = tour.find((t) => t.id === id)!
      return `<a class="tile ${id}" href="#tour" data-open="${id}" aria-label="Tour ${item.name}">${icon(item.icon, 34)}<span>${item.name}</span></a>`
    })
    .join('\n')
  return page(`
<section class="hero">
<div class="wrap heroBody">
  <div class="intro">
    <p class="kicker"><span></span>Open source <i></i> Public beta</p>
    <h1>One platform to<br/><em>run your business.</em></h1>
    <p class="lead">Connect projects, service requests, hiring, sales and finance in one open-source workspace. Let AI propose changes while your team makes the decisions.</p>
    <div class="actions"><a class="primary" href="/features.html">Explore all features ${arrow}</a><a class="secondary" href="${demo}">Try the live demo ${link}</a></div>
    <p class="note">${icon(Check, 16)} No sign-in needed. Reload to reset the demo.</p>
  </div>
  <div class="visual">
    <img src="/stack.svg" alt="" width="660" height="540"/>
    ${tiles}
  </div>
</div>
</section>
<div class="highlights"><dl class="wrap principles">
${principles.map(([symbol, name, detail]) => `<div><dt>${icon(symbol, 26)}${name}</dt><dd>${detail}</dd></div>`).join('\n')}
</dl></div>
<section class="wrap section" id="tour">
  <p class="eyebrow">Product tour</p>
  <div class="sectionHead"><h2>Inside Galactique</h2>
    <a class="textLink" href="/features.html">See all features ${arrow}</a>
  </div>
  <p class="lead">Follow work across teams, from the first conversation to a published decision and the monthly report.</p>
  <div class="tabs" aria-label="Product areas" role="group">
  ${tour.map((t, i) => `<a id="view-${t.id}" href="#tour-${t.id}" data-view="${t.id}" aria-controls="tour-${t.id}"${i === 0 ? ' aria-current="true"' : ''}>${t.name}</a>`).join('\n')}
  </div>
  <div class="panels">
  ${tour
    .map(
      (t) => `<article id="tour-${t.id}" class="panel" aria-labelledby="view-${t.id}">
    <div class="explain">
      <div class="topic">${icon(t.icon, 24)} ${t.name}</div>
      <h3>${safe(t.title)}</h3>
      <p>${safe(t.copy)}</p>
      <ul class="benefits">${t.features.map((text) => `<li>${icon(Check, 17)}${safe(text)}</li>`).join('')}</ul>
      <a class="textLink" href="${demo}#${safe(t.route)}">${t.id === 'agent' ? 'Watch recorded AI demos' : 'Open in demo'} ${link}</a>
    </div>
    <button class="preview" aria-label="Enlarge ${t.name} example" aria-haspopup="dialog">
      <img width="1112" height="751" loading="lazy" src="/${t.id}.png" alt="${safe(t.alt)}"/>
      <span>${icon(Maximize2, 17)}</span>
    </button>
  </article>`,
    )
    .join('\n')}
  </div>
  <div class="tourFoot">
    <a class="textLink" href="${repo}/blob/main/docs/WORKFLOWS.md">Read the workflow guides ${link}</a>
    <div class="pager"><button aria-label="Previous example" id="prev">${icon(ChevronLeft, 20)}</button><output id="progress"></output><button aria-label="Next example" id="next">${icon(ChevronRight, 20)}</button></div>
  </div>
  <dialog aria-label="Example screen"><button aria-label="Close preview">${icon(X, 21)}</button><div></div></dialog>
</section>
<section class="access" id="pricing">
  <div class="wrap section">
    <p class="eyebrow">Pricing &amp; access</p>
    <h2>Free software. <em>Your choice of host.</em></h2>
    <p class="lead">Galactique Org’s nonprofit mission is to make enterprise software accessible. You can run it yourself today. Request dedicated hosting at cost, with no per-seat fee.</p>
    <div class="plans">
      <article>${icon(CodeXml, 26)}<h3>Self-host today</h3>
      <p>Use and modify the source without a license fee. You control your data and pay your own infrastructure and AI costs.</p>
      <a href="${repo}" class="textLink">View on GitHub ${link}</a></article>
      <article>${icon(Layers, 26)}<h3>Dedicated hosting</h3>
      <p>Get a separate installation at your company’s address. Your administrator adds teammates and sets permissions. You cover infrastructure costs.</p>
      <a href="${demo}request" class="textLink">Request your workspace ${link}</a></article>
      <article>${icon(Sparkles, 26)}<h3>Optional AI</h3>
      <p>Local commands work from day one. Enable live AI separately with a dedicated provider account. Track monthly usage for your company.</p>
      <a class="textLink" href="${repo}/blob/main/docs/enterprise/CHECKS.md#estimate-an-installations-cost">Estimate your costs ${link}</a></article>
    </div>
    <details class="caps"><summary>How does hosting approval work?</summary><p>We verify your company and agree on costs before setup. Your administrator receives a private invitation to create a passkey at your own address, such as acme.galactique.org. Everyone on your team signs in at that company address. The public demo needs no account.</p></details>
  </div>
</section>
<div class="wrap finish"><div><h2>Run Galactique on your own infrastructure.</h2><p>Start with the source code and set up a workspace for your team.</p></div><a class="primary" href="${repo}/blob/main/docs/DEPLOYMENT.md">Self-host Galactique ${link}</a></div>`)
}

export function featureGuide() {
  const groups = sections.map((s) => {
    const entries = [...s.features, ...s.library]
    return `<section class="group" data-area="${s.id}" data-terms="${safe(terms[s.id] ?? '')}">
      <h2>${safe(s.name)}</h2><p>${safe(s.scope)}</p>
      <div class="rows">
        ${entries
          .map(
            (f) => `<article data-edition="${f.edition}" data-ids="${f.outcomes.join(' ')}">
        <div><h3>${safe(f.name)}</h3><p>${safe(f.action)}</p>${prompts[f.name] ? `<p class="prompt">Ask Agent <q>${safe(prompts[f.name])}</q></p>` : ''}</div>
        <a href="${safe(productUrl(f))}"><span>${f.route === '/request' ? 'Request form' : f.edition === 'managed' ? 'Setup guide' : 'Open in demo'}</span>${safe(f.start)} ${link}</a>
        </article>`,
          )
          .join('\n')}
      </div>
    </section>`
  })
  return page(
    `
<section class="directoryIntro"><div class="wrap">
<p class="eyebrow">Feature guide</p>
<h1>Explore all features</h1>
<p class="lead">Search by team or task. Public demo links open without signing in and reset on reload. Use fictional data only. Managed tools run on your company’s own installation.</p>
</div></section>
<div class="wrap directory">
<div class="tools">
  <label class="find">${icon(Search, 20)}<input type="search" aria-label="Search features" placeholder="Search tasks or workflow IDs" id="query" /></label>
  <select id="area" aria-label="Business area"><option value="">All areas</option>${sections.map((s) => `<option value="${s.id}">${safe(s.name)}</option>`).join('')}</select>
  <select id="edition" aria-label="Access"><option value="">All access</option><option value="demo">Public demo</option><option value="managed">Managed</option></select>
  <button id="reset" type="button">Reset</button>
</div>
<div class="matches"><output id="matches"></output><a href="${repo}/blob/main/docs/WORKFLOWS.md">Read the walkthroughs ${link}</a></div>
<p hidden id="empty">No matches. Try a shorter search or reset the filters.</p>
${groups.join('\n')}
</div>`,
    true,
  )
}
if (import.meta.main) {
  writeFileSync(new URL('index.html', import.meta.url), homepage())
  writeFileSync(new URL('features.html', import.meta.url), featureGuide())
}
