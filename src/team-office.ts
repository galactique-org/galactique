// Small, editable Office documents. No macros, links, HTML or external media.
// Workbook cell coordinates match the formula editor. D contains text labels.
import Zip from 'jszip'
import { openDocument } from '../shared/team-document.ts'
import type { Node } from 'prosemirror-model'
import type { Budget } from '../shared/team-sheet'
import type { Revision } from '../shared/team'
const escape = (s: string) =>
  s
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const mime = 'application/vnd.openxmlformats-officedocument.'
const link = (type: string, target: string) =>
  xml +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' +
  office +
  '/' +
  type +
  '" Target="' +
  target +
  '"/></Relationships>'
function container(root: string, parts: Record<string, string>) {
  const zip = new Zip()
  zip.file('_rels/.rels', link('officeDocument', root))
  zip.file(
    '[Content_Types].xml',
    xml +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      Object.entries(parts)
        .map(
          ([name, type]) => '<Override PartName="/' + name + '" ContentType="' + mime + type + '+xml"/>',
        )
        .join('') +
      '</Types>',
  )
  return zip
}
export function workbook(sheet: Budget) {
  const file = 'xl/workbook.xml',
    data = 'xl/worksheets/sheet1.xml'
  const zip = container(file, { [file]: 'spreadsheetml.sheet.main', [data]: 'spreadsheetml.worksheet' })
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  zip.file(
    file,
    xml +
      '<workbook xmlns="' +
      ns +
      '" xmlns:r="' +
      office +
      '"><sheets><sheet name="Budget" sheetId="1" r:id="rId1"/></sheets></workbook>',
  )
  zip.file('xl/_rels/workbook.xml.rels', link('worksheet', 'worksheets/sheet1.xml'))
  const contents = sheet.rows
    .map(([label, ...input], i) => {
      const cells = input
        .map((v, j) => {
          const expr = v.trim().toUpperCase()
          const formula = expr.startsWith('=') ? '<f>ROUND(' + escape(expr.slice(1)) + ',2)</f>' : ''
          return (
            '<c r="' + 'ABC'[j] + (i + 1) + '">' + formula + '<v>' + sheet.cents[i][j] / 100 + '</v></c>'
          )
        })
        .join('')
      return (
        '<row r="' +
        (i + 1) +
        '">' +
        cells +
        '<c r="D' +
        (i + 1) +
        '" t="inlineStr"><is><t xml:space="preserve">' +
        escape(label) +
        '</t></is></c></row>'
      )
    })
    .join('')
  zip.file(
    data,
    xml +
      '<worksheet xmlns="' +
      ns +
      '"><cols><col min="1" max="3" width="17" customWidth="1"/><col min="4" max="4" width="40" customWidth="1"/></cols><sheetData>' +
      contents +
      '<row r="' +
      (sheet.rows.length + 1) +
      '"><c r="C' +
      (sheet.rows.length + 1) +
      '"><f>SUM(C1:C' +
      sheet.rows.length +
      ')</f><v>' +
      sheet.total / 100 +
      '</v></c><c r="D' +
      (sheet.rows.length + 1) +
      '" t="inlineStr"><is><t>Total USD</t></is></c></row></sheetData></worksheet>',
  )
  return zip.generateAsync({ type: 'uint8array', mimeType: mime + 'spreadsheetml.sheet' })
}
function paragraphs(node: Node, prefix = ''): string {
  let xml = ''
  if (!node.isTextblock) {
    node.forEach((child, _pos, index) => {
      const lead =
        node.type.name === 'bullet_list'
          ? '• '
          : node.type.name === 'ordered_list'
            ? index + 1 + '. '
            : index === 0
              ? prefix
              : ''
      xml += paragraphs(child, lead)
    })
    return xml
  }
  const tags: Record<string, string> = {
    strong: '<w:b/>',
    em: '<w:i/>',
    underline: '<w:u w:val="single"/>',
    strike: '<w:strike/>',
    highlight: '<w:highlight w:val="yellow"/>',
    code: '<w:rFonts w:ascii="Courier New"/>',
  }
  const heading =
    node.type.name === 'heading' ? '<w:b/><w:sz w:val="' + (36 - 4 * node.attrs.level) + '"/>' : ''
  if (prefix) xml = '<w:r><w:t xml:space="preserve">' + prefix + '</w:t></w:r>'
  node.forEach((child) => {
    if (child.type.name === 'hard_break') xml += '<w:r><w:br/></w:r>'
    else
      xml +=
        '<w:r><w:rPr>' +
        heading +
        child.marks.map((m) => tags[m.type.name]).join('') +
        '</w:rPr><w:t xml:space="preserve">' +
        escape(child.textContent) +
        '</w:t></w:r>'
  })
  return '<w:p>' + xml + '</w:p>'
}
export function wordPage(title: string, revision: Revision) {
  const file = 'word/document.xml'
  const zip = container(file, { [file]: 'wordprocessingml.document.main' })
  const para = (text: string, style = '') =>
    '<w:p><w:r><w:rPr>' +
    style +
    '</w:rPr><w:t xml:space="preserve">' +
    escape(text) +
    '</w:t></w:r></w:p>'
  zip.file(
    file,
    xml +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      para(title, '<w:b/><w:sz w:val="40"/>') +
      para(revision.author + ' · ' + revision.date, '<w:color w:val="415C92"/>') +
      paragraphs(openDocument(revision)) +
      '<w:sectPr/></w:body></w:document>',
  )
  return zip.generateAsync({ type: 'uint8array', mimeType: mime + 'wordprocessingml.document' })
}
