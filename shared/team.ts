import type { Budget, SheetRow } from './team-sheet.ts'
export type Revision = { author: string; date: string; text: string; file?: string }
export type Reply = { author: string; at: number; text: string }
export type Suggestion = Reply & { base: number; id: string }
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
  muted: boolean
  unread: number
  task?: Ticket
  decisionFor?: string
  startsOn?: string
  calendar?: string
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
