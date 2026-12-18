# Galactique beta

[Open the demo](https://beta.galactique.org/) · [Request an instance](https://beta.galactique.org/request) · [Company hosting](HOSTING.md)

**Try the live demo** opens an isolated tab immediately, without an account or key. Reload to start over. If you landed on the sign-in page, choose **Open the public demo**.

**Request an instance** asks the hosting owner to review your company. After approval and setup, use the private passkey invitation delivered to your first administrator at your own company address. The demo never transfers records or users.

## Harbor demo accounts and data

The public demo starts as admin with a fresh copy of Harbor in memory. The build creates the company from fictional examples without importing a database or any credentials. Reloading or closing the tab discards changes. Each tab is independent. The browser runs the workflows and local Agent commands inside a sandbox. Use fictional data throughout.

### Impersonate a user

Choose **Impersonate user** and search for a team, task or account. Select **Return to admin** to resume your previous page. Try [a service desk handoff](BETA-DEMO.md) in the same tab. Account administration and external AI are available only in the separate authenticated workspace.

## Agent on the beta

Existing beta accounts can still [sign in](https://beta.galactique.org/workspace). Shared trial enrollment has closed. Old request links open the company form. Unresolved trial requests expire after 30 days and never become hosting requests.

In the shared workspace, each account has five live AI turns in total. The whole beta has 25 turns and 75 provider requests per UTC calendar month, including administrators. A turn can use up to three provider requests, each limited to 48,000 bytes of request JSON and 1,200 output tokens. Reservations are made before provider use and failed attempts can count. These limits bound usage, not the exact cost. Local commands remain available. Impersonation is local-command only.

An AI request can include the prompt, account context, recent conversation and authorized records. Review proposals before applying them. An administrator can pause OpenAI in [Server & AI](https://beta.galactique.org/workspace#studio/operations).

## Review requests

Only the hosting owner can [review company requests](https://admin.galactique.org/). Complete [owner setup](HOSTING.md#owner-review-and-operations) on the trusted deployment system, then sign in with your email and passkey.

## Sign in

Open your private invitation on the verified HTTPS host, enter your approved email and create a passkey. Existing users need an invitation before their first passkey sign-in. Use **Continue with passkey** on later visits. For lost access, ask your administrator to verify your identity and reset your passkey. Signed-in beta administrators can impersonate other users. Changes persist and the audit records both identities. Sign out when finished.

## Everyday workflows

| Task | Where to go |
| --- | --- |
| Give someone access | Open [Users](https://beta.galactique.org/workspace#users) or choose **My account → Manage users**. Use **Add user**, set the email, role and group, and deliver the single-use invitation privately. The link appears once and expires after 24 hours. |
| Try another role | Choose [Impersonate user](#impersonate-a-user) from **My account** or **Users**. Select **Return to admin** in the banner when done. |
| Review or change access | Search **Users** by name, role or group. Manage permissions, reset a passkey, suspend or reactivate an internal account. Your own account and server-managed identities are protected. |
| Investigate an account | In **Users → Account activity**, search by the person who acted or the account affected. Filter by action, page through older events or choose **Export filtered JSON** for up to 10,000 matching events. Protect the downloaded file as account history. |
| Check a role before saving | In **Users → Manage**, choose a role and responsibilities. Group restrictions identify private record types that need a different group. Approvers can see which record types they can review. The independence check still applies to each decision. |
| Hand off work | In [Users](https://beta.galactique.org/workspace#users), select the open record count under a name. Select records, choose an eligible assignee and click **Apply**. The list includes suspended accounts. In **Manage**, choose **Review and reassign** and then **Back to user** to keep pending edits. |
| End sessions on other devices | Choose **My account → End other sessions** and confirm. This browser stays signed in. Ask for a passkey reset if you lose control of a device. |
| Find a page or order a service | Press **⌘ K** or **Ctrl K**. Try “manage users” as an admin or “Laptop refresh” as an internal user. |
| Follow up on a request | Open [My requests](https://beta.galactique.org/workspace#requests). Use **Copy link** on a record to share it with someone who already has permission. |
| Correct a duplicate | Open your pending catalog request or a new unassigned incident you reported. Choose **Withdraw request** and enter a reason. Pending items close with their parent. Work already approved or in progress needs desk review. |
| Triage tickets | Open [All work](https://beta.galactique.org/workspace#work) and select **My group**, **Unassigned** or **Overdue**. Overdue shows open work. The **SLA breached** filter includes completed work. |
| Save a queue | Choose a requester, filters, layout and sort order. Save the view to favorites. Using an existing name offers **Replace saved view**. |
| Check a device | Staff can request a holder check from [Equipment audit](https://beta.galactique.org/workspace#equipment/audit). The holder responds under [My equipment](https://beta.galactique.org/workspace#equipment). Staff can filter for **Missing** and record an investigation outcome. |
| Review a completed service | Internal requesters can rate a recent request or skip the survey under [Service feedback](https://beta.galactique.org/workspace#feedback). Staff see summaries for services they can work on. |

Changing access or suspending an account leaves its assignments in place. If the person is leaving, check for open records and transfer them to a colleague. **Unassign** returns eligible records to their group queue. For visits and work orders, choose a replacement. Assignments are saved separately from access changes. If a selected record changes, review the latest list and select again.
