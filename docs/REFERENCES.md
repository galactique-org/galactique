# How to verify a Galactique workflow

Use this guide to find the implementation, reproduce an example and identify the work that remains. Start with the decision someone needs to make. Choose a normal case and an exception that could change the decision.

## Follow a request through the project

| Question | What to inspect | What to try |
| --- | --- | --- |
| Can a requester see a restricted note? | [Participation rules](../shared/participation.ts) and [role tests](../tests/participants.test.ts) | Read the same case as a requester and a support worker. Compare the journal, files and search results. |
| When does a deadline move? | [Service clock](../shared/incident-clock.ts) and [calendar tests](../tests/service-calendar.test.ts) | Pause an incident before a holiday. Resume it in the next service window and verify the remaining time. |
| Will a transfer overwrite a newer change? | [Seller handoff](../tests/enterprise-transfer.test.ts) and [staffing decisions](../tests/staffing.test.ts) | Change one record after preparing the handoff. Confirm that the stale batch leaves the other records unchanged. |
| What happens to a duplicate submission? | [Team tests](../tests/team.test.ts) and [intake tests](../tests/connect.test.ts) | Retry the same action, then change the payload. Check the receipt and count the resulting records. |
| Can two editors recover after a disconnect? | [Shared page exercise](../tests/team-shared.ts) | Disconnect one editor, publish a revision from the other session, reconnect and merge. Revoke access and try reading the page again. |
| Can an administrator explain a monthly estimate? | [Usage tests](../tests/costs.test.ts) and [trial limits](../tests/trials.test.ts) | Compare recorded counts before and after conversation cleanup. Verify that requests with missing counts remain visible. |

## Record requirements and evidence

- The [workflow register](enterprise/WORKFLOWS.md) is the editable list of business outcomes. Each entry names a responsible role, describes current behavior and proposes an acceptance test, an Agent role and data to carry over. The evidence link points to a project file.
- The [offline explorer](enterprise/index.html) filters the register by business area, rollout wave and coverage. Select a pilot and export its CSV. Each customer decision starts blocked. The process owner records local proof and a rollback plan before sign-off.
- The [coverage ledger](COVERAGE.md) draws from the [record definitions](../shared/catalog.ts), [application packages](../shared/apps.ts), [guides](../shared/guides.ts), workflow register and [open acceptance checks](scope.ts). Change the inputs and regenerate the views as described in [Contributing](../CONTRIBUTING.md).
- The [verification guide](enterprise/CHECKS.md) lists reproducible checks with synthetic data. The [migration plan](enterprise/MIGRATION.md) explains what still requires independent evidence from the customer.

Earlier planning included external product research. The current register tracks Galactique’s own workflows and links to local evidence. Keep third-party license and attribution information in the [notices](THIRD_PARTY_NOTICES.txt).
