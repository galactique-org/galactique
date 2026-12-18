import { createContext, useContext } from 'react'
import type { TeamView } from '../shared/team'
export type TeamSession = {
  team: TeamView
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
