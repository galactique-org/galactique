// Only these nodes and marks can be persisted. Existing plain text revisions
// remain plain and are converted to paragraphs when opened for editing.
import { Schema, Node } from 'prosemirror-model'
import type { MarkSpec } from 'prosemirror-model'

const mark = (tag: string, alias?: string): MarkSpec => ({
  parseDOM: [{ tag }, ...(alias ? [{ tag: alias }] : [])],
  toDOM: () => [tag, 0],
})
export const pageSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      group: 'block',
      content: 'inline*',
      parseDOM: [{ tag: 'p' }],
      toDOM: () => ['p', 0],
    },
    heading: {
      group: 'block',
      content: 'inline*',
      defining: true,
      attrs: {
        level: {
          default: 1,
          validate: (n: unknown) => {
            if (n !== 1 && n !== 2 && n !== 3) throw Error('Invalid heading')
          },
        },
      },
      parseDOM: [1, 2, 3].map((level) => ({ tag: 'h' + level, attrs: { level } })),
      toDOM: (node) => ['h' + node.attrs.level, 0],
    },
    blockquote: {
      group: 'block',
      content: 'block+',
      defining: true,
      parseDOM: [{ tag: 'blockquote' }],
      toDOM: () => ['blockquote', 0],
    },
    bullet_list: {
      group: 'block',
      content: 'list_item+',
      parseDOM: [{ tag: 'ul' }],
      toDOM: () => ['ul', 0],
    },
    ordered_list: {
      group: 'block',
      content: 'list_item+',
      parseDOM: [{ tag: 'ol' }],
      toDOM: () => ['ol', 0],
    },
    list_item: {
      content: 'paragraph block*',
      defining: true,
      parseDOM: [{ tag: 'li' }],
      toDOM: () => ['li', 0],
    },
    hard_break: {
      group: 'inline',
      inline: true,
      selectable: false,
      parseDOM: [{ tag: 'br' }],
      toDOM: () => ['br'],
    },
    text: { group: 'inline' },
  },
  marks: {
    strong: mark('strong', 'b'),
    em: mark('em', 'i'),
    underline: mark('u'),
    strike: mark('s', 'del'),
    highlight: mark('mark'),
    code: mark('code'),
  },
})
export const pageText = (doc: Node) => doc.textBetween(0, doc.content.size, '\n', '\n')
export function openDocument({ text, rich }: { text: string; rich?: string }) {
  if (rich) return Node.fromJSON(pageSchema, JSON.parse(rich))
  return pageSchema.node(
    'doc',
    null,
    text
      .split(/\r\n?|\n/)
      .map((line) => pageSchema.node('paragraph', null, line ? pageSchema.text(line) : undefined)),
  )
}
// Keep the searchable copy, exports and formatted view in agreement. Ignore
// arbitrary JSON properties by saving only the schema's canonical output.
export function checkedDocument(text: string, rich?: string) {
  if (!rich) return
  const doc = openDocument({ text, rich })
  doc.check()
  if (doc.type !== pageSchema.nodes.doc || pageText(doc).trim() !== text || doc.content.size > 16000)
    throw Error('Invalid page content')
  return JSON.stringify(doc.toJSON())
}
