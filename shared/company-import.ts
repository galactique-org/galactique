export type ImportRow = { code: string; values: Record<string, string> }
export type ImportReview = {
  signature?: string
  rows: { code: string; status: 'New' | 'Matched' | 'Blocked'; reason: string }[]
}
export function parseSheet(text: string) {
  const records: string[][] = []
  let fields: string[] = [],
    field = '',
    quoted = false,
    closed = false
  const input = text.replace(/^\uFEFF/, '')
  for (let i = 0; i <= input.length; i++) {
    const c = input[i] ?? '\n'
    if (quoted) {
      if (c !== '"') field += c
      else if (input[i + 1] === '"') {
        field += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (c === ',' || c === '\n' || c === '\r') {
      fields.push(field.trim())
      field = ''
      closed = false
      if (c !== ',') {
        if (fields.some(Boolean)) records.push(fields)
        fields = []
        if (c === '\r' && input[i + 1] === '\n') i++
      }
      if (fields.length > 100 || records.length > 101)
        throw Error('Use at most 100 data rows and 100 columns.')
    } else if (c === '"' && !field && !closed) quoted = true
    else if (c === '"' || closed) throw Error('Check quotation marks in the CSV.')
    else field += c
  }
  if (quoted) throw Error('Unclosed quoted value.')
  const [headers, ...rows] = records
  if (!headers || !rows.length) throw Error('Include a header and at least one data row.')
  if (
    headers.length > 100 ||
    headers.some((h) => !h || h.length > 180) ||
    new Set(headers).size !== headers.length
  )
    throw Error('Use distinct column names of up to 180 characters.')
  if (rows.some((r) => r.length !== headers.length))
    throw Error('Every row must match the number of columns in the header.')
  return { headers, rows }
}
