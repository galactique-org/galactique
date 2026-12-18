import type { Field } from './model.ts'

// Only exact labelled pairs on distinct lines are proposals. Never infer
// ownership, record references, workflow actions or free prose as assignments.
export function extractFields(text: string, fields: Field[], current: Record<string, string>) {
  const labels = new Map<string, { line: number; value: string }[]>()
  const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
  text.split(/\r?\n/).forEach((row, i) => {
    const match = row.match(/^\s*([^:=]{1,180})[:=](.*)$/)
    if (!match) return
    const k = key(match[1])
    labels.set(k, [...(labels.get(k) || []), { line: i + 1, value: match[2].trim() }])
  })
  return fields.flatMap((f) => {
    if (f.ref || f.type === 'reference' || current[f.label] || key(f.label) === 'assigned to') return []
    const found = labels.get(key(f.label))
    if (!found || found.length !== 1) return []
    const { line, value } = found[0]
    if (!value) return []
    const proposed = f.options ? f.options.find((s) => key(s) === key(value)) : value
    if (!proposed) return []
    if (
      ['money', 'number'].includes(f.type) &&
      (!/^-?\d+(?:\.\d+)?$/.test(proposed) || !Number.isFinite(Number(proposed)))
    )
      return []
    if (
      f.type === 'date' &&
      (!/^\d{4}-\d\d-\d\d$/.test(value) ||
        !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value)
    )
      return []
    if (!f.options && !['text', 'textarea', 'number', 'money', 'date'].includes(f.type)) return []
    return [{ label: f.label, line, proposed }]
  })
}
