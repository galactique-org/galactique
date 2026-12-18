import { useEffect, useState } from 'react'
import { api, useApp, Select } from './common'
import type { Item } from '../shared/model'

export type Page = { rows: Item[]; total: number; next?: string }
export function useResource<T>(path: string, delay = 0) {
  const { counts, notify } = useApp()
  const [state, set] = useState<{ path: string; snapshot: typeof counts; data?: T; error?: string }>()
  useEffect(() => {
    if (!path) return
    let current = true
    const timer = setTimeout(
      () =>
        api(path)
          .then((data) => {
            if (current) set({ path, data, snapshot: counts })
          })
          .catch((e) => {
            if (current) {
              set({ path, error: e.message, snapshot: counts })
              notify(e.message, true)
            }
          }),
      delay,
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [path, counts, delay])
  // A save refreshes the workspace before this resource finishes fetching.
  // Keep the previous content visible, but identify it as stale to action forms.
  return state?.path === path
    ? { data: state.data, error: state.error, refreshing: state.snapshot !== counts }
    : undefined
}
export function useData<T>(path: string, delay = 0) {
  return useResource<T>(path, delay)?.data
}
export function useRows(params: Record<string, string>, delay = 0) {
  return useData<Page>(
    'query?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '')),
    delay,
  )
}
export async function exportRecords(params: Record<string, string>) {
  const output: Item[] = []
  const calendar = !!params.from
  let after = ''
  do {
    const p: Page = await api(
      'query?' +
        new URLSearchParams({
          ...params,
          limit: '250',
          after,
          ...(calendar ? { offset: String(output.length) } : {}),
        }),
    )
    output.push(...p.rows)
    if (calendar && output.length < p.total && p.rows.length) {
      after = ''
      continue
    }
    after = p.next || ''
    if (!after) break
  } while (true)
  return output
}
export function Lookup({
  table,
  value,
  onChange,
  placeholder,
  required,
  disabled,
  openOnly = false,
  exclude = [],
}: {
  table?: string
  value: string
  onChange: (v: string) => void
  placeholder: string
  required?: boolean
  disabled?: boolean
  openOnly?: boolean
  exclude?: string[]
}) {
  const [term, search] = useState('')
  const page = useRows(
    { table: table || '', q: term, status: openOnly ? 'open' : '', limit: '30' },
    term ? 120 : 0,
  )
  const choices = (page?.rows || [])
    .filter((r) => !exclude.includes(r.id))
    .map((a) => [a.id, a.id + ' · ' + a.title] as [string, string])
  if (value && !choices.some(([v]) => v === value)) choices.unshift([value, value])
  return (
    <div className="lookup">
      {!disabled && (term || Number(page?.total) > 30) && (
        <input
          type="search"
          placeholder="Find by title or ID…"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <Select
        value={value}
        options={choices}
        placeholder={placeholder}
        onChange={onChange}
        disabled={disabled}
        required={required}
      />
    </div>
  )
}
