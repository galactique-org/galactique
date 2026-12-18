import type { Extract } from './incident-review.ts'

// Friday opens before the March clock change. Monday is a holiday and Tuesday has a one-hour hold.
export function incidentExample(): Extract {
  const base = {
    sys_id: 'case-101',
    sys_mod_count: '3',
    number: 'INC00101',
    short_description: 'Restore shared printing',
    state: '2',
    priority: '2',
    category: 'printer',
    caller_id: 'staff-1',
    assigned_to: 'staff-2',
    assignment_group: 'desk',
    parent_incident: '',
    opened_at: '2026-03-06T16:00:00-08:00',
    hold_reason: '',
  }
  const entry = {
    record: base,
    journal: { total: 2, public: 1, internal: 1 },
    attachments: { total: 1, verified: 1 },
    clock: {
      budgetMinutes: 240,
      remainingMinutes: 120,
      holds: [{ start: '2026-03-10T10:00:00-07:00', end: '2026-03-10T11:00:00-07:00' }],
    },
  }
  return {
    format: 'galactique-incident-review-1',
    manifest: {
      source: 'synthetic-west',
      asOf: '2026-03-10T11:00:00-07:00',
      expectedPages: 2,
      expectedRows: 3,
      fields: Object.keys(base),
      people: [
        { source: 'staff-1', account: 'caller' },
        { source: 'staff-2', account: 'analyst' },
      ],
      choices: {
        state: { '2': 'In progress' },
        priority: { '2': '2' },
        category: {},
        assignment_group: { desk: 'Service Desk' },
      },
      automations: [],
      calendar: { zone: 'America/Los_Angeles', startHour: 9, endHour: 17, holidays: ['2026-03-09'] },
    },
    pages: [
      {
        page: 1,
        result: [
          entry,
          {
            ...entry,
            record: {
              ...base,
              sys_id: 'case-102',
              number: 'INC00102',
              short_description: 'Review offline printer',
              parent_incident: 'case-101',
            },
            clock: { ...entry.clock, remainingMinutes: 60 },
          },
        ],
      },
      {
        page: 2,
        result: [
          {
            ...entry,
            record: {
              ...base,
              sys_id: 'case-103',
              number: 'INC00103',
              short_description: 'Test network connection',
              parent_incident: 'case-404',
              caller_id: 'staff-3',
              category: 'network',
            },
            journal: { total: 3, public: 1, internal: 1 },
            attachments: { total: 1, verified: 0 },
          },
        ],
      },
    ],
  }
}
