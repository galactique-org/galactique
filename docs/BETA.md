# Galactique beta

[Open the demo](https://beta.galactique.org/) · [Request an instance](https://beta.galactique.org/request) · [Company hosting](HOSTING.md)

**Try the live demo** opens an isolated tab immediately, without an account or key. Reload to start over. Old beta workspace bookmarks return to the anonymous demo. Company members sign in at their own company address.

**Request an instance** asks the hosting owner to review your company. After approval and setup, use the private passkey invitation delivered to your first administrator at your own company address. The demo never transfers records or users.

## Harbor demo accounts and data

The public demo starts as admin with a fresh copy of Harbor in memory. The build creates the company from fictional examples without importing a database or any credentials. Reloading or closing the tab discards changes. Each tab is independent. The browser runs the workflows and local Agent commands inside a sandbox. Use fictional data throughout.

### Impersonate a user

Choose **Impersonate user** and search for a team, task or account. Select **Return to admin** to resume your previous page. Try [a service desk handoff](BETA-DEMO.md) in the same tab. The demo has no account administration or external AI. For persistent team work, [request an instance](HOSTING.md).

## Agent on the beta

The public demo uses local Agent commands. As demo admin, choose [Watch AI demos](BETA-DEMO.md#watch-an-ai-example) for four recorded examples. Neither mode makes external AI requests or consumes an allowance.

The recordings use a fresh fictional Harbor seed. An AI assistant supplied the prompts and model responses in a development session using the Agent’s lookup and proposal validation tools. Only selected display text and preview details ship in the demo. Playback cannot send a reply, publish an app or modify a conversation. See the [recordings](../shared/agent-recordings.ts) and [browser checks](../tests/harbor.mjs).

Dedicated company instances have separate provider settings. The following limits apply only to internal testing with fictional data.

In internal testing, each account has five live AI turns in total. The whole beta has 25 turns and 75 provider requests per UTC calendar month, including administrators. A turn can use up to three provider requests, each limited to 48,000 bytes of request JSON and 1,200 output tokens. Reservations are made before provider use and failed attempts can count. These limits bound usage, not the exact cost. Local commands remain available. Impersonation is local-command only.

An AI request can include the prompt, account context, recent conversation and authorized records. Review proposals before applying them. An administrator can pause OpenAI in **Server & AI**.

## Review requests

Only the hosting owner can [review company requests](https://admin.galactique.org/). Complete [owner setup](HOSTING.md#owner-review-and-operations) on the trusted deployment system, then sign in with your email and passkey.

## Sign in

Use the [company sign-in instructions](HOSTING.md) at the address supplied by your administrator. The public demo has no sign-in step.

For internal testing, the hosting owner chooses **Internal testing** in the signed-in console and confirms their passkey separately. Only the owner can invite testers through **Users → Add user**. Verify the recipient before privately delivering the link. Older beta accounts need a new invitation from the owner through **Reset passkey**. A tester can have an administrator role without gaining permission to invite testers or access the hosting console. The internal banner identifies the persistent test database. Use fictional data only.

## Everyday workflows

The following tasks require a signed-in workspace and appropriate permissions. Account changes in internal testing require the hosting owner. Impersonation also works in the anonymous demo.

| Task | Where to go |
| --- | --- |
| Give someone access | Open **Users** or choose **My account → Manage users**. Use **Add user**, set the email, role and group, and deliver the single-use invitation privately. The link appears once and expires after 24 hours. |
| Try another role | Choose [Impersonate user](#impersonate-a-user) from **My account** or **Users**. Select **Return to admin** in the banner when done. |
| Review or change access | Search **Users** by name, role or group. Manage permissions, reset a passkey, suspend or reactivate an internal account. Your own account and server-managed identities are protected. |
| Investigate an account | In **Users → Account activity**, search by the person who acted or the account affected. Filter by action, page through older events or choose **Export filtered JSON** for up to 10,000 matching events. Protect the downloaded file as account history. |
| Check a role before saving | In **Users → Manage**, choose a role and responsibilities. Group restrictions identify private record types that need a different group. Approvers can see which record types they can review. The independence check still applies to each decision. |
| Hand off work | In **Users**, select the open record count under a name. Select records, choose an eligible assignee and click **Apply**. The list includes suspended accounts. In **Manage**, choose **Review and reassign** and then **Back to user** to keep pending edits. |
| End sessions on other devices | Choose **My account → End other sessions** and confirm. This browser stays signed in. Ask for a passkey reset if you lose control of a device. |
| Find a page or order a service | Press **⌘ K** or **Ctrl K**. Try “manage users” as an admin or “Laptop refresh” as an internal user. |
| Follow up on a request | Open **My requests**. Use **Copy link** on a record to share it with someone who already has permission. |
| Correct a duplicate | Open your pending catalog request or a new unassigned incident you reported. Choose **Withdraw request** and enter a reason. Pending items close with their parent. Work already approved or in progress needs desk review. |
| Triage tickets | Open **All work** and select **My group**, **Unassigned** or **Overdue**. Overdue shows open work. The **SLA breached** filter includes completed work. |
| Save a queue | Choose a requester, filters, layout and sort order. Save the view to favorites. Using an existing name offers **Replace saved view**. |
| Check a device | Staff can request a holder check from **Equipment audit**. The holder responds under **My equipment**. Staff can filter for **Missing** and record an investigation outcome. |
| Review a completed service | Internal requesters can rate a recent request or skip the survey under **Service feedback**. Staff see summaries for services they can work on. |

Changing access or suspending an account leaves its assignments in place. If the person is leaving, check for open records and transfer them to a colleague. **Unassign** returns eligible records to their group queue. For visits and work orders, choose a replacement. Assignments are saved separately from access changes. If a selected record changes, review the latest list and select again.
