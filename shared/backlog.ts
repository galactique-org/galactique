import { parseSheet } from './company-import.ts'
export const template =
  'Key,Summary,Depends on,Page title,Page text\nDOCK-1,Confirm date,,Pickup times,Confirm local pickup before noon.\nDOCK-2,Update schedule,DOCK-1,,\n'
export function backlog(text: string) {
  if (text.length > 8000) throw Error('Split the CSV into files of at most 8,000 characters.')
  const { headers, rows } = parseSheet(text)
  if (headers.length !== 5 || headers.join(',') !== template.split('\n')[0])
    throw Error('Use the five columns in the sample, in order. Do not include other fields.')
  if (rows.length > 25) throw Error('Use up to 25 open tasks per file.')
  const keys = new Set<string>()
  const result = rows.map(([key, summary, parents, title, body], i) => {
    if (!/^[A-Z][A-Z0-9_-]{0,35}$/.test(key) || keys.has(key))
      throw Error('Row ' + (i + 1) + ' needs a unique uppercase issue key.')
    keys.add(key)
    if (
      !summary ||
      summary.length > 160 ||
      title.length > 180 ||
      /[\x00-\x1f]/.test(summary + title) ||
      body.includes('\0')
    )
      throw Error(key + ' needs a single-line summary of up to 160 characters and a valid page title.')
    if (!!title !== !!body) throw Error(key + ' needs both a page title and page text, or neither.')
    const requires = parents ? parents.split(/\s+/) : []
    if (new Set(requires).size !== requires.length) throw Error('Duplicate dependency on ' + key + '.')
    return { key, summary, requires, title, body }
  })
  const pending = new Set<string>(),
    seen = new Set<string>()
  function visit(key: string) {
    if (seen.has(key)) return
    const row = result.find((row) => row.key === key)
    if (!row) throw Error('Missing prerequisite ' + key + '. Include it in this file.')
    if (pending.has(key)) throw Error('Circular dependency at ' + key + '.')
    pending.add(key)
    row.requires.forEach(visit)
    pending.delete(key)
    seen.add(key)
  }
  result.forEach((r) => visit(r.key))
  return result
}
