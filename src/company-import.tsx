import { useState } from 'react'
import { FileUp } from 'lucide-react'
import type { Module } from '../shared/company'
import type { ImportReview } from '../shared/company-import'
import { parseSheet } from '../shared/company-import'
import { download, useApp } from './common'
export function CompanyImport({ module }: { module: Module }) {
  const { save, busy, notify, user } = useApp()
  const [source, change] = useState('')
  const [sheet, load] = useState<ReturnType<typeof parseSheet>>()
  const [map, assign] = useState<number[]>([])
  const [report, show] = useState<ImportReview>()
  const [done, finish] = useState(false)
  const [reading, wait] = useState(false)
  if (!module.start || user.role !== 'admin') return null
  const fields = [{ name: '_code', label: 'Record code' }, ...module.start.fields]
  const sample = fields.map((f) => f.name).join(',') + '\r\n'
  const ignored = sheet?.headers.filter((_, i) => !map.includes(i))
  const mapped =
    map.length === fields.length && map.every((i) => i >= 0) && new Set(map).size === map.length
  function clear() {
    show(undefined)
    finish(false)
  }
  async function parse(file?: File) {
    clear()
    load(undefined)
    if (!file) return
    wait(true)
    try {
      if (file.size > 375000) throw Error('Choose a CSV file under 375 KB.')
      const data = parseSheet(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
      assign(
        fields.map((f) =>
          data.headers.findIndex((h) =>
            [f.name, f.label].some((s) => s.toLowerCase() === h.toLowerCase()),
          ),
        ),
      )
      load(data)
    } catch (e) {
      notify((e as Error).message, true)
    } finally {
      wait(false)
    }
  }
  async function submit(signature?: string) {
    if (!sheet || !mapped) return
    const rows = sheet.rows.map((r) => ({
      code: r[map[0]],
      values: Object.fromEntries(fields.slice(1).map((f, i) => [f.name, r[map[i + 1]]])),
    }))
    const response = await save(
      'company/import',
      { source, kind: module.key, rows, signature },
      signature ? 'Import complete' : '',
    )
    show(response || undefined)
    finish(!!response && !!signature)
  }
  return (
    <details className="card pad">
      <summary>
        <FileUp size={15} /> Import CSV
      </summary>
      <div className="stack">
        <p>
          Start up to 100 records. Choose a stable source code and map columns to the creation form.
          Retry with the same source to keep later edits. This import cannot apply decisions or overwrite
          records.
        </p>
        <div>
          <button
            className="btn"
            onClick={() => download(module.key + '-template.csv', sample, 'text/csv')}
          >
            Download CSV header
          </button>
        </div>
        <div className="formgrid">
          <label>
            Source code
            <input
              placeholder="Example LEGACY"
              value={source}
              maxLength={48}
              disabled={busy}
              onChange={(e) => {
                change(e.target.value)
                clear()
              }}
            />
          </label>
          <label>
            CSV file
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={reading || busy}
              onChange={(e) => parse(e.target.files?.[0])}
            />
          </label>
        </div>
        {sheet && (
          <>
            <h3>Map {sheet.rows.length} source rows</h3>
            <div className="formgrid">
              {fields.map((f, i) => (
                <label key={f.name}>
                  {f.label}
                  <select
                    aria-label={'Map ' + f.name}
                    disabled={busy}
                    value={map[i]}
                    onChange={(e) => {
                      assign(map.map((v, j) => (i === j ? Number(e.target.value) : v)))
                      clear()
                    }}
                  >
                    <option value={-1}>Choose column…</option>
                    {sheet.headers.map((h, j) => (
                      <option value={j} key={j}>
                        {h}
                      </option>
                    ))}
                  </select>
                  {map[i] >= 0 && <small>First value · {sheet.rows[0][map[i]] || 'Empty'}</small>}
                </label>
              ))}
            </div>
            {!mapped && <p>Choose a distinct source column for each field.</p>}
            {!!ignored?.length && <p>Excluded columns · {ignored.join(', ')}</p>}
            <div>
              <button
                className="btn"
                disabled={busy || !mapped || !source.trim()}
                onClick={() => submit()}
              >
                Preview import
              </button>
            </div>
            {report && (
              <>
                <h3>
                  {done ? 'Import complete' : report.signature ? 'Ready for review' : 'Import blocked'}
                </h3>
                <p>
                  {report.rows.filter((r) => r.status === 'New').length} new ·{' '}
                  {report.rows.filter((r) => r.status === 'Matched').length} matched ·{' '}
                  {report.rows.filter((r) => r.status === 'Blocked').length} blocked
                </p>
                {report.rows.map((r, i) => (
                  <div key={i} className="enterpriseLine">
                    {done ? (
                      <a href={'#company?kind=' + module.key + '&code=' + r.code}>{r.code}</a>
                    ) : (
                      <strong>
                        {i + 1} · {r.code || 'Missing code'}
                      </strong>
                    )}{' '}
                    · {done ? r.status : r.reason}
                  </div>
                ))}
                {!done && report.signature && (
                  <div>
                    <button
                      className="btn primary"
                      disabled={busy}
                      onClick={() => submit(report.signature)}
                    >
                      Confirm import
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </details>
  )
}
