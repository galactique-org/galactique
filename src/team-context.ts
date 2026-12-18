import { createContext, useContext, useState } from 'react'
import type { TeamView } from '../shared/team'
export type TeamSession = {
  team: TeamView
  drafts: Map<string, unknown>
  kind: string
  send: (action: string, values?: Record<string, string>) => Promise<boolean>
  fresh: () => Promise<TeamView>
  openPage: (id: string) => void
}
export const TeamContext = createContext<TeamSession>(null!)
export const useTeam = () => useContext(TeamContext)
export const localCode = (prefix = 'N') => prefix + crypto.randomUUID().slice(0, 8).toUpperCase()
export const tomorrow = (date: string, days: number) =>
  new Date(Date.parse(date) + 86400000 * days).toISOString().slice(0, 10)

// Drafts belong to a single open room and access level. Nothing goes into
// browser storage, which is shared across sessions on the same device.
export function useRoomDraft<T>(key: string, initial: T) {
  const { drafts } = useTeam()
  const [value, set] = useState<T>(() => (drafts.has(key) ? (drafts.get(key) as T) : initial))
  return [
    value,
    (next: T) => {
      if (next === undefined || next === '') drafts.delete(key)
      else drafts.set(key, next)
      set(next)
    },
  ] as const
}
