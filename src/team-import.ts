import Zip from 'jszip'
import { budget, type SheetRow } from '../shared/team-sheet'

// Read only specific XML parts. Never follow a relationship or insert imported markup into the UI.
async function open(file: File) {
  if (file.size > 1000000) throw Error('Choose an Office file under 1 MB.')
  const zip = await Zip.loadAsync(await file.arrayBuffer())
  const parts = Object.values(zip.files)
  if (parts.length > 200 || parts.some((p) => p.unsafeOriginalName && p.unsafeOriginalName !== p.name))
    throw Error('Use a smaller Office document with standard file paths.')
  if (parts.some((p) => /vbaProject|\/(embeddings|externalLinks|activeX|macrosheets)\//i.test(p.name)))
    throw Error('Remove macros, linked workbooks and embedded objects first.')
  let remaining = 2000000
  async function xml(name: string) {
    const member = zip.file(name)
    if (!member) throw Error('Missing ' + name + '. Choose a supported Office file.')
    // JSZip 3 exposes a stream on individual entries, though its .d.ts only
    // includes the accumulating async() method. Limit expanded bytes while reading.
    const entry = member as typeof member & {
      internalStream: (type: 'uint8array') => Zip.JSZipStreamHelper<Uint8Array>
    }
    const text = await new Promise<string>((resolve, reject) => {
      const stream = entry.internalStream('uint8array')
      const decoder = new TextDecoder('utf-8', { fatal: true })
      let raw = ''
      stream
        .on('error', reject)
        .on('data', (bytes) => {
          remaining -= bytes.byteLength
          if (remaining < 0) {
            stream.pause()
            reject(Error('Expanded document exceeds 2 MB.'))
            return
          }
          try {
            raw += decoder.decode(bytes, { stream: true })
          } catch (e) {
            stream.pause()
            reject(e)
          }
        })
        .on('end', () => {
          try {
            resolve(raw + decoder.decode())
          } catch (e) {
            reject(e)
          }
        })
        .resume()
    })
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('Unsupported XML declaration.')
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    if (doc.querySelector('parsererror')) throw Error('Unreadable Office XML.')
    return doc
  }
  return { xml, zip }
}
const all = (node: Document | Element, name: string) =>
  Array.from(node.getElementsByTagNameNS('*', name))
const texts = (node: Element) =>
  all(node, 't')
    .map((t) => t.textContent || '')
    .join('')
export async function readWord(file: File) {
  const { xml } = await open(file)
  const doc = await xml('word/document.xml')
  if (
    [
      'tbl',
      'del',
      'ins',
      'moveFrom',
      'moveTo',
      'altChunk',
      'drawing',
      'object',
      'pict',
      'fldChar',
      'fldSimple',
      'vanish',
      'numPr',
    ].some((k) => all(doc, k).length)
  )
    throw Error(
      'Use plain paragraphs. Resolve tracked changes and remove lists, tables, fields and media first.',
    )
  const body = all(doc, 'body')[0]
  if (!body) throw Error('Missing Word document body.')
  const lines = all(body, 'p').map((p) =>
    all(p, '*')
      .map((el) =>
        el.localName === 't'
          ? el.textContent
          : el.localName === 'tab'
            ? '\t'
            : ['cr', 'br'].includes(el.localName)
              ? '\n'
              : '',
      )
      .join(''),
  )
  const text = lines.join('\n')
  if (!text.trim() || text.length > 8000) throw Error('Import 1–8,000 characters of page text.')
  return text
}
const plain = (e: Element, name: string) => all(e, name)[0]?.textContent || ''
export async function readWorkbook(file: File) {
  const { xml, zip } = await open(file)
  const book = await xml('xl/workbook.xml')
  const tabs = all(book, 'sheet')
  const paths = Object.keys(zip.files).filter((k) => /^xl\/worksheets\/[^/]+\.xml$/i.test(k))
  if (
    tabs.length !== 1 ||
    paths.length !== 1 ||
    (tabs[0].getAttribute('state') || 'visible') !== 'visible'
  )
    throw Error('Choose one visible worksheet. Export a copy of the budget sheet alone.')
  const sheet = await xml(paths[0])
  if (
    ['mergeCell', 'drawing', 'oleObject', 'hyperlink', 'autoFilter'].some((k) => all(sheet, k).length) ||
    all(sheet, '*').some((n) => ['true', '1'].includes(n.getAttribute('hidden') || ''))
  )
    throw Error('Remove hidden cells, filters, merged cells, links and drawings first.')
  const shared = zip.file('xl/sharedStrings.xml')
    ? all(await xml('xl/sharedStrings.xml'), 'si').map(texts)
    : []
  const source = all(sheet, 'row')
  if (!source.length || source.length > 41)
    throw Error('Use up to 40 budget rows and an optional Total USD row.')
  const rows: SheetRow[] = []
  const cached = new Map<string, number>()
  for (const [i, row] of source.entries()) {
    const n = i + 1
    const cells = all(row, 'c')
    if (
      i > 0 &&
      n === source.length &&
      cells.length === 2 &&
      cells[0].getAttribute('r') === 'C' + n &&
      cells[1].getAttribute('r') === 'D' + n &&
      plain(cells[0], 'f').toUpperCase() === 'SUM(C1:C' + i + ')' &&
      !all(cells[1], 'f').length &&
      (cells[1].getAttribute('t') === 's' ? shared[Number(plain(cells[1], 'v'))] : texts(cells[1])) ===
        'Total USD'
    )
      break
    if (cells.length !== 4 || cells.some((cell, j) => cell.getAttribute('r') !== 'ABCD'[j] + n))
      throw Error('Row ' + n + ' needs numbers in A–C and a label in D, in order without a header.')
    const labelCell = cells[3]
    const labelType = labelCell.getAttribute('t')
    const label =
      labelType === 'inlineStr'
        ? texts(labelCell)
        : labelType === 's'
          ? shared[Number(plain(labelCell, 'v'))]
          : plain(labelCell, 'v')
    if (!label || all(labelCell, 'f').length) throw Error('Use a text label in D' + n + '.')
    const values = cells.slice(0, 3).map((c, j) => {
      const address = 'ABC'[j] + n
      const f = all(c, 'f')[0]
      const value = plain(c, 'v')
      if (
        !['n', ''].includes(c.getAttribute('t') || '') ||
        (f && (!f.textContent || !['normal', ''].includes(f.getAttribute('t') || '')))
      )
        throw Error('Unsupported cell ' + address + '. Use a number or a simple formula.')
      if (!f) return value
      if (value) cached.set(address, Number(value))
      const expression = f.textContent!.trim().toUpperCase()
      const rounded = expression.match(/^ROUND\((.*),\s*2\)$/)
      return '=' + (rounded?.[1] || expression)
    })
    rows.push([label, values[0], values[1], values[2]])
  }
  const checked = budget(rows)
  let differences = 0
  for (const [address, value] of cached) {
    if (
      Math.round(value * 100) !== checked.cents[Number(address.slice(1)) - 1][address.charCodeAt(0) - 65]
    )
      differences++
  }
  return { rows: checked.rows, differences }
}
