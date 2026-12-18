# Automations · P13

A service desk wants a follow-up task every time a critical incident opens. Set up the rule once in **Automations**. The workspace checks each new incident as it saves. Nobody needs to open Agent or send another prompt.

![Automations showing a description box, examples and an incident plan](enterprise/automation-builder.png)

## Try a rule in five minutes

Use fictional records in a fresh local build. In the public demo build, start as admin and stay in one tab. Reloading clears the demo. In the portable app, use Alex Morgan in a practice company. The portable workspace keeps its own browser data. In a signed-in installation, use a test workspace with an internal account and an administrator. Activation there affects everyone who creates matching work, including through the API.

1. Open **Automations → Build → Route critical incidents**. Read the event, the priority condition and the two actions. Or paste the following into **Describe your rule** and choose **Draft rule**.

   > When a critical incident is opened, route it to Infrastructure and create a task for Service Desk called "Check customer impact".

2. Type “Route it to Security instead” and choose **Revise draft**. Expand **Compare with previous draft**. Only the team receiving the incident should change. Use **Undo revision** if needed. **Edit details** lets you rename the rule, change a condition, add a task or post an internal notification. Choose **Show plan**.
3. Choose **Test rule**. Select **Critical incident** and check for Security and one Service Desk task. Select **Moderate incident** and check for **No action**. A preview by an employee shows expected effects. An administrator also exercises the rule on fictional records and rolls back the work. A test can leave gaps in record numbers.
4. As administrator choose **Activate rule**. To involve a second person, follow the review steps below. Until activation, new incidents are unaffected.
5. In **Rules**, choose **New incident** on the active rule. The form creates work when saved. Enter “Dock console offline” as the short description and check that priority is Critical. If you set Impact and Urgency, choose Enterprise and Immediate. Choose **Create record** and verify the assignment group is Security.
6. Close the record and open **Automations → Activity**. Open the source and the linked task. Confirm the title “Check customer impact”. Create another critical incident and verify that it has its own task. Try a moderate incident and confirm that this rule adds no task.

## Ask someone to review

- As an internal employee such as **demo.sam** in the public demo build, open **Automations → Add a private HR task**. Choose **Save draft** to keep it private. Test the rule, compare **New hire** with **Offboarding** and choose **Submit for review**. Administrators receive the rule without the private drafting conversation.
- Choose **Return to admin** in the same tab or sign in separately as the installation administrator. Open **Automations → Rules → Review**. Test the locked submission before activating it. To request a change, enter “Include the first-day checklist” under **Reason for returning** and choose **Return to author**.
- As the author, open the returned rule, edit the task title, retest and submit again. As administrator, reopen the submission and test it again. After activation choose **New journey**. Use Sam Taylor, Onboarding and “First day” as the description. Check for the three standard private tasks and the new one. Finish all four before closing the journey.
- Internal users can propose any supported rule. Publication, pause, version history and the workspace run list require an administrator. External portals have no access. An administrator can publish their own rule. Use a separate reviewer where your company requires it.

## Choose an event

Choose **Start with a form** on a new rule to see all six events. An incident rule can change the assignment group while keeping the existing owner. Every rule can add up to five linked tasks and an internal notification in the source record’s Activity. Use task titles suitable for the requester. Onboarding creates private People Ops tasks. Notifications stay in the workspace.

| Event | Try with fictional data | Check |
| --- | --- | --- |
| Incident opened | Create a critical incident and a moderate incident | Priority uses the saved inputs, including impact and urgency. Managed requesters cannot force staff-only priorities. |
| Incident resolved | Move a critical incident to In progress, then Resolved with the note “Network restored”. Reopen and resolve it again. | One linked follow-up for that incident and rule. |
| Onboarding started | Create an onboarding journey and an offboarding journey | Only onboarding gets the extra HR task. |
| Purchase order enters review | Choose **Check orders over $5,000**. Use two chairs at $2,500 each and then a second order at $2,501 each. Move both to Review. | Only the second order gets a task. Both still require approval. Revise the rule with “At least $5,000” to include equality in the next test. |
| Purchase order received | Have an eligible approver approve an order. Move the order to Received. | A follow-up starts at full receipt. Partial receipts do not qualify. |
| Invoice created | Add a Finance task for totals over $2,000. Create invoices for $2,000 and $2,001. | Only the second adds a task. Matching, approval and payment stay in their usual workflow. |

Financial conditions use USD. A task on a purchase or invoice does not prevent approval. Rules run on the listed record events. A later field edit alone does not replay a creation event. Existing Platform studio flows run first on ordinary record saves. An administrator’s test isolates the proposed rule and flags other active rules or flows to review.

## Change, stop or recover

Use **Rules → Open rule → Pause rule** to stop future runs. Work already created remains. Edit and test a rule, then choose **Activate new version**. While you edit, the previous active version still runs. Use **Version history → Load as draft** to review and republish an earlier version. Each publication receives a new version number.

A changed rule or conflicting route can block activation. Refresh the list, reopen the latest version and retest. Pause the competing rule or narrow the priority. If a save fails, the record and its follow-up changes roll back together. Check the record and Activity before retrying a request whose result is unknown. Paused periods are never backfilled. A published rule runs at most once per source record and event type, including after republishing. Activity shows the 80 latest successful runs, with the version and links to saved work.

## Drafting choices

Local drafting supports the examples, named teams, simple conditions, quoted task titles and internal notifications. Use a form when a sentence is unclear. In the general **Agent**, start with the incident example and choose **Review and test rule** to continue in Automations. You can also paste up to 4,000 characters from a procedure. Break procedures with several independent events into separate rules.

Where configured, select **Use OpenAI** to interpret less structured wording. The drafting request can include the supplied text, current draft, two recent drafting exchanges and supported events and actions. Omit sensitive data. The drafting model has no record lookup tools and cannot activate rules. Check every condition and action against the procedure. The public and portable builds use local commands. Active rules run without an AI connection.

This release does not run arbitrary scripts, send external messages, grant access, schedule timers or approve payments. See the [API, CLI and MCP reference](API.md#recurring-automations), [server tests](../tests/automations.test.ts) and [browser checks](../tests/automations-browser.ts).
