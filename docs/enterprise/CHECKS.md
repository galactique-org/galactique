# What the beta checks

[Try Team space](https://beta.galactique.org/#team?kind=channels&code=DOCK) · [Walkthrough](TEAM.md) · [Remaining acceptance work](ROADMAP.md)

The beta uses fictional data. The checks below cover particular workflows and failure cases. A screen opening successfully does not prove every button, permission combination, file format or operational limit.

## Recurring workflow checks

The local build passed 434 Node tests and the browser suite. The homepage check covered 10 tour screens and 164 catalog entries at both widths. The navigation sweep covered 132 public destinations at both widths and 1,118 combinations of screens, roles and widths. In a separate offline check, a published rule survived closing the portable app. A fresh incident from the ordinary creation form routed to Security. After reopening the app again, the linked task was still available in Activity.

Follow [P13](../AUTOMATIONS.md) in one tab. Run `node --test tests/automations.test.ts tests/tools.test.ts` for rule validation, a simulated model, role checks in the managed HTTP handler, all six events, financial boundaries, transaction rollback and a database restart. Run `npm run demo` then `node tests/harbor.mjs` for [desktop and mobile interactions](../../tests/automations-browser.ts), including submission by an employee and return by an administrator. Run `node tests/harbor.mjs --coverage` separately for the navigation sweep. These tests use fictional data. Live provider quality and concurrent production workloads need separate acceptance.

## Personal mail checks

The local build with Mail passed 426 Node tests and the full browser suite. The homepage test checked 10 tour screens and 163 catalog entries at both widths. The navigation sweep covered 131 distinct public destinations at both widths, with 1,089 screen, account and width combinations overall. The standalone demo also completed a mobile reply with an attachment while network access was blocked.

[Mail](../MAIL.md) adds T10 after the initial review below. Run `node tests/mail-loopback.ts` with OpenSSL available in a disposable process to exercise the IMAP and SMTP clients against local TLS fixtures. Only that Node process trusts the temporary certificate. The [provider tests](../../tests/mail.test.ts) simulate Microsoft and Google. The [browser scenarios](../../tests/mail-browser.ts) exercise practice mode and a simulated managed connection. No test sends public mail.

After `npm run build`, run `node tests/mail-loopback.ts --browser` with Chrome installed. An employee signs in, recovers from a rejected domain, reads a message, sends a fictional receipt and disconnects. The test checks the sender, recipient, subject, text and attachment bytes in both the SMTP submission and the IMAP Sent copy.

## December 18 local review

The [workflow review](REVIEW.md) covers the redesigned discussion, shared mail, calendar, pages, worksheet and budget. The local Node suite passed 422 tests. The [homepage test](../../tests/home-browser.mjs) checked 10 tour screens and 162 catalog entries at 1,360 and 390 pixels. The [navigation sweep](../../tests/demo-coverage.mjs) now checks 130 distinct public catalog destinations at desktop and 375-pixel widths and checks for page overflow. It passed 1,060 screen, account and width combinations including the administrator and 31 demo accounts.

The [demo walkthrough](../../tests/team-browser.mjs) also checks sending with Enter, reactions, styled revisions, table paste, filling down, formula recovery, draft resumption, the mobile inbox, week slots, meeting edits and calendar downloads. [Two managed sessions](../../tests/team-shared.ts) exercise a stale worksheet save in addition to the offline page and access checks. A saved sheet survives discarding the competing draft. These results describe a local build. The table below records the earlier beta checks separately.

## Reproduce the checks

Use a fresh checkout with Node.js 24.12 or later, npm and Chrome. Run each command from the repository root.

```sh
npm ci
npm run docs
npm run portable
npm run demo
npm test
npm run test:home
node tests/harbor.mjs
node tests/harbor.mjs --coverage
npm run test:browser
npm run --silent rehearse:incidents -- --example
npm run --silent rehearse:company
npm run --silent rehearse:writers -- 2000
```

The two Harbor tests serve the built demo from disk in an isolated browser profile. The browser intercepts the initial request and blocks other requests. The suite uses local or simulated model responses. No vendor credentials or real customer data are needed.

| Exercise | Evidence from the December 17 beta work | What a failure means |
| --- | --- | --- |
| [Marketing pages](../../tests/home-browser.mjs) | Desktop and mobile navigation, tour previews, direct demo links, search and access filters in an isolated browser. | A marketing page or product destination no longer matches the guide. |
| [Navigation](../../tests/demo-coverage.mjs) | 762 screen and account combinations across admin and 31 demo accounts. Includes 106 model lists and all 18 Company workflows. | A visible link failed to render, an account transition failed, an in-app request failed or a page error occurred. This checks entry points only. |
| [Sandbox walkthrough](../../tests/team-browser.mjs) | Message to sprint to decision, page restore, Office file downloads and imports, CSV and JSON, report review, slide chart, ZIP, backlog replay, mail, calendar, guest visibility and narrow screens. | A tested action, file content or expected result changed. Check the named step in the walkthrough. |
| [Two authenticated sessions](../../tests/team-shared.ts) | Propagation of changes, offline draft, conflicting revisions, manual merge and revoked access. | An update failed to arrive, a stale draft could be lost or permissions did not refresh as expected. |
| [Concurrent replies](../../tests/team.test.ts) | Two delegates submitted 50 pairs of replies in a 250-message channel. After refreshing each conflict and replaying the accepted retry, all 100 distinct replies were present. The guest saw 63 shared posts and no internal replies. | Confirm that an outdated request is rejected, that reusing a receipt does not repeat the write and that the current role still governs reads. This runs against an in-memory database. |
| [Full browser suite](../../tests/browser.ts) | Separate scenarios cover the portable and managed apps, service requests, approvals, operations, publishing, recovery, migration, staffing, sales, finance and Company workflows. | Inspect the failing scenario and its test accounts before attempting a release. |
| [Incident history](../../scripts/rehearse-incidents.ts) | Three incidents, two relationships, three attachments, six denials and zero new operational events. | The synthetic history failed a mapping, access, file or timing check. |
| [Company restore](../../scripts/rehearse-company.ts) | 1,000 orders imported and retried. The restored and replayed copies matched the original 1,001 cases, 1,005 receipts, file hash and data checksum. | A restore changed the saved facts or replay duplicated work. |
| [Writer handoff](../../scripts/rehearse-writers.ts) | 2,000 incidents and 4,000 events. The source and target checksums matched after replay, switch and return. | A change did not survive the simulated switch or retry. Both sides of this rehearsal run in one database. |

Two additional local checks used independent tools. A workbook created with openpyxl returned an editable average formula and the expected $135.80 total after import, save and export. A document created with python-docx retained accents and Japanese text in its plain paragraph draft. These checks did not run Excel or Word itself.

The [scale exercise](../../scripts/scale.ts) also passed at 1,000 and 50,000 synthetic incidents. It checks workspace counts, first and last pages, lookup, metrics and versioned edits. Run it in a disposable checkout because it writes local timing results to `docs/measurements.json`. This is a single-process exercise.

## Estimate an installation’s cost

Open [Agent studio](https://beta.galactique.org/#specialists) as administrator and choose **Monthly costs**. The isolated demo has no external provider traffic. Use synthetic amounts to try the calculator. Enter 7.50 for hosting and 0.03 for storage and download the $7.53 estimate. No payment is taken.

On a server with a configured provider, choose a UTC month. Enter the actual hosting and storage amounts for that month. If storage is already included in hosting, enter zero for storage. Enter each model’s input, cached input and output prices per million tokens in USD. Download the JSON before leaving this view. Prices and expenses stay in the browser and reset on month changes.

- The meter counts provider request attempts from installation of this update. A multi-step answer can use more than one request. Local answers add no provider usage.
- A request starts with unknown usage. Counts returned by the provider replace that unknown even if the final answer is incomplete. A timeout, interrupted process or absent counts leave the attempt flagged. The total excludes those unknown costs.
- The estimate charges the regular input rate only on uncached input. It uses the cached rate on the remainder and the output rate on generated tokens. Rates can have six decimal places. The combined estimate is rounded once to six decimals for display.
- Aggregate counts stay in the installation after thread deletion. The separate **Token costs** view uses retained conversations from the last 30 days. Do not add these two views together.
- Check actual invoices for credits, tiered prices, taxes, storage, traffic and other fees. This calculator has no invoice feed, historical backfill, payment collection or per-customer allocation.

[Metering tests](../../tests/costs.test.ts) cover rounding, incomplete responses and failed requests. [Trial tests](../../tests/trials.test.ts) verify a sixth turn on a dedicated installation and the separate beta limits of five lifetime turns per account, 25 turns and 75 provider requests per UTC month, including concurrent reservations.

## What still needs independent evidence

Real migrations need customer-specific mappings, source counts, historical permissions, reconciled files, independent backups and a rehearsed return path. Mail delivery needs an isolated provider environment for retries, refusals and bounces. Verify proprietary Office layouts with representative files and applications. Perform production volume, accessibility and browser compatibility checks before relying on a workflow for customer data.
