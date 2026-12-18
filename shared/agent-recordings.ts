// Curated excerpts from Agent runs on a clean, fictional Harbor seed.
// Only scripts/harbor.ts imports the data. Keep tool payloads, executable plans,
// session identifiers and conversation history out of the public bundle.
type Step = { title: string; group: string }
export type Recording = {
  id: 'launch' | 'checkout' | 'licenses' | 'reply'
  title: string
  question: string
  lookups: number
  findings: { label: string; value: string; record?: string }[]
  answer: string
  workflow?: { parallel: [Step, Step]; final: Step }
  draft?: string
}

export const recordings: Recording[] = [
  {
    id: 'launch',
    title: 'Office opening',
    question:
      'Build a reusable workflow to open a new office. Have IT prepare laptops while Facilities sets up desks. Only then should Operations run a final walkthrough.',
    lookups: 5,
    findings: [
      {
        label: 'Workflows',
        value: '17 published apps',
      },
      {
        label: 'Tasks',
        value: 'Service Desk',
      },
      {
        label: 'Workplace requests',
        value: 'Operations',
      },
    ],
    answer:
      'Laptop preparation and desk setup can start together. The walkthrough stays blocked until both finish.\n\nI used Service Desk for laptops. Harbor has no Facilities group, so the desk request goes to Operations for coordination. Confirm that routing before publishing. Launching the workflow is a separate step.',
    workflow: {
      parallel: [
        {
          title: 'Prepare laptops',
          group: 'Service Desk',
        },
        {
          title: 'Set up desks',
          group: 'Operations',
        },
      ],
      final: {
        title: 'Run final walkthrough',
        group: 'Operations',
      },
    },
  },
  {
    id: 'checkout',
    title: 'Change risk',
    question: 'Why is checkout slowing down, and what should I check before approving the proposed fix?',
    lookups: 3,
    findings: [
      {
        label: 'Checkout problem',
        value: 'Hourly export delay',
        record: 'PRB1010168',
      },
      {
        label: 'Export change',
        value: 'High risk · Pending',
        record: 'CHG1010169',
      },
      {
        label: 'Service',
        value: 'Checkout API',
        record: 'CI1010004',
      },
    ],
    answer:
      'Checkout confirmations wait behind the hourly export. While the team works on the fix, ask customers to check order history before trying again.\n\nCHG1010169 would move the export outside peak hours. It’s marked high risk. Ask for the staging results, verify order counts at one site and confirm who can restore the previous configuration if pending orders don’t match.\n\nApproval would schedule the change. The decision is still yours.',
  },
  {
    id: 'licenses',
    title: 'Licenses',
    question:
      'Where might we be overpaying for software? Show the math and tell me what to verify before renewal.',
    lookups: 4,
    findings: [
      {
        label: 'Meeting rooms',
        value: '9 of 14 assigned',
        record: 'LIC1010208',
      },
      {
        label: 'Support desk',
        value: '67 of 80 assigned',
        record: 'LIC1010207',
      },
      {
        label: 'Design studio',
        value: '54 of 50 assigned',
        record: 'LIC1010206',
      },
    ],
    answer:
      'Across all three active licenses, 18 seats are unassigned. Support desk has 13 spare (80 purchased, 67 assigned). Meeting rooms has 5 spare (14 purchased, 9 assigned).\n\nDesign studio is 4 seats short. Keep that gap separate because these seats cover different products.\n\nCheck renewal minimums and upcoming hires with the license owner. The records don’t show how the price changes per seat, so a dollar savings estimate would be premature.',
  },
  {
    id: 'reply',
    title: 'Customer reply',
    question:
      'Find the expired invitation case and draft a customer reply that helps us investigate. Leave it for my review.',
    lookups: 2,
    findings: [
      {
        label: 'Invitation link expired',
        value: 'Awaiting customer',
        record: 'CS1010213',
      },
      {
        label: 'Northwind Labs',
        value: 'Active',
        record: 'ACC1010001',
      },
    ],
    answer:
      'I found one match, CS1010213 for Northwind Labs. Customer Care already asked which team and office need access. The case is still awaiting a reply.\n\nI drafted a follow-up that asks when the error appeared so the team can trace it without collecting the private link. Nothing has been sent.',
    draft:
      'Hi Cam, I’m sorry the Cloud Suite invitation expired before your delivery. Could you confirm the team and office that need access, and roughly when you saw the error? Please include your time zone and keep the invitation link private. That will help us check what happened and plan the next step.',
  },
]
