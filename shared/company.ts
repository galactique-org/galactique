export type Field = {
  name: string
  label: string
  type:
    | 'text'
    | 'date'
    | 'month'
    | 'integer'
    | 'amount'
    | 'notes'
    | 'person'
    | 'select'
    | 'file'
    | 'code'
    | 'signed'
  options?: [string, string][]
  maxLength?: number
  optional?: boolean
  initial?: string
}
export type Form = { id: string; label: string; fields: Field[] }
export type Row = { title: string; detail: string; tag?: string; file?: string; task?: string }
export type Summary = { code: string; title: string; status: string; version: number }
export type Detail = Summary & { facts: Record<string, string | number>; rows: Row[]; actions: Form[] }
export type Module = { key: string; section: string; title: string; description: string; start?: Form }
export type Workspace = { module: Module; items: Summary[]; detail?: Detail; more: boolean }
export type Inbox = {
  items: {
    kind: string
    module: string
    code: string
    title: string
    status: string
    step: string
    label: string
  }[]
  more: boolean
}
export type Command = {
  kind: string
  code: string
  action: string
  version: number
  token: string
  values: Record<string, string>
}
