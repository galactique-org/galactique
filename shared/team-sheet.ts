// Budget rows have a label and three numeric cells. Only parse the arithmetic
// subset we support. No JavaScript, external references or dynamic functions.
export type SheetRow = [string, string, string, string]
export type Budget = { rows: SheetRow[]; cents: number[][]; total: number }
export function budget(value: unknown): Budget {
  if (
    !Array.isArray(value) ||
    value.length < 1 ||
    value.length > 40 ||
    !value.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 4 &&
        row.every((v) => typeof v === 'string' && v.length <= 100 && !/[\x00-\x1f]/.test(v)) &&
        row[0].trim(),
    )
  )
    throw Error('Use 1–40 named rows with three numeric cells each.')
  const rows: SheetRow[] = value
  const calculate = calculator(
    rows.length,
    'C',
    (address) => rows[+address.slice(1) - 1][address.charCodeAt(0) - 64],
    false,
  )
  const cents = rows.map((_, i) => ['A', 'B', 'C'].map((col) => calculate(col + (i + 1))))
  return { rows, cents, total: cents.reduce((n, row) => n + row[2], 0) }
}
export function budgetCSV(sheet: Budget) {
  return (
    [
      'Item,Units,Rate,Amount',
      ...sheet.rows.map(([label], i) => {
        // Avoid spreadsheet formula interpretation in user-controlled labels.
        const safe = /^\s*[=+@-]/.test(label) ? "'" + label : label
        return [
          '"' + safe.replaceAll('"', '""') + '"',
          ...sheet.cents[i].map((c) => (c / 100).toFixed(2)),
        ].join(',')
      }),
    ].join('\r\n') + '\r\n'
  )
}

export const columns = 'ABCDEFGHIJKL'
export const rowCount = 100
export type Cells = Record<string, string>
const currency = /^[+-]?\d{1,11}(?:\.\d{1,2})?$/
const numeric = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/
const isNumberCell = (input: string) => input.trim().startsWith('=') || numeric.test(input.trim())

