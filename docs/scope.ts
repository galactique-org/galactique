// Keep operational limits next to a repeatable Galactique check. The last
// column names the evidence a deployment still needs before relying on it.
export const acceptance = [
  [
    'Recurring automations',
    'Review and activate a rule, create qualifying records, verify the linked work and repeat a resolution without duplicating tasks.',
    'Replay representative procedures with concurrent writers and policy changes. Verify failures and recovery against expected outcomes.',
    'automations.test.ts',
  ],
  [
    'Personal mail',
    'A fictional provider exercises sign-in, inbox, reply and disconnect. A separate loopback check verifies IMAP and SMTP over TLS.',
    'Verify consent, folder mapping, delivery, retention and offboarding with the intended mail service.',
    'mail-browser.ts',
  ],
  [
    'Calendar handoff',
    'Review an event and download it from a scheduled record.',
    'Confirm the intended destination received one event and verify consent before a later update.',
    'workspace-browser.ts',
  ],
  [
    'Task reassignment',
    'The Agent suggests a colleague using open work counts. An operator reviews the transfer.',
    'Revoke the proposed assignee’s access between review and execution and recover the outstanding work.',
    'agent.test.ts',
  ],
  [
    'Developer workspace',
    'Start an expiring local workspace with synthetic records.',
    'Rehearse promotion to a separate installation with independent review and a rollback.',
    'isolation.test.ts',
  ],
  [
    'Operational changes',
    'Approve and reverse changes to a small batch of task assignments.',
    'Interrupt a multi-step change and reconcile each completed action before resuming.',
    'platform.test.ts',
  ],
  [
    'Field visits',
    'A technician can hold an edit offline while the tab stays open.',
    'Close the app during an outage and reconcile an assignment change on a physical device.',
    'product-browser.ts',
  ],
  [
    'Practice data',
    'A sandbox generates examples from limited incident and task counts.',
    'Verify access, masking, file isolation and expiry for every additional record family in a rehearsal.',
    'isolation.test.ts',
  ],
  [
    'Knowledge publication',
    'A reviewed article snapshot can change audience or withdraw entries.',
    'Propagate a source permission change and prove that every former reader loses access.',
    'platform.test.ts',
  ],
  [
    'Language preferences',
    'Save navigation language and regional date preferences.',
    'Run the same workflow across forms, exports and Agent replies in each supported language.',
    'agent-retry.ts',
  ],
  [
    'Account recovery',
    'An enrolled local user exchanges a recovery code for a new sign-in key.',
    'Exercise identity verification, recovery and lockout for each supported account type.',
    'managed-browser.ts',
  ],
  [
    'Protected content',
    'Recover a protected note and file and rotate their keys.',
    'Document coverage for ordinary fields, other attachments and backups. Rehearse a restore after rotation.',
    'workspace-browser.ts',
  ],
  [
    'Employment changes',
    'Synchronize a managed roster and end old sessions on an access change.',
    'Connect an authorized directory and reconcile join, move, departure and return with its source records.',
    'customer.test.ts',
  ],
  [
    'Portfolio access',
    'Separate installations isolate plans and linked records.',
    'Verify business-unit boundaries across lookups, reports and downloads within one installation.',
    'isolation.test.ts',
  ],
  [
    'Team collaboration',
    'Two signed-in editors can merge a page conflict and recover a worksheet draft after a competing save.',
    'Recover after a browser restart and test simultaneous changes with a representative team.',
    'team-shared.ts',
  ],
  [
    'Issue migration',
    'Preview open tasks, link pages and check prerequisite order before retrying a batch.',
    'Reconcile historical permissions, dependencies and completed work against an authorized export.',
    'team.test.ts',
  ],
  [
    'Usage accounting',
    'Count attempts and reported tokens even when a conversation is deleted.',
    'Reconcile missing responses and hosting expenses with actual invoices before billing.',
    'trials.test.ts',
  ],
] as const
