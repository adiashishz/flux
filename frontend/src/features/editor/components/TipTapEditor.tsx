import { useEffect, useRef } from "react"
import { useEditor, EditorContent, Extension, type Editor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import TaskList from "@tiptap/extension-task-list"
import TaskItem from "@tiptap/extension-task-item"
import { Markdown } from "@tiptap/markdown"
import { NoteLink } from "../extensions/NoteLink"
import { LinkSuggestion, type LinkProvider } from "../extensions/LinkSuggestion"
import { SlashCommands } from "../extensions/SlashCommands"
import { DictationPreview, charBeforeCursor, setDictationPreview } from "../extensions/DictationPreview"
import { spacedDictation, useDictation, type DictationSource } from "../useDictation"
import { DictationControl } from "./DictationControl"
import { createDictationKey, isDictationKey } from "../dictationKey"
import { isMac } from "@/utils/platform"

const ListShortcuts = Extension.create({
  name: "listShortcuts",
  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => {
        if (editor.isActive("listItem") || editor.isActive("taskItem")) {
          const itemType = editor.isActive("taskItem") ? "taskItem" : "listItem"
          if (editor.chain().focus().sinkListItem(itemType).run()) return true
          // First item in its list — merge with the preceding list node if adjacent, then sink
          editor.chain().focus().command(({ state, dispatch }) => {
            const { $from } = state.selection
            for (let d = $from.depth; d > 0; d--) {
              const name = $from.node(d).type.name
              if (name === "bulletList" || name === "orderedList" || name === "taskList") {
                const pos = $from.before(d)
                const nodeBefore = pos > 0 ? state.doc.resolve(pos).nodeBefore : null
                if (nodeBefore?.type.name.endsWith("List")) {
                  if (dispatch) dispatch(state.tr.join(pos))
                  return true
                }
                break
              }
            }
            return false
          }).sinkListItem(itemType).run()
          return true
        }
        return false
      },
      "Shift-Tab": ({ editor }) => {
        if (editor.isActive("listItem") || editor.isActive("taskItem")) {
          editor.chain().focus().liftListItem(editor.isActive("taskItem") ? "taskItem" : "listItem").run()
          return true
        }
        return false
      },
      "Mod-Shift-7": ({ editor }) => editor.chain().focus().toggleOrderedList().run(),
      "Mod-Shift-8": ({ editor }) => editor.chain().focus().toggleBulletList().run(),
      "Mod-Shift-9": ({ editor }) => editor.chain().focus().toggleTaskList().run(),
    }
  },
})
/** Where the dictation key counts from a text field: the note panel (EditorPanel), else the whole window. */
export const DICTATION_SCOPE = "data-dictation-scope"
const OVERLAYS = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

/**
 * Ctrl+Shift+D, tapped or held (dictationKey.ts), whenever this note is on screen: not only with the cursor
 * in it. The words go where the cursor last was in the note. Not from a field outside the note (Ask AI, a
 * rename) or a dialog or menu over it.
 */
function useDictationKey(dictate: ReturnType<typeof useDictation>, editor: Editor | null) {
  const latest = useRef(dictate)
  useEffect(() => {
    latest.current = dictate
  })

  const available = dictate.available
  useEffect(() => {
    if (!available || !editor) return
    const key = createDictationKey({
      state: () => latest.current.getState(),
      start: () => void latest.current.start(),
      stop: () => latest.current.stop(),
    })
    function belongs(target: EventTarget | null) {
      if (!(target instanceof Element) || !editor || editor.isDestroyed) return true
      const scope = editor.view.dom.closest(`[${DICTATION_SCOPE}]`) ?? document.body
      const typing = target.closest("input, textarea, [contenteditable='true']")
      if ((typing || target.closest(OVERLAYS)) && !scope.contains(target)) return false
      return true
    }
    function onKeyDown(event: KeyboardEvent) {
      if (!isDictationKey(event, isMac) || event.isComposing || !belongs(event.target)) return
      event.preventDefault()
      key.down(event.repeat)
    }
    function onKeyUp(event: KeyboardEvent) {
      if (event.code === "KeyD") key.up()
    }
    const onBlur = () => key.up()
    // Capture: before the canvas's single-key shortcuts, which skip a key already handled.
    window.addEventListener("keydown", onKeyDown, true)
    window.addEventListener("keyup", onKeyUp, true)
    window.addEventListener("blur", onBlur)
    return () => {
      window.removeEventListener("keydown", onKeyDown, true)
      window.removeEventListener("keyup", onKeyUp, true)
      window.removeEventListener("blur", onBlur)
    }
  }, [available, editor])
}

import { Bold, Italic, Underline as UnderlineIcon, Strikethrough, List, ListOrdered, CheckSquare } from "lucide-react"
import { cn } from "@/lib/utils"
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"

interface TipTapEditorProps {
  /** Search / create callbacks for [[ links, owned by EditorPanel. */
  linkProvider?: { current: LinkProvider | null }
  value: string
  onChange: (json: string, plainText: string) => void
  /** Called once after the stored value is loaded, with the same shape as onChange. */
  onLoad?: (json: string, plainText: string) => void
  /** false: read only, without the toolbar (a note stuck to the screen is edited there). */
  editable?: boolean
  /** Smaller toolbar and minimum height, for a sticky note's window. */
  compact?: boolean
  /** Speech to text (desktop app): adds the mic, Ctrl+Shift+D (tap or hold) and /dictate. */
  dictation?: DictationSource
}

