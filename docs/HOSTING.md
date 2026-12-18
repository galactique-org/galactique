# Company hosting

[Try the public demo](https://beta.galactique.org/) · [Request an instance](https://beta.galactique.org/request) · [Self-host](DEPLOYMENT.md)

## P11 · From a request to your own workspace

1. On the homepage choose **Request an instance**. Enter a company name, work email, preferred address and a short description of the work. Leave out confidential information. Use 3–30 lowercase letters, numbers or single hyphens for the address, starting with a letter. System names are reserved.
2. Choose **Submit request**. A receipt does not reserve the name, create a user, send email or incur a charge. Repeated submissions for the same email and address get the same receipt. If rate limited, wait a minute. If the address is already assigned, agree on a different address and send a new request.
3. The hosting owner verifies your authority and costs with you independently. We keep pending requests for up to 30 days. A decline removes the queue entry. Approval retains the company and contact and clears the purpose. Backups may retain earlier data. The audit history records the requested address and decision.
4. After setup, your first administrator receives the exact HTTPS address and an individual administrator key through a private channel. Only enter the key on that company address. The new installation has its own database, credentials and backup set. There is no demo history or public role switcher.
5. In **Users → Add user**, create a named internal account and choose its role and permissions. Deliver that account’s key privately. Test in a separate browser session. Use **Users** to rotate keys or suspend staff. External identities and some recovery actions require the [installation operator](DEPLOYMENT.md#people-and-permissions).

There is no per-seat charge. Capacity depends on the server and workload. Hosting, backups, transfer and optional AI use incur costs. Local commands work by default. Live AI requires a separate provider setup and agreed cost controls. Company users do not share the beta provider or its five-turn allowance.

## Owner review and operations

Only the hosting owner can sign in to [Hosting administration](https://admin.galactique.org/). A customer administrator cannot see the queue. No request can run infrastructure commands. The private deployment worker is operated separately from the open-source app. Self-hosters can use [the installation guide](DEPLOYMENT.md) directly.

- **Requests** shows pending contacts. Verify the company, address, authority and costs independently. Choose **Review approval**, read the estimate and confirm, or choose **Decline**. Approval reserves the name and queues one deployment. A conflicting approval is refused. Refresh if the selection changed.
- **Instances** shows queue state and the last successful report. Refresh after the worker runs. Check the company address and successful HTTPS and backup checks before handing off the first key. Choose **Record key handoff** only after confirming receipt. Credentials never appear here.
- **Check health** refreshes the release, backup date and current UTC month’s AI totals. **Upgrade** queues a reviewed build after backup verification. **Test backup** restores a fresh backup to a disposable database. A failed job may have allocated resources. Inspect those before retrying. Recover a job older than an hour only after verifying that the worker has stopped.
- **Suspend** stops public access and application work. **Resume** restores access. **Archive** is available after suspension and tests a final backup while retaining the address. Neither suspension nor archival deletes data or stops all charges. Final export, retention and removal require separate operator action.
- **Costs** accepts reconciled monthly infrastructure and provider totals in USD. Recording a month again replaces that entry. Estimates and usage counters are separate from actual expenses. No invoice or payment is automatic. Compare with the [installation estimate](enterprise/CHECKS.md#estimate-an-installations-cost) and check missing provider counts.
- **Audit** shows the latest 100 operations. Sign out after review.

[Queue tests](../tests/hosting.test.ts) exercise permissions, retries and isolation. [Browser tests](../tests/hosting-browser.ts) use a disposable database. [AI tests](../tests/trials.test.ts) use a simulated provider.
