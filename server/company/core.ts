import { z } from 'zod'
import type { Field, Form, Row } from '../../shared/company.ts'
import { check } from '../platform.ts'
import type { Platform } from '../platform.ts'
import { isExternal } from '../../shared/participation.ts'
import { utcToday } from '../../shared/staffing.ts'
import { minor, monthCode, displayAmount } from '../../shared/ledger.ts'
export { check, utcToday }
export type Data = Record<string, string>
export type Context = {
  app: Platform
  code: string
  kind: string
  team?: boolean
  actor: string
  today: string
  reserve: (scope: string, key: string) => Promise<void>
}
type Option = string | [string, string]
export const f = (
  name: string,
  label: string,
  type: Field['type'] = 'text',
  initial?: string,
): Field => ({ name, label, type, initial })
export const optional = (field: Field): Field => ({ ...field, optional: true })
export const person = (name: string, label: string) => f(name, label, 'person')
export const date = (name: string, label: string, initial?: string) => f(name, label, 'date', initial)
export const month = (name: string, label: string, initial?: string) => f(name, label, 'month', initial)
export const integer = (name: string, label: string, initial?: string) =>
  f(name, label, 'integer', initial)
export const money = (name: string, label: string, initial?: string) => f(name, label, 'amount', initial)
export const ref = (name: string, label: string) => f(name, label, 'code')
export const select = (name: string, label: string, options: Option[]): Field => ({
  name,
  label,
  type: 'select',
  options: options.map((o) => (typeof o === 'string' ? [o, o] : o)),
})
export const row = (title: string, detail: string, tag?: string, file?: string): Row => ({
  title,
  detail,
  tag,
  file,
})
export const usd = (v: bigint | string) => '$' + displayAmount(v, 'USD')
export const cents = (v: string) => minor(v, 'USD')
export const positive = (n: string) => {
  const v = cents(n)
  check(v > 0n, 'Use an amount above zero')
  return v
}
export const qty = (s: string) => {
  const n = Number(s)
  check(Number.isSafeInteger(n) && n > 0, 'Use a positive whole number')
  return n
}
export const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
export const daysLater = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10)
export const prorate = (value: bigint, n: number, d: number) => {
  check(d > 0 && n >= 0, 'Invalid allocation period')
  return (value * BigInt(n) + BigInt(Math.floor(d / 2))) / BigInt(d)
}
export const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9_-]{0,47}$/)
export async function validate(app: Platform, fields: Field[], input: Data) {
  const result: Data = {}
  check(
    Object.keys(input).every((k) => fields.some((f) => f.name === k)),
    'Unexpected fields',
  )
  for (const field of fields) {
    const raw = input[field.name]?.trim() ?? ''
    if (!raw && field.optional) {
      result[field.name] = ''
      continue
    }
    const schema =
      field.type === 'date'
        ? z.iso.date().refine((d) => d >= '1900-01-01' && d <= '2199-12-31')
        : field.type === 'month'
          ? monthCode
          : field.type === 'amount'
            ? z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/)
            : field.type === 'signed'
              ? z.string().regex(/^-?\d{1,12}(?:\.\d{1,2})?$/)
              : field.type === 'integer'
                ? z.string().regex(/^\d{1,7}$/)
                : field.type === 'code'
                  ? codeSchema
                  : field.type === 'file'
                    ? z.base64().min(4).max(500000)
                    : z
                        .string()
                        .min(1)
                        .max(field.maxLength ?? (field.type === 'notes' ? 8000 : 180))
    const value = schema.safeParse(raw)
    check(value.success, 'Check ' + field.label)
    if (field.type === 'select')
      check(
        field.options?.some((o) => o[0] === raw),
        'Choose a current option for ' + field.label,
        409,
      )
    if (field.type === 'person') {
      const member = await app.member(raw)
      check(member && !isExternal(member), 'Choose an active internal account for ' + field.label)
    }
    result[field.name] = value.data
  }
  return result
}
export type Step = Form & { run: (v: Data) => void | Promise<void> }
export const act = (id: string, label: string, fields: Field[], run: Step['run']): Step => ({
  id,
  label,
  fields,
  run,
})
export type Panel = {
  title: string
  status: string
  facts: Record<string, string | number>
  rows: Row[]
  actions: Step[]
  team?: Omit<import('../../shared/team.ts').TeamView, 'version'>
}
export function panel(
  title: string,
  status: string,
  facts: Panel['facts'],
  rows: Row[],
  actions: (Step | false | undefined | null)[],
): Panel {
  return { title, status, facts, rows, actions: actions.filter((s): s is Step => !!s) }
}
export type Definition<T> = {
  key: string
  title: string
  section: string
  description: string
  canStart: (app: Platform) => boolean
  fields: (app: Platform) => Field[]
  create: (ctx: Context, v: Data) => T | Promise<T>
  members: (s: T) => string[]
  all?: (app: Platform) => boolean
  render: (ctx: Context, s: T) => Panel | undefined | Promise<Panel | undefined>
}
export function define<T>(spec: Definition<T>) {
  return {
    ...spec,
    members: (s: unknown) => spec.members(s as T),
    render: (ctx: Context, s: unknown) => spec.render(ctx, s as T),
  }
}
export const admin = (app: Platform) => app.user.role === 'admin'
export const independent = (actor: string, other: string) =>
  check(actor !== other, 'Choose a different reviewer', 403)
export async function worker(app: Platform, account: string) {
  const [row] = await app.q<{
    id: string
    account: string
    manager: string
    since: string
    seat: string
  }>(
    'SELECT w.id,w.account,w.seat,p.manager,h.effective AS since FROM galactique_workers w JOIN galactique_positions p ON p.code=w.seat JOIN galactique_postings h ON h.worker=w.id AND h.version=1 WHERE w.account=$1',
    [account],
  )
  check(row, 'Register an active worker first', 409)
  return row
}
export async function requireRecord(app: Platform, id: string, table: string) {
  const item = await app.require(id)
  check(item.table === table, 'Choose a ' + table + ' record')
  return item
}
