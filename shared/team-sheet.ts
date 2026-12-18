// Each row has a text label and three numeric cells. Only parse the arithmetic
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
  const saved = new Map<string, number>()
  const visiting = new Set<string>()
  function calculate(address: string): number {
    if (saved.has(address)) return saved.get(address)!
    const error = (detail: string): never => {
      throw Error(address + ' · ' + detail)
    }
    if (visiting.has(address)) error('Circular reference')
    const i = Number(address.slice(1)) - 1,
      j = address.charCodeAt(0) - 64
    if (!rows[i] || j < 1 || j > 3) error('Cell outside this sheet')
    const raw = rows[i][j].trim().toUpperCase()
    visiting.add(address)
    const limit = (v: number) => {
      if (!Number.isFinite(v) || Math.abs(v) > 1e10) error('Amount out of range')
      return v
    }
    const formula = raw.startsWith('=')
    if (!formula && !/^[+-]?\d{1,11}(?:\.\d{1,2})?$/.test(raw)) error('Enter a number or a formula')
    const expr = formula ? raw.slice(1) : raw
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
      if (/^[ABC][1-9]\d?$/.test(token)) return calculate(token) / 100
      if (token === 'SUM' || token === 'AVERAGE') {
        const range = tokens
          .slice(pos, pos + 5)
          .join('')
          .match(/^\(([ABC])([1-9]\d?):([ABC])([1-9]\d?)\)$/)
        if (!range || range[1] !== range[3] || +range[2] > +range[4])
          return error('Use a range such as SUM(A1:A3)')
        pos += 5
        let amount = 0
        for (let r = +range[2]; r <= +range[4]; r++) amount += calculate(range[1] + r)
        return amount / 100 / (token === 'SUM' ? 1 : +range[4] - +range[2] + 1)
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
    const cents = Math.sign(amount) * Math.round(Math.abs(amount) * 100 + 1e-8)
    saved.set(address, cents)
    visiting.delete(address)
    return cents
  }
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
