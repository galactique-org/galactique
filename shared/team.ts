import type { Budget, SheetRow } from './team-sheet.ts'
export type Revision = {
  author: string
  date: string
  text: string
  file?: string
  rich?: string
  at?: number
}
export type Reply = { author: string; at: number; text: string }
export type Suggestion = Reply & { base: number; id: string; rich?: string }
export type RSVP = 'Accepted' | 'Tentative' | 'Declined'
export type Invite = { name: string; response: RSVP }
export type Ticket = {
  backlog?: {
    key: string
    position: number
    page?: string
    prerequisites: { key: string; task: string; done: boolean }[]
    unavailable: number
    signature?: string
  }
  id: string
  title: string
  state: string
  version: number
  owner: string
  ended: number
}
export type WorkItem = {
  id: string
  title: string
  type: 'Message' | 'Mail' | 'Document' | 'Meeting'
  audience: 'Team' | 'Guests'
  history: Revision[]
  replies: Reply[]
  proposals: Suggestion[]
  reactions?: { name: string; symbol: string }[]
  muted: boolean
  unread: number
  task?: Ticket
  decisionFor?: string
  startsOn?: string
  calendar?: string
  meetingVersion?: number
  startTime?: string
  endTime?: string
  weeks?: number
  exceptions?: { occurrence: string; moved?: string }[]
  responses?: Invite[]
  folder?: string
  acknowledged?: boolean
  receipts?: { name: string; at: number }[]
}
export type Sprint = { name: string; start: string; end: string; tasks: string[] }
export type Review = Sprint & { at: number; done: string[]; carried: string[] }
export type Report = {
  month: string
  metric: string
  by: string
  at: number
  tasks: string[]
  hash: string
}
export type TeamView = {
  name: string
  code: string
  version: number
  role: string
  actor: string
  owner: string
  today: string
  items: WorkItem[]
  members?: { name: string; role: string }[]
  canPlan: boolean
  canEdit: boolean
  active?: Sprint
  reviews?: Review[]
  reports?: Report[]
  metric?: string
  worksheet?: { cells: Record<string, string>; version: number }
  budget?: Budget
  sheetVersion?: number
  schedule?: boolean
}
export type SheetRevision = { by: string; at: number; rows: SheetRow[] }
export function monthlyTasks(items: WorkItem[], month: string) {
  return items
    .flatMap(({ task }) =>
      task &&
      task.state === 'Completed' &&
      task.ended &&
      new Date(task.ended).toISOString().slice(0, 7) === month
        ? [task.id]
        : [],
    )
    .sort()
}
export function teamSummary(team: TeamView, sprint?: Sprint) {
  const scope = sprint ? new Set(sprint.tasks) : undefined
  const work = team.items.flatMap((i) => (i.task && (!scope || scope.has(i.task.id)) ? [i.task] : []))
  const done = work.filter((t) => t.state === 'Completed')
  const open = work.filter((t) => !t.ended)
  return { work, done, open, unassigned: open.filter((t) => !t.owner) }
}

export function occurrences(item: WorkItem) {
  return Array.from({ length: item.weeks || 1 }, (_, i) => {
    const original = new Date(Date.parse(item.startsOn || item.history[0].date) + i * 86400000 * 7)
      .toISOString()
      .slice(0, 10)
    const exception = item.exceptions?.find((e) => e.occurrence === original)
    return { item, original, date: exception ? exception.moved : original }
  })
}
