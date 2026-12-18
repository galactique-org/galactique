# Assess an incident migration

[Migration plan](MIGRATION.md) · [Workflow register](WORKFLOWS.md) · [Corrected example](incident-corrected.json)

The assessment compares one synthetic snapshot with the built-in incident model and a calendar you supply. It produces a list of blockers. It does not connect to a vendor, inspect the live directory, import data, change timers or approve a cutover.

For a separate exercise with journal bodies and file bytes, use [Staging and queue rehearsal](PRACTICE.md#rehearse-a-queue). That screen saves evidence in the workspace when you choose to stage a package.

## Five-minute walkthrough

1. Open the [rebuilt local demo](../../Galactique.html) in Chrome or Edge as Alex Morgan. Choose **Platform studio → Migration**. The general agent prompt **Assess an incident migration** opens a link to the same screen. The prompt uses local commands even if a provider is configured. Do not paste file contents into chat.
2. Choose **Review example**. Three incidents across two pages have eight findings. All thirteen field names are covered. Field coverage measures the structure of the snapshot, so a record can still have an invalid value.
3. Choose **Map choices**. Map `category · printer` to **Hardware** and `category · network` to **Network**. The two codes cover three rows. Five findings remain. Download the mappings, reset the choices and reload the saved file to confirm the same results.
4. Open **Service clocks**. For `case-102`, the source reports 60 minutes left and the review calculates 120. Friday contributed one working hour before the daylight-saving change. Monday was excluded and a Tuesday hold paused the clock from 10 to 11. Two hours of a four-hour budget were used. Resolve the discrepancy against the source before correcting anything.
5. In **Findings**, search for `case-103`. Its caller and parent cannot be resolved. One note lacks an audience and one attachment lacks verification. **Download report** preserves the issues and the next checks. Treat exported IDs and metadata as sensitive.
6. Choose **Start over → Choose snapshot** and open [incident-corrected.json](incident-corrected.json). In this synthetic version the source owner has confirmed the mappings, balance, caller, parent, note classification and attachment count. All local checks pass. The report still states `cutoverApproved: false`.

The review holds the uploaded file in browser memory. Starting over or leaving the screen clears the working state. Local downloads persist on disk. Loading a mapping file replaces the current choice maps for the same source. Reset restores the snapshot’s original choices. A mapping file does not contain the incident rows.

## Run the same checks without the UI

From the project root with dependencies installed, choose new output filenames for the following commands.

```sh
npm run --silent assess:incidents -- --example > sample-incidents.json
npm run --silent assess:incidents -- sample-incidents.json > findings.json
npm run --silent assess:incidents -- sample-incidents.json incident-mappings.json > revised.json
npm run --silent assess:incidents -- docs/enterprise/incident-corrected.json
```

The third command uses the mappings downloaded above. Exit code **0** means no local findings, **1** means a report with blockers and **2** means invalid input or an unreadable file. The second and third commands intentionally exit 1 for the walkthrough. Standard output contains the report or example. Error messages omit the path and file contents.

## Snapshot contract

Use this application's `galactique-incident-review-1` JSON envelope. Prepare the input before opening it. A raw API response or instance backup will not work. Start from **Download example** or the [fixture builder](../../shared/incident-example.ts). Keep to 4 MiB per UTF-8 JSON file. Use technical codes and fictional identifiers throughout.

| Input | Required shape and interpretation |
| --- | --- |
| `format` | `galactique-incident-review-1` |
| `manifest.source`, `manifest.asOf` | A stable instance code and a timestamp at the consistent source cutoff. All timestamps must include a UTC offset or Z. Use a different source code for each instance. |
| `expectedPages`, `expectedRows` | Independent source totals. Supply 1–20 numbered pages, 1–100 rows per page and at most 2,000 unique incidents. Missing or repeated pages, conflicting revisions, duplicate IDs and reused numbers block the review. |
| `fields` | Declare each exported incident field once. Supply the same columns on each row, using empty strings for optional blank values. Include custom fields so unsupported columns can be reported. Up to 80 keys, each starting with a lowercase letter and containing lowercase letters, digits or underscores. |
| `people` | Up to 5,000 explicit mappings with `source` and `account`. A caller or assignee must match one unambiguous mapping. Multiple source IDs pointing at one account require review. The tool cannot prove account existence or eligibility. |
| `choices` | Four code maps for `state`, `priority`, `category` and `assignment_group`. Use exact destination names from the UI. Priorities are strings 1–4. The UI checks observed codes and allows local changes. Unused mappings need separate review. |
| `automations` | Up to 250 rule identifiers. Every listed source rule remains a blocker for behavioral review. No scripts are accepted or executed. An empty list is an assertion by the preparer. |
| `calendar` | A time zone, integer local start and end hours, and holiday dates in YYYY-MM-DD form. One daytime shift Monday through Friday, with the end hour excluded. Use a separate review for each calendar. |
| `pages[]` | Each page contains a one-based `page` and a `result` array. Each entry has a string-valued `record` and the evidence objects below. |
| `record` | Required keys are `sys_id`, `sys_mod_count`, `number`, `short_description`, `caller_id`, `state`, `priority` and `opened_at`. Supported extensions are `description`, `assigned_to`, `category`, `assignment_group`, `parent_incident`, `hold_reason`, `resolved_at`, `closed_at` and `close_notes`. References use source IDs. Parent chains must resolve in this snapshot. |
| `journal` | Independent `total` and counts for `public` and `internal`. The two counts must sum to the total. Omit note text. |
| `attachments` | Independent `total` and `verified` counts. Omit binary payloads. Counts alone cannot prove audience, readability or checksum integrity. |
| `clock` | Positive whole `budgetMinutes`, signed `remainingMinutes` and up to 100 ordered, non-overlapping `holds` with `start` and `end`. Use a null final end only for an active hold. The review stops at resolution, cancellation or the snapshot cutoff. Opening must fall within the preceding 366 days. |

IDs, mapping codes and rule keys use 1–96 letters or digits with optional dots, underscores, colons or hyphens after the first character. Missing journal, attachment or clock evidence produces findings even when there is no reported activity. Supply explicit zero counts when known. Invalid structure stops parsing. The [validation code](../../shared/incident-review.ts) and [clock comparison](../../shared/incident-clock.ts) define the supported subset.

## Evidence boundaries

A report contains instance and record IDs, field names, choice codes, mapped destinations, calendar, clock balances, counts and action guidance. It omits incident titles, descriptions, individual directory mappings, note text and file bytes. It uses the supplied source counts and mappings. A wrong declaration can produce a misleading result. Always compare the input with independent source totals and review visibility, policy, history, integration behavior and rollback according to the [acceptance plan](MIGRATION.md).

This release compares a single consistent extract. It does not synchronize changes across runs or implement split shifts, multiple entitlements, changing service budgets, reopens with different clock policies or 24×7 schedules. Preserve those differences as migration blockers. The existing server still uses elapsed-time deadlines.

[Automated input and clock checks](../../tests/incident-review.test.ts) · [Browser walkthrough](../../tests/migration-browser.ts)
