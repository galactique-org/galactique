import { z } from 'zod'
import { hasDuty, isExternal } from './participation.ts'
import type { Person } from './model.ts'
export const hrAccess = (u: Person) =>
  !isExternal(u) && (u.role === 'admin' || (u.group === 'People Ops' && hasDuty(u, 'people_ops')))
export const utcToday = () => new Date(Date.now()).toISOString().slice(0, 10)
export type Position = { code: string; title: string; team: string; manager: string }
export type Worker = { id: string; account: string; seat: string; since: string; version: number }
export type Posting = {
  worker: string
  version: number
  seat: string
  effective: string
  recorded: number
  actor: string
}
export type WorkRef = { id: string; version: number; table: string; title: string }
export type Move = {
  id: string
  worker: string
  account: string
  origin: Position
  destination: Position
  effective: string
  author: string
  created: number
  successor: string
  version: number
  count: number
  status: 'Pending' | 'Applied' | 'Declined' | 'Canceled'
  approvals: { actor: string; at: number }[]
  items?: WorkRef[]
  decidedBy?: string
  decidedAt?: number
}
export type Allowance = { worker: string; year: number; days: number; holidays: string[] }
export type Absence = {
  id: string
  worker: string
  account: string
  start: string
  end: string
  days: number
  version: number
  status: 'Pending' | 'Approved' | 'Declined' | 'Canceled'
  created: number
  decidedBy?: string
  decidedAt?: number
  canceledAt?: number
}
export type Workforce = {
  positions: Position[]
  workers: Worker[]
  postings: Posting[]
  moves: Move[]
  allowances: Allowance[]
  requests: (Absence & { reviewable: boolean })[]
  today: string
}
export function leaveDays(start: string, end: string, holidays: string[]) {
  if (
    !z.iso.date().safeParse(start).success ||
    !z.iso.date().safeParse(end).success ||
    start.slice(0, 4) !== end.slice(0, 4)
  )
    return 0
  let count = 0
  const excluded = new Set(holidays)
  for (let at = Date.parse(start); at <= Date.parse(end); at += 86400000) {
    const date = new Date(at)
    if (![0, 6].includes(date.getUTCDay()) && !excluded.has(date.toISOString().slice(0, 10))) count++
  }
  return count
}
export function balance(allowance: Allowance, requests: Absence[]) {
  let reserved = 0,
    approved = 0
  for (const r of requests) {
    if (r.worker !== allowance.worker || Number(r.start.slice(0, 4)) !== allowance.year) continue
    if (r.status === 'Pending') reserved += r.days
    if (r.status === 'Approved') approved += r.days
  }
  return { approved, reserved, available: allowance.days - reserved - approved }
}
