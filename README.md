# Galactique 0.5

Galactique is an open-source, AI-native platform for enterprise workflows. Start with a service request, route an approval and follow the work across teams.

[Galactique Org](https://github.com/galactique-org) has a nonprofit mission. We want companies to be able to run their everyday work on open-source software. Self-host Galactique under the [MIT license](LICENSE). Dedicated hosting is available by request at infrastructure and AI cost, without a per-seat fee.

[Project homepage](https://galactique.org) · [Try the public demo](https://beta.galactique.org/) · [Request an instance](https://beta.galactique.org/request) · [Hosting guide](docs/HOSTING.md)

The public demo opens immediately without a key. Start as admin, switch roles and try [workflows across teams](docs/WORKFLOWS.md) with local Agent commands. Reloading resets your tab.

For your company, request a dedicated address, server and database. After verification and setup, the first administrator receives a private setup link, creates a passkey and can invite internal users by role. Sign in at your own company address. Local commands work immediately. Live AI is optional and uses your installation’s provider configuration.

## Use your own mail server

**[Mail](docs/MAIL.md)** works with a company-run IMAP and SMTP service. A dedicated installation can also offer Gmail or Microsoft 365. Try the [practice mailbox](https://beta.galactique.org/#mail) with fictional data. Messages stay in the demo tab. **Team space → Mail & calendar** remains an internal team inbox.

## Try Team space

[Open Dock rollout](https://beta.galactique.org/#team?kind=channels&code=DOCK). Turn a message into a task, put it in a sprint, record a decision and open the result in a monthly report. Format a page, paste a table into Sheets or model shipping costs in Budget. In Mail & calendar, read the shared inbox or pick an hour on the weekly calendar. Follow the [Team space walkthrough](docs/enterprise/TEAM.md) to bring in a backlog, Word paragraphs, a single Excel budget or a plain text email. [See what was tested](docs/enterprise/CHECKS.md) and try the monthly cost estimate in Agent studio.

## Quick start

With Node.js 24.12 or newer and npm, run `npm ci` and `npm run portable`. Open the generated `Galactique.html` in Chrome or Edge for a persistent local workspace. To build the separate disposable Harbor demo, run `npm run demo` after the portable build. `node tests/harbor.mjs` exercises it in Chrome with the sandbox policy used by the public site.

**Explore the product** · [Search all features](https://galactique.org/features.html) · [Downloadable guide](docs/product/index.html) · [Browse tasks by team](docs/FEATURES.md)

**Release status** · The [Lightsail beta](https://beta.galactique.org) is available for synthetic data. See [sign-in and updates](docs/BETA.md) and [verification and open work](docs/STATUS.md) before using customer data.

[New workflows and role guide](docs/WORKFLOWS.md) · [Product participants](docs/PARTICIPATION.md) · [Lightsail deployment](docs/DEPLOYMENT.md) · [Agent and API](docs/API.md) · [Workflow review](docs/enterprise/REVIEW.md) · [Coverage ledger](docs/COVERAGE.md) · [Project evidence](docs/REFERENCES.md) · [Contributing](CONTRIBUTING.md)

**Enterprise roadmap** · [Automation across apps](docs/enterprise/ROADMAP.md#automation-across-apps) · [Collaboration, office tools and analytics](docs/enterprise/ROADMAP.md#available-in-team-space) · [Foundation assessment and proposed build order](docs/enterprise/README.md) · [Explore workflows and export a pilot scope](docs/enterprise/index.html) · [Migration and acceptance plan](docs/enterprise/MIGRATION.md). These are planning materials for future releases.

![Service availability, outage budget and investigation](docs/response.png)

## Try the new beta workflows

Try [turning a channel message into a task](docs/enterprise/COMPANY.md#turn-a-conversation-into-a-task) or follow the [demo walkthrough](docs/BETA-DEMO.md) for other handoffs.

Open [Company workspace](https://beta.galactique.org/#company) for the personal review queue, guided forms and CSV import preview. The [workflow guide](docs/enterprise/COMPANY.md) includes examples for equipment, payroll, partial receipts, programs and collaboration. The [workflow register](docs/enterprise/WORKFLOWS.md) links each outcome to current evidence and a proposed acceptance test. See the [coverage ledger](docs/COVERAGE.md#business-scope) for the current list. Customer sign-off remains open.

Open the generated `Galactique.html` in Chrome or Edge as Alex Morgan. Choose **Practice company → Open practice company**. [Follow the walkthrough](docs/enterprise/PRACTICE.md) to try hiring and onboarding, transfers, time and expense approvals, lead conversion, forecast comparison, billing, renewals and journal review. In Platform studio → Staging, rehearse moving incident updates between two isolated copies and switching back. The practice company uses a separate local database. In the public demo, open [People & leave](https://beta.galactique.org/#staffing), [Sales pipeline](https://beta.galactique.org/#revenue/forecast) or [General ledger](https://beta.galactique.org/#ledger) and switch to a role with access. The authenticated workspace keeps its existing records. The public demo starts from a fresh copy on each reload.

## Try this release

* Open [Automations](docs/AUTOMATIONS.md) in the local build. Describe an incident rule, test a critical and a moderate incident, then activate it as administrator. Create a new critical incident and check the routing and follow-up task. Future events run without another prompt or an AI provider.
* In the rebuilt [local demo](#quick-start), use Alex Morgan and ask **Assess an incident migration**, or open **Platform studio → Migration**. [Review the synthetic example](docs/enterprise/INCIDENT-REVIEW.md), correct its choice mappings and compare the source clocks without importing any records. Administrators can also open [Migration](https://beta.galactique.org/#studio/migration) and [Staging](https://beta.galactique.org/#studio/staging) on the beta. In the public demo, staged data disappears on reload. Use fictional data only.
* Ask the [Agent](https://beta.galactique.org/#agent) “what are my top priority work to do today”. An old conversation can retry the saved question. The local answer uses the signed-in account’s current assignments, review authority and requested replies.
* Try the [37 guided workflows](docs/WORKFLOWS.md#follow-a-guided-workflow), [task transfers and field visits](docs/WORKFLOWS.md#transfer-tasks-and-complete-field-work) and [one-hour sandbox](docs/WORKFLOWS.md#build-in-an-isolated-sandbox). Use fictional data throughout.
* Check [what still needs acceptance](docs/COVERAGE.md#open-acceptance-work) before relying on a capability.

## Start the server

**On Mac**, open [Start Galactique.command](Start%20Galactique.command) with Node.js 24.12 or newer and npm installed. The first launch may download dependencies. The launcher builds the app, checks the login Keychain for the Galactique credential, starts the local server and opens the browser. Keep Terminal open while using the server. Stop with Control-C. It stores records, application versions and conversations in an embedded PostgreSQL database in `.data/postgres`.

The launcher uses the macOS helper to access the generic password with service `com.galactique.openai` and account `responses`. Compilation requires Apple's command line developer tools. For a new installation with an OpenAI project key already copied, `sh scripts/keychain.sh store` saves it and verifies the item without displaying it. `sh scripts/keychain.sh check` checks availability. A different existing credential is left intact. Remove the key from your clipboard after saving it. The helper passes a key only through a server pipe. Keep the project and helper writable only by trusted users.

**On another development machine**, run the following.

```sh
npm ci
npm run build
npm start
```

Open [the local workspace](http://127.0.0.1:4310). For the development build, use `npm run dev`. The local server binds to the loopback interface. Leave the local demo on a trusted single-user computer. Its role switcher gives local users administrator access and the ability to trigger provider usage if configured. Use synthetic records.

**For a customer**, follow [the deployment guide](docs/DEPLOYMENT.md). The customer server uses Caddy, Node, a dedicated PostgreSQL 17 database, database-backed sessions, a provisioned directory and a separate migration process. OpenAI credentials are mounted on the application server. Each customer gets their own installation. The installation starts empty.

## Try the different roles

Switch accounts from the profile menu in the local demo. Search by person, team or responsibility. One person can work across multiple products and still request services for themselves. In a customer deployment the authenticated account and its assigned scope determine access.

| Demo account | Home | Try this |
| --- | --- | --- |
| Cameron Blake | [Customer support](docs/customer.png) | Answer a case, then open Quotes and review a renewal. Avery Stone oversees the account’s cases and cannot accept Cameron’s quote. |
| Jules Rivera | Personal support | Ask the agent for cases and choose Talk to a person. Switch to Nina Park in [Support chat](docs/chat.png) for pickup or routing. |
| Reese Patel | IT operations | Check [service health](docs/response.png), assign incidents on call and publish reviewed updates for linked customer cases. |
| Chris Baker | Risk and compliance | Compare an exercise against an approved continuity plan. Open the risk when a recovery target is missed. |
| Alexis Grant | Portfolio management | Review application costs, open a draft demand or compare [annual scenarios](docs/planning.png) for funding. |
| Morgan Ellis | Asset management | Ask the agent to review hardware warranties or license shortages. |
| Casey Wong | Sustainability | Open Operational reports to compare verified annual readings and see exclusions. |
| Grace Lee | [Supplier portal](docs/supplier.png) | Submit a received order to Sasha Ford in accounts payable or propose a company profile change for Robin Diaz in purchasing. |
| Harper Mills | Dispatch board | Assign a visit to Kai Martin. Open [Kai’s field view](docs/field.png) and ask the agent to start travel. |
| Morgan Lee | Delegate | Order a laptop for Sam Taylor or ask HR about Sam. The HR subject receives no automatic access. |
| Taylor Singh | [HR service center](docs/people.png) | Switch between confidential intake, Workplace services and personal Help center. |
| Sam Taylor | [Help center](docs/employee.png) | Request a laptop refresh. Review the model, cost and expected records, then apply. |
| James Wilson | [My desk](docs/desk.png) | Open the team queue. Choose a record, select Ask agent and assign the work to yourself. |
| Maya Chen | [Decision inbox](docs/reviews.png) | Ask for a briefing on pending approvals. Open a source record to make the decision. |
| Riley Park | [Developer workspace](docs/developer.png) | Build a site opening app with two parallel steps. Publish, then open the revision editor. |
| Alex Morgan | [Operations overview](docs/overview.png) | Publish a team specialist in [Agent studio](docs/studio.png), review usage or check a record in Access analyzer. |

The [public Agent](https://beta.galactique.org/#agent) runs local commands. [Watch four recorded AI demos](https://beta.galactique.org/#agent?replay=1) to see a workflow proposal, a change review, a license analysis and a draft reply. Playback uses fictional data and makes no provider requests. A dedicated installation can use its own provider credentials. Clear the OpenAI checkbox for local commands. To use the same model on a configured development machine, set `GALACTIQUE_OPENAI_MODEL=gpt-5.4-mini` when launching the local server. The model label indicates that a provider is configured. Verify live access by asking a read-only question. Local mode handles [priority questions, scoped reports and knowledge searches](docs/WORKFLOWS.md#start-with-the-work-that-needs-you), guided commands and record-number actions. Try “What should I work on today?” New conversations are private to the actor and permission scope. A proposal shows the supplied parameters and expected visible record changes. Review it carefully. Applying rechecks access and runs all steps in one transaction. Approval decisions belong on the record.

OpenAI mode sends the prompt, account, role, product duties, authorized delegations, portal type, purchasing privilege, recent conversation, selected record and authorized lookup results to the provider. It can incur charges. Review the [data controls](https://developers.openai.com/api/docs/guides/your-data) before enabling customer data. The adapter requests `store: false`. Server-side conversation history is stored separately. Local commands run without a provider call.

**Offline demo.** The generated `Galactique.html` runs in desktop Chrome or Edge using a separate IndexedDB database. Use one tab at a time. This standalone file has no access to server credentials or hosted data. Clearing site data removes its records. Galactique keeps the original storage and lock names so earlier demos can reopen their records when the browser origin is unchanged.

## Try these paths

1. **Employee onboarding.** Choose Employee onboarding in the sidebar. Start a playbook and name the run. Three work items open together. Complete the People Ops, equipment and workplace steps to unlock orientation. Open each work item from its run. The playbook can coordinate tasks without sending external messages or provisioning accounts.
2. **Build an application.** Under All applications, choose New application. Name it Site opening and add a purpose. Combine Incidents and Tasks in a view. Add two parallel steps and a third that waits for both. Publish, start a run and edit the application. Publishing v2 leaves the earlier run on v1. Load an older revision into the editor to republish it. Use the Model library to browse all 106 models. Use Platform studio only when new fields, models or automations are needed.
3. **Resolve a stock shortage.** Under Needs attention, find Replenish stock and create a purchase order. The draft uses the stockroom product and suggests enough units to exceed the reorder point by one. Verify the quantity, enter a unit price, send it to Review and approve it. Mark it Received and open the linked stockroom. Movements shows the receipt. Issue a unit with a reason to see the running balance.
4. **Respond to a slowdown.** In the Model library, open Service monitors and select Checkout latency. In Readings, record 950 ms followed by 135 ms. The first opens a critical event and incident. The second clears the event. The incident remains open for a person to resolve. Service recovery brings the related work together. Use the service map from Configuration items to explore dependencies.
5. **Request help.** In the demo, switch to Sam Taylor. Search the employee help center, order a laptop or report an issue. Check My requests and add a comment. Switch back to Alex Morgan, open the requested item in Approvals, approve it, and complete its generated fulfillment task. The item and parent request update automatically.
6. **Inspect the system.** Platform studio includes rules, decision tables, package import, delivery feeds and an audit log. Reports shows current counts and transition times from revisions. Command K or Ctrl K searches accessible work and applications.

![Employee help center](docs/employee.png)

## Optional local workspaces with sign-in

For a compiled local server, grant keys to names in the [fixture directory](shared/model.ts). Generate keys one at a time. The command prints each key once, saves its digest and replaces any existing grant for the same workspace and person. Restart the server to apply key changes.

```sh
npm run build
npm run access -- north "Alex Morgan"
npm run access -- north "Sam Taylor"
npm run access -- south "Alex Morgan"
GALACTIQUE_ACCESS_FILE=.data/access.json npm start
```

Open the local workspace and enter one key. Each configured workspace has a separate PostgreSQL schema, with its own records, sequences, files, app versions, movements and jobs. A key selects the workspace and role on the server. The demo user header is ignored. Browser sessions expire after eight hours or a restart. The account menu signs out. The key also works as an API bearer credential. Keep key material outside the project and never distribute the access file with the demo.

Configured workspaces start empty by default. To create a configured demo, set `GALACTIQUE_SEED=demo` on the first startup. Starting without `GALACTIQUE_ACCESS_FILE` opens the separate unprotected local demo in the default schema. It cannot select named workspaces through API parameters. The sign-in mode requires a compiled build. It uses a fixed roster and one database role, and still needs an identity provider, provisioning, policy review and stronger tenant controls before deployment.

## Design

An application is a versioned collection of views, dependencies and playbook steps. Publishing an app can reuse existing models without creating any tables.

| Boundary | Responsibility |
| --- | --- |
| [Agent](server/agent.ts) and [OpenAI adapter](server/openai.ts) | Scoped retrieval, preset commands, structured proposals, transactional previews and confirmation. |
| [Customer runtime](server/customer.ts) and [directory](server/directory.ts) | Server-side identity, database binding, operational checks, replay prevention and customer access. |
| [App definitions](shared/apps.ts) and [runtime](server/apps.ts) | Immutable package revisions and optional playbooks. Each run stores its original steps. A work assignment, continuation, reminder and revision commit in the same database transaction. |
| [Models](shared/catalog.ts) and [business rules](shared/business.ts) | Reusable typed fields, relationships, choices, approval milestones and business-specific validation. A model can appear in any number of applications. |
| [Commands](server/platform.ts) and [router](server/router.ts) | Validate changes, load affected records and related conflicts, enforce optimistic versions, execute rules, post receipts, emit events and save history. |
| [Storage](server/tables.ts) and [read model](server/read.ts) | Shared JSONB records with typed generated columns and indexes, full-text search, database-side permissions, pagination, grouped reporting and bounded graph traversal. Relational storage handles job execution, references, subscriptions, stock movements and monitor samples separately. |
| [Exceptions](server/attention.ts) | Product-specific checks, scoped to visible staff work. Linked follow-ups suppress repeats. Deferral applies to the team for one day or until a new source revision. |
| [Integrations](server/connect.ts) and [readings](server/signals.ts) | Idempotent inbound batches, durable outbound revision snapshots, expiring claims and manual replay. Latency measurements come from the operator or an API client. |
| [React workspace](src) | Outcome-based applications, employee help center, reports, application designer and platform administration. Views request pages and aggregates on demand. |
| [Runtime adapters](server/storage.ts) | PGlite runs PostgreSQL in WebAssembly on disk or in the browser. The server can use node-postgres with serializable transactions and bounded conflict retries. |

Legacy API names such as `/tables` and `Item.table` identify a model. There is no database table per application. Custom applications are declarative. Executable third-party plugins, Glide scripts, update sets and instance backups are outside the supported format.

## Local server settings

| Variable | Default | Behavior |
| --- | --- | --- |
| PORT | 4310 | Local HTTP port |
| GALACTIQUE_OPENAI_KEY_FILE | unset | Absolute path to a protected credential file. Takes precedence over environment and Keychain. |
| OPENAI_API_KEY | unset | Optional local process credential. Never use a Vite variable. |
| GALACTIQUE_OPENAI_KEYCHAIN | unset | Set to 1 to use the compiled Mac helper. The launcher enables this when the key is available. |
| GALACTIQUE_OPENAI_MODEL | gpt-5-mini | Responses model for the work agent |
| GALACTIQUE_DATABASE | .data/postgres | Embedded storage path, memory:// for disposable runs or a PostgreSQL URL. Use a dedicated database with DDL permissions. |
| GALACTIQUE_ACCESS_FILE | unset | Digest registry for named workspaces. Generated by npm run access. |
| GALACTIQUE_SEED | demo for default workspace, empty for named workspaces | Applies on first initialization only. |
| GALACTIQUE_MODEL_URL | unset | Optional loopback chat-completions endpoint. Staff explicitly invoke it on a record. The endpoint receives title, description, state, ID and visible fields. |
| GALACTIQUE_MODEL | local | Identifier for the optional local endpoint |

The separate record Assist tab uses a templated handoff summary and term matches. Local timers and breach checks run about once per minute while the runtime is open. Deadlines use elapsed hours with pauses on hold. The demo uses local scheduling inputs. The review queue evaluates date thresholds by UTC date.

## Keep the product guide current

Update [workflow documentation](CONTRIBUTING.md#document-every-feature) with every feature change. Edit [the task catalog](docs/product/catalog.ts) and [workflow register](docs/enterprise/WORKFLOWS.md) as needed. Review the [homepage tour](site/render.ts) for each change. Run `npm run docs` to regenerate and check the homepage, searchable feature guides, workflow explorer and coverage ledger. Preview the static site with `python3 -m http.server 8080 --bind 127.0.0.1 --directory site` at [localhost](http://127.0.0.1:8080/). The [coverage checks](tests/product-guide.test.ts) compare tasks with the register, built-in applications, guided forms, Team space and Company workflows. To refresh the illustrated PDF, edit [the overview](docs/product/brief.py) and run `python3 docs/product/brief.py` with ReportLab and the app dependencies installed.

## Verify and rebuild

```sh
npm test
npm run rehearse:company
npm run portable
npm run test:browser
npm run test:home
npm run scale
npm run docs
```

The browser runner uses installed Chrome. Set BROWSER_CHANNEL to another installed Playwright channel if needed. [Platform](tests/scenarios.ts), [product](tests/product-browser.ts) and [response scenarios](tests/response-browser.ts) can use local route fulfillment where sockets are disabled. The scale script creates disposable in-memory data and writes [measurements](docs/measurements.json). The inventory script reads the built-in models, guides and workflow requirements. See [verification notes](docs/STATUS.md) for the environment and exclusions.
