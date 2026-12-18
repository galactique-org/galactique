import { useLayoutEffect, useRef, useState } from 'react'
import { EditorState } from 'prosemirror-state'
import type { Command } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { history, undo, redo } from 'prosemirror-history'
import { baseKeymap, lift, setBlockType, toggleMark, wrapIn } from 'prosemirror-commands'
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list'
import { keymap } from 'prosemirror-keymap'
import {
  inputRules,
  textblockTypeInputRule,
  wrappingInputRule,
  undoInputRule,
} from 'prosemirror-inputrules'
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Highlighter,
  Code,
  List,
  ListOrdered,
  TextQuote,
  Redo2,
  Undo2,
} from 'lucide-react'
import { pageSchema as schema, openDocument, pageText } from '../shared/team-document'
import 'prosemirror-view/style/prosemirror.css'

export type Content = { text: string; rich?: string }
const { nodes, marks } = schema
function list(type: 'bullet_list' | 'ordered_list'): Command {
  return (state, dispatch) => {
    const { $from } = state.selection
    for (let d = $from.depth; d > 0; d--) {
      if ($from.node(d).type === nodes[type]) return liftListItem(nodes.list_item)(state, dispatch)
    }
    return wrapInList(nodes[type])(state, dispatch)
  }
}
const quote: Command = (state, dispatch) => {
  const { $from } = state.selection
  return ($from.depth > 1 && $from.node(-1).type === nodes.blockquote ? lift : wrapIn(nodes.blockquote))(
    state,
    dispatch,
  )
}
const plugins = [
  history(),
  inputRules({
    rules: [
      textblockTypeInputRule(/^(#{1,3})\s$/, nodes.heading, (m) => ({ level: m[1].length })),
      wrappingInputRule(/^[-*]\s$/, nodes.bullet_list),
      wrappingInputRule(/^1\.\s$/, nodes.ordered_list),
      wrappingInputRule(/^>\s$/, nodes.blockquote),
    ],
  }),
  keymap({
    'Mod-z': undo,
    'Shift-Mod-z': redo,
    'Mod-y': redo,
    'Mod-b': toggleMark(marks.strong),
    'Mod-i': toggleMark(marks.em),
    'Mod-u': toggleMark(marks.underline),
    'Mod-Shift-7': list('ordered_list'),
    'Mod-Shift-8': list('bullet_list'),
    Enter: splitListItem(nodes.list_item),
    'Shift-Enter': (state, dispatch) => {
      dispatch?.(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView())
      return true
    },
    Tab: sinkListItem(nodes.list_item),
    'Shift-Tab': liftListItem(nodes.list_item),
    Backspace: undoInputRule,
  }),
  keymap(baseKeymap),
]
const actions = [
  ['Undo', Undo2, undo],
  ['Redo', Redo2, redo],
  ['Bold', Bold, toggleMark(marks.strong), 'strong'],
  ['Italic', Italic, toggleMark(marks.em), 'em'],
  ['Underline', Underline, toggleMark(marks.underline), 'underline'],
  ['Strike through', Strikethrough, toggleMark(marks.strike), 'strike'],
  ['Highlight', Highlighter, toggleMark(marks.highlight), 'highlight'],
  ['Code', Code, toggleMark(marks.code), 'code'],
  ['Bulleted list', List, list('bullet_list'), 'bullet_list'],
  ['Numbered list', ListOrdered, list('ordered_list'), 'ordered_list'],
  ['Block quote', TextQuote, quote, 'blockquote'],
] as const

export function Paper({
  value,
  label,
  change,
  locked = false,
}: {
  value: Content
  label?: string
  change?: (value: Content) => void
  locked?: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  const ref = useRef<EditorView | null>(null)
  const [state, display] = useState<EditorState>()
  const update = useRef(change)
  useLayoutEffect(() => {
    update.current = change
  })
  const editable = !!change
  // The editor owns selection, composition and undo. A refresh must not
  // replace that state while a member is typing or comparing a conflict.
  useLayoutEffect(() => {
    const view: EditorView = new EditorView(root.current!, {
      state: EditorState.create({ doc: openDocument(value), plugins: editable ? plugins : [] }),
      editable: () => editable,
      attributes: editable
        ? { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label || 'Body' }
        : {},
      dispatchTransaction(tr) {
        const next = view.state.apply(tr)
        view.updateState(next)
        if (editable) display(next)
        if (tr.docChanged)
          update.current?.({ text: pageText(next.doc), rich: JSON.stringify(next.doc.toJSON()) })
      },
    })
    ref.current = view
    display(view.state)
    return () => {
      ref.current = null
      view.destroy()
    }
  }, [editable, editable ? null : value.rich, editable ? null : value.text])
  useLayoutEffect(() => {
    ref.current?.setProps({ editable: () => editable && !locked })
  }, [editable, locked])
  function run(command: Command) {
    const view = ref.current
    if (!view || locked) return
    command(view.state, view.dispatch, view)
    view.focus()
  }
  const sel = state?.selection
  const block = sel?.$from.parent
  function active(name: string) {
    if (!state || !sel) return false
    const type = marks[name as keyof typeof marks]
    if (type)
      return sel.empty
        ? !!type.isInSet(state.storedMarks || sel.$from.marks())
        : state.doc.rangeHasMark(sel.from, sel.to, type)
    for (let d = sel.$from.depth; d > 0; d--) if (sel.$from.node(d).type.name === name) return true
    return false
  }
  return (
    <div className="tpCanvas">
      {editable && (
        <div className="tpBar" role="group" aria-label="Text formatting">
          <select
            aria-label="Paragraph style"
            disabled={locked}
            value={block?.type === nodes.heading ? block.attrs.level : 0}
            onChange={(e) => {
              const level = +e.target.value
              run(level ? setBlockType(nodes.heading, { level }) : setBlockType(nodes.paragraph))
            }}
          >
            <option value="0">Normal text</option>
            {[1, 2, 3].map((level) => (
              <option key={level} value={level}>
                Heading {level}
              </option>
            ))}
          </select>
          {actions.map(([name, Icon, command, key]) => (
            <button
              key={name}
              type="button"
              className="icon"
              title={name}
              aria-label={name}
              aria-pressed={key ? active(key) : undefined}
              disabled={locked || !state || !command(state)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(command)}
            >
              <Icon />
            </button>
          ))}
        </div>
      )}
      <div className="tpSheet" ref={root} />
      {editable && (
        <small className="tsLine tpCount">
          <span>{value.text.trim().split(/\s+/).filter(Boolean).length} words</span>
          <span>{value.text.length.toLocaleString()} / 8,000 characters</span>
        </small>
      )}
    </div>
  )
}
export const validPage = (value: Content) =>
  !!value.text.trim() && value.text.length <= 8000 && (value.rich?.length || 0) <= 128000