const TOOLBAR = [
  { icon: Bold, label: "Bold (Ctrl+B)", action: (e: any) => e.chain().focus().toggleBold().run(), isActive: (e: any) => e.isActive("bold") },
  { icon: Italic, label: "Italic (Ctrl+I)", action: (e: any) => e.chain().focus().toggleItalic().run(), isActive: (e: any) => e.isActive("italic") },
  { icon: UnderlineIcon, label: "Underline (Ctrl+U)", action: (e: any) => e.chain().focus().toggleUnderline().run(), isActive: (e: any) => e.isActive("underline") },
  { icon: Strikethrough, label: "Strikethrough (Ctrl+Shift+S)", action: (e: any) => e.chain().focus().toggleStrike().run(), isActive: (e: any) => e.isActive("strike") },
  { icon: List, label: "Bullet list (Ctrl+Shift+8)", action: (e: any) => e.chain().focus().toggleBulletList().run(), isActive: (e: any) => e.isActive("bulletList") },
  { icon: ListOrdered, label: "Ordered list (Ctrl+Shift+7)", action: (e: any) => e.chain().focus().toggleOrderedList().run(), isActive: (e: any) => e.isActive("orderedList") },
  { icon: CheckSquare, label: "Checklist (Ctrl+Shift+9)", action: (e: any) => e.chain().focus().toggleTaskList().run(), isActive: (e: any) => e.isActive("taskList") },
]

export function TipTapEditor({ value, onChange, onLoad, linkProvider, editable = true, compact = false, dictation }: TipTapEditorProps) {
  // The extensions are made once per editor, so /dictate reads the toggle through a ref.
  const dictateRef = useRef<(() => void) | null>(null)
  const editorRef = useRef<Editor | null>(null)
  const dictate = useDictation(
    editable ? dictation : undefined,
    (text) => {
      if (editorRef.current) insertDictation(editorRef.current, text)
    },
    (text) => {
      if (editorRef.current) setDictationPreview(editorRef.current, text)
    },
  )
  useEffect(() => {
    dictateRef.current = dictate.available ? dictate.toggle : null
  })

  const editor = useEditor({
    editable,
    extensions: [
      // StarterKit v3 already includes Underline (adding it again logged a duplicate-extension warning).
      StarterKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      Markdown,
      ListShortcuts,
      NoteLink,
      LinkSuggestion.configure({ provider: linkProvider ?? { current: null } }),
      SlashCommands.configure({ provider: linkProvider ?? { current: null }, dictate: dictateRef }),
      DictationPreview,
    ],
    content: '',
    onCreate({ editor }) {
      loadValue(editor, value)
      onLoad?.(JSON.stringify(editor.getJSON()), editor.getText())
    },
    onUpdate({ editor }) {
      onChange(JSON.stringify(editor.getJSON()), editor.getText())
    },
    editorProps: {
      attributes: {
        class: cn("outline-none tiptap-content", compact ? "min-h-[120px]" : "min-h-[240px]"),
      },
    },
  })

  useEffect(() => {
    editorRef.current = editor
  }, [editor])
  useDictationKey(dictate, editable ? editor : null)

  if (!editor) return null
  if (!editable) return <EditorContent editor={editor} />

  return (
    <div className={cn("flex flex-col", compact ? "gap-2.5" : "gap-4")}>
      <div
        role="toolbar"
        aria-label="Formatting"
        className={cn("flex items-center gap-0.5 border-b border-border-subtle", compact ? "pb-1.5" : "pb-2")}
      >
        {TOOLBAR.map(({ icon: Icon, label, action, isActive }) => (
          <Tooltip key={label}>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={isActive(editor)}
                  onMouseDown={(e) => { e.preventDefault(); action(editor) }}
                  className={cn(
                    "grid place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text",
                    compact ? "size-6" : "size-7",
                    isActive(editor) && "bg-hover text-text"
                  )}
                />
              }
            >
              <Icon size={14} />
            </TooltipTrigger>
            <TooltipContent side="bottom">{label}</TooltipContent>
          </Tooltip>
        ))}
        {dictate.available && (
          <DictationControl
            state={dictate.state}
            seconds={dictate.seconds}
            live={dictate.live}
            compact={compact}
            onToggle={dictate.toggle}
            onCancel={dictate.cancel}
          />
        )}
      </div>
      <EditorContent editor={editor} />
    </div>
  )
}

/** Dictated text goes in at the cursor as plain text, with a space if it would touch the word before. */
function insertDictation(editor: Editor, text: string) {
  const spaced = spacedDictation(charBeforeCursor(editor.state), text)
  if (spaced) editor.chain().focus().insertContent({ type: "text", text: spaced }).run()
}

/** Loads the stored value: TipTap JSON (current format), else legacy markdown, else plain text. */
function loadValue(editor: Editor, value: string) {
  if (!value) return
  try {
    const parsed = JSON.parse(value)
    if (parsed?.type === "doc") {
      editor.commands.setContent(parsed)
      return
    }
  } catch { /* not JSON */ }
  try {
    const parsed = (editor.storage as any).markdown.manager.parse(value)
    editor.commands.setContent(parsed)
  } catch {
    editor.commands.setContent(value)
  }
}
