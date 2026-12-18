# Explore the Galactique beta

The [public beta](https://beta.galactique.org) contains Harbor, a fictional company with 31 roles and 460 records across 106 record types. No login is needed. Use synthetic data only. Each tab has a separate database. Reloading starts over.

## Test a rule with two roles

In a fresh build, choose **Impersonate user → demo.sam → Automations → Add a private HR task**. Choose **Test rule → Submit for review**. Return to admin in the same tab and open **Automations → Rules → Review**. Test the onboarding and offboarding cases. Only onboarding should add a task. Choose **Return to author** with a reason or activate it and create a journey. The [rule walkthrough](AUTOMATIONS.md) covers the results. Reloading removes demo rules.

## Try a personal mailbox

Choose **[Mail](https://beta.galactique.org/#mail)** as admin. Open “Morning dispatch notes” and choose **Reply**. Type “Meet at 11” and select **Simulate send**. Check the reply in Sent. Reloading resets this fictional mailbox. The [mail guide](MAIL.md) covers private connections on dedicated installations.

## Open two roles

Choose **Impersonate user** and select **demo.sam**. To switch roles, choose **Return to admin**, then impersonate **demo.james** in the same tab. Save your work before switching. The amber banner shows the current role.

1. In **demo.sam**, open **My requests → Unable to open the travel portal**. Read the question from the desk. Send the time and browser in a reply.
2. In **demo.james**, search for **INC1010173**. Check the reply and state change. Resolve the incident with a short explanation.
3. Switch back to **demo.sam**. Confirm the fix or reopen the incident. **USB display does not wake** is already resolved if you want to start with that decision.
4. As **admin**, review [All work](https://beta.galactique.org/#work), [Approvals](https://beta.galactique.org/#approvals), [Work insights](https://beta.galactique.org/#analysis) and [Company reviews](https://beta.galactique.org/#company). The original import left 35 approval requests. Each reviewer sees only eligible decisions.

Use the same tab for each step. The examples describe the initial state. Some offers, shifts and deadlines are time-sensitive.

## Work together in Team space

Open [Dock rollout](https://beta.galactique.org/#team?kind=channels&code=DOCK) as admin. Create a task from “Dock 4 pickup hours”, then open **Board**, start the work and complete it. Write a decision and check **Reports**. Choose **Sheets** to paste a table or **Pages** to format a handoff. Switch to **Mail & calendar** for the shared inbox and weekly schedule. In the same tab, try **demo.sam** as a guest and check that private work stays hidden. The [walkthrough](enterprise/TEAM.md) includes sample values, exports and retry steps.

To try the latest features in a fresh tab, choose a [workflow by outcome](WORKFLOWS.md#choose-a-workflow). The [decision walkthrough](WORKFLOWS.md#from-a-message-to-a-decision) uses a private discussion and a task. The [cost exercise](WORKFLOWS.md#try-ai-and-check-monthly-costs) uses fictional amounts and no live AI.

## Pick a workflow

Use the menu for each role. Opening a link in another tab starts a fresh demo.

| What to try | Who to open | Where to start |
| --- | --- | --- |
| Request to delivery | demo.morgan, demo.sam, demo.maya, demo.priya | See the laptop refresh Morgan ordered for Sam. Review a pending item in **Approvals**. Check the resulting task under **Request fulfillment**. |
| Incident and change review | demo.james, demo.priya, demo.maya | Follow [checkout delays](https://beta.galactique.org/#record/PRB1010168) to the [proposed change](https://beta.galactique.org/#record/CHG1010169). Check the maintenance window and backout plan. |
| Customer service | demo.cam, demo.avery, demo.nina | Reply to **Invitation link expired**. Compare the contact's queue with the account administrator's view. The latter also includes **Update our billing contact**. |
| Personal support | demo.jules, demo.nina | In **Proposed solutions**, accept or return [the home hub case](https://beta.galactique.org/#record/CS1010216). Open Support chat to read the rated conversation. |
| Sales to order | demo.ruth, demo.june, demo.cam | Ruth can review **Warehouse training**. Cam can review the separate [Support renewal quote](https://beta.galactique.org/#record/QTE1010220) under **Quotes**. June can turn an accepted quote into an order. |
| Sales forecast and transfer | demo.jordan, demo.june, demo.maya, demo.owen, admin | Compare the [forecast](https://beta.galactique.org/#revenue/forecast) with **Before the warehouse rollout**. Both managers can review [Transfers](https://beta.galactique.org/#staffing/moves). Admin applies the move. Editing the assigned work first can make the proposal stale. June also has a qualified lead for Harbor Supply. |
| Supplier to payment | demo.grace, demo.robin, demo.sasha, demo.zoe | Grace can acknowledge **Laptop stand** or invoice **Wireless keyboard**. Robin can receive orders. Sasha can match **ALP-PDX-1** and Zoe can independently review **ALP-DEC-104**. [Payment reconciliation](https://beta.galactique.org/#company?kind=payments&code=PAY-01) is simulated. |
| On-site service | demo.harper, demo.kai | Dispatch **Install a visitor kiosk**. As Kai, start travel for **Restore lobby display** or finish **Inspect meeting room audio** with parts and hours. |
| Devices | demo.sam, demo.ellis | Confirm the laptop under **My equipment**. As Ellis, filter [Equipment audit](https://beta.galactique.org/#equipment/audit) for **Missing** and investigate the field tablet. |
| Hiring and onboarding | demo.inez, demo.taylor, demo.maya, demo.noah | In [Hiring](https://beta.galactique.org/#staffing/hiring), compare the two **HIRE-2** offers before accepting. Taylor can inspect the completed **HIRE-1** hire and its three onboarding tasks. Noah has personal requests. Maya can approve **HIRE-4**. |
| Contractor conversion | demo.max, demo.maya, admin, demo.taylor | Open [LOGISTICS](https://beta.galactique.org/#company?kind=conversion&code=LOGISTICS). The manager reviews the conversion, admin records simulated access closure and People Ops completes the hire. Max and Inez intentionally have no current position. |
| Leave, shifts and expenses | demo.sam, demo.morgan, demo.jordan, demo.maya | Respond to the shift coverage offer as Morgan. Maya can decide leave, time corrections and submitted expenses. Jordan has a returned claim and a euro card charge to match. |
| Manufacturing and handoff | demo.ada, demo.sam | [DOCK-1](https://beta.galactique.org/#company?kind=production&code=DOCK-1) needs four more CLIP units for five good kits and one scrap. Use a new lot. Compare DOCK-2’s quarantine. Ada can also receive the authorized **CALL-1** callback. |
| Controller review | admin, demo.zoe | Open [Harbor operations](https://beta.galactique.org/#ledger?book=WEST) and inspect **AP-101**. Compare [billing](https://beta.galactique.org/#ledger?book=WEST&tab=billing) with [subscriptions](https://beta.galactique.org/#ledger?book=WEST&tab=subscriptions). NORTH and SOUTH each have a closed prior period for consolidation. |
| Risk and legal | demo.leo, demo.chris, demo.bea, demo.eli | Examine device enrollment, continuity exercise results and pending control reviews. Eli has separate legal intake and contract review work. |
| Portfolio and delivery | demo.alexis, demo.riley | Compare demand, goals and the saved [funding proposal](https://beta.galactique.org/#planning). Open the [Dock readiness playbook](https://beta.galactique.org/#app/dev-dock) to compare runs at different stages. |

For more examples, open [Workflow library](https://beta.galactique.org/#guides) or the [Company workspace](https://beta.galactique.org/#company). Company also has compensation, calibration, benefits, pay, projects, equipment, grants, partial receipts, admissions, campaigns, mail and channels. As admin, [Incident staging](https://beta.galactique.org/#studio/staging) has a verified snapshot with a pending simulated change. These copies stay separate from the active queue.

## Watch an AI example

As demo admin, choose [Watch AI demos](https://beta.galactique.org/#agent?replay=1) in the top bar. Choose **Office opening** and follow the prompt, lookups and proposed workflow. Laptop preparation and desk setup run in parallel. The final walkthrough depends on both. Nothing gets published. **Pause**, **Resume**, **Show answer** and **Replay** let you control playback. With reduced motion enabled, the complete answer appears immediately.

Select **Change risk** for a pending approval, **Licenses** for seat counts or **Customer reply** for an unsent draft. These are fixed examples from fictional Harbor data. Edits in your tab stay separate. If you are viewing another role, choose **Return to admin** first. Close with **Escape** to continue working.

The Agent uses local commands in this demo. See [company hosting](HOSTING.md) to request a separate installation.
