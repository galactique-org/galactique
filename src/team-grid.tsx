import { memo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { ArrowDownToLine, Download, Redo2, Undo2, Upload } from 'lucide-react'
import { budget, budgetCSV, worksheet, worksheetCSV, columns, rowCount } from '../shared/team-sheet'
import type { Budget, Cells, SheetRow } from '../shared/team-sheet'
import { parseSheet } from '../shared/company-import'
import { useTeam, useRoomDraft } from './team-context'
import { CostChart } from './team-work'
import { readWorkbook } from './team-import'
import { workbook } from './team-office'
import { download, useApp } from './common'

const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const labels = ['Item ', 'A', 'B', 'C']
const headings = ['Item', 'A · Units', 'B · Rate', 'C · Amount']
type Point = { x: number; y: number }
type Draft = { cells: Cells; base: number; note?: string }
const toCells = (rows: SheetRow[]) =>
  Object.fromEntries(rows.flatMap((row, i) => row.map((input, j) => [labels[j] + (i + 1), input])))
function draftRows(cells: Cells) {
  const count = Math.max(0, ...Object.keys(cells).map((k) => +k.replace(/\D/g, '')))
  return Array.from({ length: count }, (_, i) => labels.map((c) => cells[c + (i + 1)] || ''))
}
function toRows(cells: Cells): SheetRow[] {
  const rows: SheetRow[] = []
  for (let n = 40; n; n--) {
    const values = labels.map((c) => cells[c + n] || '') as SheetRow
    if (!values.some(Boolean) && !rows.length) continue
    if (!values[0].trim()) throw Error('Name item ' + n + ' or clear the unused rows below it.')
    rows.unshift(values)
  }
  return rows
}
function recalculate(cells: Cells, general: boolean) {
  const results: Record<string, number> = {}
  let sheet: Budget | undefined
  let issue = ''
  try {
    if (general) Object.assign(results, worksheet(cells).results)
    else {
      const rows = toRows(cells)
      if (rows.length) {
        sheet = budget(rows)
        sheet.cents.forEach((r, i) => r.forEach((v, j) => (results[columns[j] + (i + 1)] = v / 100)))
        if (JSON.stringify(rows).length > 8000)
          throw Error('Reduce this budget to 8,000 characters before saving.')
      }
    }
  } catch (e) {
    issue = (e as Error).message
  }
  return { sheet, issue, results }
}
function copyDown(input: string, delta: number) {
  return input.trim().startsWith('=')
    ? input.replace(/\b([a-l])(\d+)\b/gi, (_, column, n) => column + (+n + delta))
    : input
}

export function SheetView({ general }: { general: boolean }) {
  const { team, send, fresh } = useTeam()
  const { notify } = useApp()
  const version = (general ? team.worksheet?.version : team.sheetVersion) || 0
  const [draft, set] = useRoomDraft<Draft | undefined>(general ? 'grid' : 'budget', undefined)
  const cells =
    draft?.cells || (general ? team.worksheet?.cells : team.budget && toCells(team.budget.rows)) || {}
  const { sheet, issue, results } = recalculate(cells, general)
  const stale = !!draft && draft.base !== version
  const [loading, load] = useState(false)
  const locked = !team.canEdit || loading
  const undo = useRef<(Draft | undefined)[]>([])
  const redo = useRef<(Draft | undefined)[]>([])
  const lastEdit = useRef('')
  function reset() {
    set(undefined)
    undo.current = []
    redo.current = []
    lastEdit.current = ''
  }
  function update(next: Cells, typing = '', note?: string) {
    if (!typing || lastEdit.current !== typing) {
      undo.current = [...undo.current.slice(-49), draft]
    }
    lastEdit.current = typing
    redo.current = []
    set({ cells: next, base: draft?.base ?? version, note })
  }
  function history(back: boolean) {
    const [from, to] = back ? [undo.current, redo.current] : [redo.current, undo.current]
    if (!from.length || locked) return
    to.push(draft)
    lastEdit.current = ''
    set(from.pop())
  }
  const names = general ? [...columns] : labels
  const height = general ? rowCount : 40
  const width = names.length
  const max = general ? 250 : 100
  const addr = ({ x, y }: Point) => names[x] + (y + 1)
  const table = useRef<HTMLTableElement>(null)
  const [cursor, focus] = useState({ x: 0, y: 0 })
  const [anchor, pin] = useState(cursor)
  const active = addr(cursor)
  const left = Math.min(cursor.x, anchor.x),
    top = Math.min(cursor.y, anchor.y),
    right = Math.max(cursor.x, anchor.x),
    bottom = Math.max(cursor.y, anchor.y)
  const range = left !== right || top !== bottom
  function select(p: Point, extend = false) {
    lastEdit.current = ''
    focus(p)
    if (!extend) pin(p)
  }
  const move = (x: number, y: number, extend = false) => {
    const input = table.current?.querySelector<HTMLInputElement>('[data-pos="' + x + '-' + y + '"]')
    if (!input) return
    input.focus()
    input.select()
    select({ x, y }, extend)
  }
  function put(x: number, y: number, block: string[][], typing = false) {
    if (locked) return
    if (
      y + block.length > height ||
      block.some(
        (row) => x + row.length > width || row.some((v) => v.length > max || /[\x00-\x1f]/.test(v)),
      )
    ) {
      notify('Selection exceeds the grid or ' + max + ' characters per cell. Nothing changed.', true)
      return
    }
    const next = { ...cells }
    block.forEach((row, i) => {
      const n = y + i + 1
      if (!general && row.some(Boolean) && !labels.some((c) => next[c + n])) {
        Object.assign(next, {
          ['Item ' + n]: 'Item ' + n,
          ['A' + n]: '1',
          ['B' + n]: '0',
          ['C' + n]: '=A' + n + '*B' + n,
        })
      }
      row.forEach((v, j) => {
        const key = names[x + j] + n
        if (v) next[key] = v
        else delete next[key]
      })
    })
    update(next, typing ? names[x] + (y + 1) : '')
  }
  const block = (fn: (x: number, y: number) => string) =>
    Array.from({ length: bottom - top + 1 }, (_, i) =>
      Array.from({ length: right - left + 1 }, (_, j) => fn(left + j, top + i)),
    )
  const fill = () =>
    put(
      left,
      top,
      block((x, y) => copyDown(cells[names[x] + (top + 1)] || '', y - top)),
    )
  function keys(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return
    const { x, y } = cursor
    const key = e.key.toLowerCase()
    const mod = e.ctrlKey || e.metaKey
    if (mod && ['z', 'y', 'd', 's'].includes(key)) {
      e.preventDefault()
      if (key === 's') {
        if (canSave) void save()
      } else if (key === 'd') {
        if (bottom > top) fill()
      } else history(key === 'z' && !e.shiftKey)
      return
    }
    if (range && (key === 'delete' || key === 'backspace')) {
      e.preventDefault()
      put(
        left,
        top,
        block(() => ''),
      )
      return
    }
    const delta = e.shiftKey ? -1 : 1
    if (
      key === 'tab' &&
      ((x === width - 1 && y === height - 1 && delta === 1) || (!x && !y && delta === -1))
    )
      return
    const direction: Record<string, number[]> = {
      arrowdown: [0, 1],
      arrowup: [0, -1],
      arrowleft: [-1, 0],
      arrowright: [1, 0],
      enter: [0, delta],
      tab: [delta, 0],
    }
    if (!Object.hasOwn(direction, key) || mod || e.altKey) return
    if (lastEdit.current === active && ['arrowleft', 'arrowright'].includes(key)) return
    e.preventDefault()
    let nx = x + direction[key][0],
      ny = y + direction[key][1]
    if (key === 'tab' && (nx < 0 || nx === width)) {
      nx = nx < 0 ? width - 1 : 0
      ny += delta
    }
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) return
    const extend = e.shiftKey && key.startsWith('arrow')
    const origin = anchor
    move(nx, ny, extend)
    if (extend) pin(origin)
  }
  const canSave = !!draft && !locked && !stale && !issue && (general || !!sheet)
  async function save() {
    if (!canSave) return
    load(true)
    const base = String(version)
    if (
      await send(
        general ? 'worksheet' : 'sheet',
        general ? { cells: JSON.stringify(cells), base } : { rows: JSON.stringify(sheet!.rows), base },
      )
    )
      reset()
    load(false)
  }
  async function exportSheet(format: 'xlsx' | 'csv' | 'json') {
    try {
      const view = await fresh()
      if (general) {
        if (!view.worksheet || view.worksheet.version !== version)
          throw Error('Refresh the worksheet before exporting.')
        download(
          view.code + '-worksheet.' + format,
          format === 'json'
            ? JSON.stringify(view.worksheet.cells, null, 2)
            : worksheetCSV(view.worksheet.cells),
          format === 'json' ? 'application/json' : 'text/csv',
        )
        return
      }
      if (!view.budget || view.sheetVersion !== version)
        throw Error('Refresh the budget before exporting.')
      if (format === 'xlsx')
        download(
          view.code + '.xlsx',
          new Uint8Array(await workbook(view.budget)),
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
      else
        download(
          view.code + '.' + format,
          format === 'csv' ? budgetCSV(view.budget) : JSON.stringify(view.budget.rows, null, 2),
          format === 'csv' ? 'text/csv' : 'application/json',
        )
    } catch (e) {
      notify((e as Error).message, true)
    }
  }
  async function importFile(file: File) {
    load(true)
    try {
      if (file.name.toLowerCase().endsWith('.xlsx') && !general) {
        const { rows, differences } = await readWorkbook(file)
        update(
          toCells(rows),
          '',
          'Excel draft · Review values and formulas before saving. ' +
            (differences ? differences + ' recalculated cells differ from their saved values.' : ''),
        )
        return
      }
      if (file.size > 256000) throw Error('Choose a file under 256 KB.')
      const text = await file.text()
      if (file.name.toLowerCase().endsWith('.csv')) {
        const { headers, rows } = parseSheet(text)
        if (general) {
          if (headers.length > width || rows.length >= height)
            throw Error('Use up to 12 columns and 100 rows including headers.')
          update(
            worksheet(
              Object.fromEntries(
                [headers, ...rows].flatMap((row, y) => row.map((value, x) => [addr({ x, y }), value])),
              ),
            ).cells,
          )
        } else {
          if (headers.join(',') !== 'Item,Units,Rate,Amount')
            throw Error('Use Item,Units,Rate,Amount as the CSV header.')
          update(toCells(budget(rows).rows))
        }
      } else update(general ? worksheet(JSON.parse(text)).cells : toCells(budget(JSON.parse(text)).rows))
    } catch (e) {
      notify((e as Error).message, true)
    } finally {
      load(false)
    }
  }
  const numbers = block((x, y) => addr({ x, y }))
    .flat()
    .filter((a) => a in results)
    .map((a) => results[a])
  return (
    <section className="tg">
      <div className="tsLine">
        <div className="row wrap">
          <h2>{general ? 'Worksheet' : 'Budget · USD'}</h2>
          <small>Revision {version}</small>
          {draft && <small>Unsaved edits</small>}
          {!team.canEdit && <small>View only</small>}
        </div>
        <div className="row wrap">
          {!general && (
            <strong className="tsAmount">
              {issue ? 'Check inputs' : usd((sheet?.total || 0) / 100)}
            </strong>
          )}
          {team.canEdit && (
            <>
              <button
                className="icon"
                title="Undo"
                disabled={locked || !undo.current.length}
                onClick={() => history(true)}
              >
                <Undo2 />
              </button>
              <button
                className="icon"
                title="Redo"
                disabled={locked || !redo.current.length}
                onClick={() => history(false)}
              >
                <Redo2 />
              </button>
              <button
                className="btn thin"
                disabled={locked || top === bottom}
                onClick={fill}
                title="Select two or more rows to fill from the top"
              >
                <ArrowDownToLine />
                Fill down
              </button>
              <button className="btn primary" disabled={!canSave} onClick={save}>
                {general ? 'Save sheet' : 'Save budget'}
              </button>
            </>
          )}
        </div>
      </div>
      {draft?.note && (
        <p className="tsWarn" role="status">
          {draft.note}
        </p>
      )}
      {stale && (
        <p className="tsWarn" role="alert">
          Another editor saved revision {version}. Download your draft or discard it to load the current
          sheet.
        </p>
      )}
      <div className="tgFrame">
        <div className="tgFormula">
          <strong>
            {range ? addr({ x: left, y: top }) + ' – ' + addr({ x: right, y: bottom }) : active}
          </strong>
          <i>ƒx</i>
          <input
            aria-label="Formula bar"
            value={cells[active] || ''}
            placeholder="Type a value or formula"
            maxLength={max}
            readOnly={locked}
            onChange={(e) => put(cursor.x, cursor.y, [[e.target.value]], true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') move(cursor.x, Math.min(height - 1, cursor.y + 1))
            }}
          />
        </div>
        <div className="tgScroll">
          <table
            ref={table}
            className={general ? 'tgGeneral' : 'tgBudget'}
            aria-label={general ? 'Worksheet' : 'Budget'}
          >
            <thead>
              <tr>
                <th></th>
                {(general ? names : headings).map((label, x) => (
                  <th key={label} className={x >= left && x <= right ? 'tgLit' : ''}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody
              onChange={(e) => {
                const el = e.target
                if (!(el instanceof HTMLInputElement)) return
                const [x, y] = el.dataset.pos!.split('-').map(Number)
                put(x, y, [[el.value]], true)
              }}
              onKeyDown={keys}
              onFocus={(e) => {
                const el = e.target
                if (!(el instanceof HTMLInputElement)) return
                const [x, y] = el.dataset.pos!.split('-').map(Number)
                select({ x, y })
                el.select()
              }}
              onMouseDown={(e) => {
                const el = e.target
                if (!(el instanceof HTMLInputElement)) return
                if (!el.dataset.pos || e.button !== 0) return
                const [x, y] = el.dataset.pos.split('-').map(Number)
                if (e.shiftKey) {
                  e.preventDefault()
                  const origin = anchor
                  move(x, y, true)
                  pin(origin)
                  return
                }
                if (el !== document.activeElement || range) {
                  e.preventDefault()
                  move(x, y)
                }
              }}
              onMouseOver={(e) => {
                const pos = (e.target as HTMLInputElement).dataset.pos
                if (e.buttons !== 1 || !pos) return
                const [x, y] = pos.split('-').map(Number)
                const origin = anchor
                move(x, y, true)
                pin(origin)
              }}
              onCopy={(e) => {
                if (!range) return
                e.preventDefault()
                e.clipboardData.setData(
                  'text/plain',
                  block((x, y) => cells[addr({ x, y })] || '')
                    .map((row) => row.join('\t'))
                    .join('\n'),
                )
              }}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text/plain')
                if (!/[\n\r\t]/.test(text) && text.length <= max && !range) return
                e.preventDefault()
                if (text.length > 320000)
                  return notify('Clipboard is too large. Paste a smaller selection.', true)
                const data = text
                  .replace(/\r\n?/g, '\n')
                  .replace(/\n$/, '')
                  .split('\n')
                  .map((row) => row.split('\t'))
                if (data.some((row) => row.length !== data[0].length))
                  return notify('Paste a rectangular selection. Nothing changed.', true)
                put(left, top, data)
              }}
            >
              {Array.from({ length: height }, (_, y) => (
                <tr key={y}>
                  <th className={y >= top && y <= bottom ? 'tgLit' : ''}>{y + 1}</th>
                  {names.map((name, x) => {
                    const key = name + (y + 1)
                    const n = results[key]
                    const result =
                      n === undefined ? undefined : !general && name === 'C' ? usd(n) : String(n)
                    return (
                      <Cell
                        key={x}
                        pos={x + '-' + y}
                        address={key}
                        max={max}
                        value={cells[key] || ''}
                        result={result}
                        selected={y >= top && y <= bottom && x >= left && x <= right}
                        active={active === key}
                        locked={locked}
                        error={issue.startsWith(key + ' ·')}
                      />
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="tsLine tgHint">
          {issue ? (
            <p role="alert">{issue}</p>
          ) : (
            <small>
              {range
                ? 'Selected ' +
                  (right - left + 1) * (bottom - top + 1) +
                  ' cells · Sum ' +
                  Number(numbers.reduce((a, b) => a + b, 0).toFixed(6))
                : general
                  ? 'Paste a table or type in any cell · Shift + arrows selects a range'
                  : 'Paste item, units and rate together · Amount fills automatically'}
            </small>
          )}
          <small>
            {height} rows · {width} columns
          </small>
        </div>
      </div>
      <div className="row wrap">
        {draft ? (
          <>
            <button className="link" onClick={reset} disabled={loading}>
              Discard edits
            </button>
            <button
              className="link"
              onClick={() => download('draft.json', JSON.stringify(general ? cells : draftRows(cells)))}
            >
              Download draft
            </button>
          </>
        ) : (
          <>
            {team.canEdit &&
              (general ? ['.csv,.json'] : ['.xlsx', '.json,.csv']).map((accept) => (
                <label key={accept} className="btn thin tsUpload">
                  <Upload />
                  {accept === '.xlsx' ? 'Load Excel workbook' : 'Load JSON or CSV'}
                  <input
                    type="file"
                    accept={accept}
                    disabled={locked}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) void importFile(file)
                    }}
                  />
                </label>
              ))}
            {version > 0 && (
              <>
                {!general && (
                  <button className="btn thin" onClick={() => exportSheet('xlsx')}>
                    Excel workbook
                  </button>
                )}
                <button className="btn thin" onClick={() => exportSheet('json')}>
                  <Download />
                  {general ? 'Sheet JSON' : 'Budget JSON'}
                </button>
                <button className="btn thin" onClick={() => exportSheet('csv')}>
                  CSV values
                </button>
              </>
            )}
          </>
        )}
      </div>
      <details>
        <summary>Formulas and keyboard shortcuts</summary>
        <p>
          Use references, +, −, *, /, parentheses and ranges such as =SUM(A1:B3). AVERAGE, MIN, MAX and
          COUNT work too.{' '}
          {general
            ? 'Calculations round to six decimal places. CSV import needs a header row with distinct names.'
            : 'Budget cells round to two decimals. Excel uses numbers in A–C, labels in D, with no header.'}
        </p>
        <p>
          Move with Tab, Enter or arrows. Drag or Shift + click to select a range. Use Fill down to
          repeat the top row with adjusted references. Copy uses raw values and formulas. CSV export uses
          results.
        </p>
      </details>
      {sheet && <CostChart sheet={sheet} />}
    </section>
  )
}
// The table delegates events so unchanged cells can skip work while typing.
const Cell = memo(function Cell({
  address,
  pos,
  max,
  value,
  result,
  selected,
  active,
  locked,
  error,
}: {
  address: string
  pos: string
  max: number
  value: string
  result?: string
  selected: boolean
  active: boolean
  locked: boolean
  error: boolean
}) {
  return (
    <td
      className={
        (selected ? 'tgSelected ' : '') +
        (active ? 'tgActive ' : '') +
        (error ? 'tgError ' : '') +
        (result !== undefined ? 'tgNumber' : '')
      }
    >
      <input
        data-pos={pos}
        aria-label={address}
        maxLength={max}
        readOnly={locked}
        value={value}
        onChange={() => {}}
        tabIndex={active ? 0 : -1}
        aria-invalid={error}
      />
      {result !== undefined && <span aria-hidden="true">{result}</span>}
    </td>
  )
})