export function worksheet(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error('Use cells from A1 through L100.')
  const cells: Cells = {}
  const results: Record<string, number> = {}
  for (const [ref, raw] of Object.entries(value)) {
    if (
      !/^[A-L](?:[1-9]\d?|100)$/.test(ref) ||
      typeof raw !== 'string' ||
      raw.length > 250 ||
      /[\x00-\x1f]/.test(raw)
    )
      throw Error('Use cells A1–L100 with up to 250 characters each.')
    if (raw) cells[ref] = raw
  }
  if (JSON.stringify(cells).length > 64000)
    throw Error('Reduce the worksheet to 64,000 characters before saving.')
  const calculate = calculator(rowCount, columns.at(-1)!, (ref) => cells[ref] || '', true)
  for (const [ref, raw] of Object.entries(cells))
    if (isNumberCell(raw)) results[ref] = calculate(ref) / 1000000
  return { cells, results }
}
export function worksheetCSV(cells: Cells) {
  const { results } = worksheet(cells)
  const refs = Object.keys(cells)
  const width = Math.max(1, ...refs.map((r) => columns.indexOf(r[0]) + 1))
  const height = Math.max(1, ...refs.map((r) => +r.slice(1)))
  return (
    Array.from({ length: height }, (_, i) =>
      Array.from(columns.slice(0, width), (c) => {
        const ref = c + (i + 1)
        if (ref in results) return String(results[ref])
        const raw = cells[ref] || ''
        return '"' + (/^\s*[=+@-]/.test(raw) ? "'" : '') + raw.replaceAll('"', '""') + '"'
      }).join(','),
    ).join('\r\n') + '\r\n'
  )
}
function calculator(
  height: number,
  lastColumn: string,
  read: (ref: string) => string,
  general: boolean,
) {
  const precision = general ? 1000000 : 100
  const saved = new Map<string, number>()
  const visiting = new Set<string>()
  let remaining = 200000
  const addressPattern = new RegExp('^[A-' + lastColumn + '][1-9][0-9]{0,2}$')
  const inside = (address: string) => addressPattern.test(address) && +address.slice(1) <= height
  function calculate(address: string): number {
    if (saved.has(address)) return saved.get(address)!
    const error = (detail: string): never => {
      throw Error(address + ' · ' + detail)
    }
    if (visiting.has(address)) error('Circular reference')
    if (!inside(address)) error('Cell outside this sheet')
    if (visiting.size > 160) error('Too many linked cells')
    const raw = read(address).trim().toUpperCase()
    if (!raw && general) return 0
    visiting.add(address)
    const limit = (v: number) => {
      if (!Number.isFinite(v) || Math.abs(v) > 1e10) error('Amount out of range')
      return v
    }
    const formula = raw.startsWith('=')
    if (!formula && !(general ? numeric : currency).test(raw)) error('Enter a number or a formula')
    const expr = formula ? raw.slice(1) : raw.replace(/^([+-]?)\./, '$10.')
    const tokens = expr.match(/[A-Z]+\d*|\d+(?:\.\d+)?|\S/g) || []
    let pos = 0
    const accept = (token: string) => (tokens[pos] === token ? (++pos, true) : false)
    function atom(): number {
      if (accept('-')) return -atom()
      if (accept('+')) return atom()
      if (accept('(')) {
        const result = sum()
        if (!accept(')')) error('Missing closing parenthesis')
        return result
      }
      const token = tokens[pos++] || ''
      if (/^[A-Z][1-9]\d{0,2}$/.test(token)) return calculate(token) / precision
      if (['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT'].includes(token)) {
        const range = tokens
          .slice(pos, pos + 5)
          .join('')
          .match(/^\(([A-Z])([1-9]\d{0,2}):([A-Z])([1-9]\d{0,2})\)$/)
        if (!range || range[1] > range[3] || +range[2] > +range[4])
          return error('Use a range such as SUM(A1:A3)')
        if (!inside(range[3] + range[4])) error('Cell outside this sheet')
        pos += 5
        const values: number[] = []
        for (let c = range[1].charCodeAt(0); c <= range[3].charCodeAt(0); c++) {
          for (let r = +range[2]; r <= +range[4]; r++) {
            if (--remaining < 0) error('Too many range references')
            const ref = String.fromCharCode(c) + r
            if (!general || isNumberCell(read(ref))) values.push(calculate(ref) / precision)
          }
        }
        if (token === 'COUNT') return values.length
        if (token === 'AVERAGE' && !values.length) error('No numbers to average')
        if (!values.length) return 0
        if (token === 'MIN') return Math.min(...values)
        if (token === 'MAX') return Math.max(...values)
        const amount = values.reduce((a, b) => a + b, 0)
        return amount / (token === 'AVERAGE' ? values.length : 1)
      }
      if (!/^\d+(?:\.\d+)?$/.test(token)) error('Unknown term')
      return limit(Number(token))
    }
    function product() {
      let n = atom()
      while (tokens[pos] === '*' || tokens[pos] === '/') {
        const op = tokens[pos++],
          b = atom()
        if (op === '/' && !b) error('Division by zero')
        n = limit(op === '*' ? n * b : n / b)
      }
      return n
    }
    function sum() {
      let n = product()
      while (tokens[pos] === '+' || tokens[pos] === '-') {
        const op = tokens[pos++],
          b = product()
        n = limit(op === '+' ? n + b : n - b)
      }
      return n
    }
    const amount = sum()
    if (pos !== tokens.length) error('Unexpected term')
    const rounded = Math.sign(amount) * Math.round(Math.abs(amount) * precision + 1e-8)
    if (!Number.isSafeInteger(rounded)) error('Amount out of range')
    saved.set(address, rounded)
    visiting.delete(address)
    return rounded
  }
  return calculate
}
