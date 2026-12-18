import { writeFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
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
  LayoutGrid,
  Maximize2,
  Menu,
  MessagesSquare,
  Search,
  Sheet,
  Sparkles,
  TrendingUp,
  UsersRound,
  Wallet,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react'
import { productUrl, sections } from '../docs/product/render.ts'
import { terms, prompts } from '../docs/product/catalog.ts'
import { betaHints } from '../server/beta-hints.ts'
import { base } from '../shared/catalog.ts'
import { guides } from '../shared/guides.ts'
import { builtins } from '../shared/apps.ts'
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
    title: 'Give a conversation a next step.',
    copy: 'A truck is running late. Share the update in Dock rollout and turn the message into a task for the service desk. The thread and attachments stay private. Try the shared inbox in Mail & calendar.',
    step: 'Choose Create task under “Dock 4 pickup hours”. Give it a title you can share, then open Board.',
    alt: 'Dock rollout with a shared pickup message and the option to create a task',
  },
  {
    id: 'board',
    name: 'Projects',
    icon: Kanban,
    route: dock + '&view=board',
    title: 'Plan a sprint around real work.',
    copy: 'Bring in open issues from a CSV or start with a task from a discussion. Check dependencies and see what the team finished and what carries forward.',
    step: 'Open Board → Import backlog. Download the sample CSV and review it to find two tasks and one dependency.',
    alt: 'A sample sprint with tasks grouped by New, In progress and Completed',
  },
  {
    id: 'pages',
    name: 'Documents',
    icon: FileText,
    route: dock + '&view=pages',
    title: 'Keep decisions with the work.',
    copy: 'Draft a page from a completed task or load text from a Word document. Review suggested changes, compare versions and restore an earlier draft as a new revision.',
    step: 'Open Pages → Shift handoff checklist. Compare the two revisions and download a Word copy.',
    alt: 'A published delivery policy linked to its completed task',
  },
  {
    id: 'budget',
    name: 'Sheets',
    icon: Sheet,
    route: dock + '&view=sheet',
    title: 'Work out the cost together.',
    copy: 'Build a budget with formulas and up to 40 lines. Review a single-sheet Excel file before saving, or export the numbers as CSV.',
    step: 'Open Budget. Enter 8 in A1 and 12.25 in B1. The first line should total $98. Save it to try the exports.',
    alt: 'A shipping budget with quantities, rates and calculated totals',
  },
  {
    id: 'desk',
    name: 'Service',
    icon: Headset,
    route: 'work?status=open',
    title: 'See both sides of a request.',
    copy: 'Follow a problem from the person who reported it to the agent who resolves it. Check who owns the work, which deadlines are close and what the requester sees.',
    step: 'As demo.sam, reply to “Unable to open the travel portal”. Return to admin, switch to demo.james and find INC1010173.',
    alt: 'Open service records with owners, priorities and deadlines',
  },
  {
    id: 'people',
    name: 'People',
    icon: UsersRound,
    route: 'staffing/hiring',
    title: 'From an offer to day one.',
    copy: 'Compare offers, review a hiring decision and follow the work it creates. Hiring starts an onboarding journey for equipment, system access and orientation.',
    step: 'In Hiring, choose HIRE-1 to inspect a completed hire. Compare the two offer revisions on HIRE-2.',
    alt: 'Hiring dashboard with approved vacancies and a proposed position',
  },
  {
    id: 'sales',
    name: 'Sales',
    icon: TrendingUp,
    route: 'revenue/forecast',
    title: 'Follow a deal across teams.',
    copy: 'Track leads and opportunities, set targets and compare monthly forecasts. A saved snapshot shows how a handoff changed each seller’s pipeline.',
    step: 'Open Compare snapshot and look for “Before the warehouse rollout”. Check open and weighted amounts by seller.',
    alt: 'Monthly sales forecast and weighted pipeline by seller',
  },
  {
    id: 'finance',
    name: 'Finance',
    icon: Wallet,
    route: 'ledger?book=WEST',
    title: 'Trace a journal to the ledger.',
    copy: 'Check debits and credits, review a pending entry and follow a customer payment through to recognition. A second person reviews posting decisions.',
    step: 'In Harbor operations, inspect AP-101. Open Customer billing to compare invoice and payment activity.',
    alt: 'Harbor’s general ledger with a balanced trial balance',
  },
  {
    id: 'reports',
    name: 'Reports',
    icon: ChartNoAxesCombined,
    route: dock + '&view=reports',
    title: 'See what changed after sign-off.',
    copy: 'Open the tasks behind a monthly result. Save the reviewed list, compare it with current work and export a PowerPoint summary of the board and budget.',
    step: 'Open Reports, sign off the current result, then finish a task on Board. Return to compare the two lists.',
    alt: 'Team review showing completed tasks and the current monthly result',
  },
  {
    id: 'agent',
    name: 'Agent',
    icon: Sparkles,
    route: 'agent',
    title: 'Ask what needs attention.',
    copy: 'Find urgent work and review a proposed change before applying it. The Agent uses the current account’s permissions. Local commands work in every demo.',
    step: 'Ask “What should I work on today?” Then switch to demo.maya and ask “Review my transfer approvals”.',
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
    : 'Bring projects, documents, service, HR, sales and finance together in one open-source workspace. Try the Galactique demo without signing up.'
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
<a href="${demo}access">AI access</a>
<a class="github" href="${repo}">${icon(GitFork, 17)} GitHub ${icon(ArrowUpRight, 14)}</a>
</nav>
<div class="end"><a class="login" href="${demo}workspace">Sign in ${icon(ArrowUpRight, 16)}</a>
<button class="menu" aria-label="Menu" aria-expanded="false" aria-controls="nav">${icon(Menu, 23)}${icon(X, 23)}</button></div>
</div></header>
<main id="main">${body}</main>
<footer><div class="wrap foot">
<div>${brand}<p>Independent beta. Unaffiliated with ServiceNow.</p></div>
<div class="footlinks"><a href="https://github.com/galactique-org">Galactique Org</a>
<a href="${repo}/blob/main/LICENSE">MIT license</a>
<a href="${repo}/blob/main/CONTRIBUTING.md">Contribute</a>
<a href="${demo}">Open demo ${link}</a></div>
</div></footer>
</body></html>
`
}

const stats = [
  [UsersRound, Object.keys(betaHints).length, 'Demo roles'],
  [Boxes, base.length, 'Record types'],
  [Workflow, Object.keys(guides).length, 'Guided workflows'],
  [LayoutGrid, builtins.length, 'Built-in apps'],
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
    <p class="lead">Galactique is an open-source, AI-native workspace for your entire company. Bring projects, service requests, hiring, sales and finance together.</p>
    <div class="actions"><a class="primary" href="${demo}">Try the live demo ${link}</a><a class="secondary" href="/features.html">Explore all features ${arrow}</a></div>
    <p class="note">${icon(Check, 16)} No sign-up needed. Reload to reset your demo.</p>
  </div>
  <div class="visual">
    <img src="/stack.svg" alt="" width="660" height="540"/>
    ${tiles}
  </div>
</div>
</section>
<div class="numbers"><dl class="wrap stats">
${stats.map(([symbol, n, name]) => `<div><dt>${icon(symbol, 27)}${name}</dt><dd>${n}</dd></div>`).join('\n')}
</dl></div>
<section class="wrap section" id="tour">
  <p class="eyebrow">Product tour</p>
  <div class="sectionHead"><h2>Inside Galactique</h2>
    <a class="textLink" href="/features.html">See all features ${arrow}</a>
  </div>
  <p class="lead">You start as admin of Harbor, a fictional company. Choose <strong>Impersonate user</strong> to switch roles in the same tab.</p>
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
      <p class="step"><strong>Try it</strong> ${safe(t.step)}</p>
      <a class="textLink" href="${demo}#${safe(t.route)}">Open in demo ${link}</a>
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
    <p>Example screens show fictional work in progress. Each new demo starts from the same sample data.</p>
    <div class="pager"><button aria-label="Previous example" id="prev">${icon(ChevronLeft, 20)}</button><output id="progress"></output><button aria-label="Next example" id="next">${icon(ChevronRight, 20)}</button></div>
  </div>
  <dialog aria-label="Example screen"><button aria-label="Close preview">${icon(X, 21)}</button><div></div></dialog>
</section>
<section class="access" id="pricing">
  <div class="wrap section">
    <p class="eyebrow">Pricing &amp; access</p>
    <h2>Free software. <em>Hosting at cost.</em></h2>
    <p class="lead">Galactique Org’s nonprofit mission is to make enterprise software available to everyone. Run it yourself today or explore the free beta.</p>
    <div class="plans">
      <article>${icon(CodeXml, 26)}<h3>Self-host with MIT</h3>
      <p>Use and modify the source without a license fee. You control your data and pay your own infrastructure and AI costs.</p>
      <a href="${repo}" class="textLink">View on GitHub ${link}</a></article>
      <article>${icon(Layers, 26)}<h3>Hosted service</h3>
      <p>We plan to charge only what hosting and AI usage cost. In the free demo, try the monthly cost estimator with fictional expenses.</p>
      <a href="${demo}#specialists" class="textLink">Try Agent studio ${link}</a></article>
      <article>${icon(Sparkles, 26)}<h3>Live AI trial</h3>
      <p>The public demo uses local commands. We personally review requests for a separate employee account with <strong>5 live AI turns in total</strong>.</p>
      <a class="textLink" href="${demo}access">Request AI access ${link}</a></article>
    </div>
    <div class="caps"><strong>Shared beta limits</strong><p>All accounts share <strong>25 AI turns</strong> and <strong>75 provider requests</strong> per UTC month. A turn can make up to three requests. Failed attempts can count. Local commands stay available.</p></div>
  </div>
</section>
<div class="wrap finish"><div><h2>Try it with your team’s workflow.</h2><p>Use fictional data only. Your demo lives in one browser tab.</p></div><a class="primary" href="${demo}">Open the demo ${link}</a></div>`)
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
        <a href="${safe(productUrl(f))}"><span>${f.route === '/access' ? 'Request form' : f.edition === 'managed' ? 'Sign in required' : 'Open in demo'}</span>${safe(f.start)} ${link}</a>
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
<p class="lead">Find a task, then open it in Harbor. Use fictional data and switch roles in the same tab. Managed features require a signed-in workspace.</p>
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
