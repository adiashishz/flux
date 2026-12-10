import { Extension, type Editor } from "@tiptap/react"
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state"
import { Decoration, DecorationSet } from "@tiptap/pm/view"
import { spacedDictation } from "../useDictation"

const previewKey = new PluginKey<string>("dictationPreview")

/** The character left of the cursor ("" at the start of a block): dictated text is spaced against it. */
export function charBeforeCursor(state: EditorState) {
  const { $head } = state.selection
  return $head.parent.textBetween(Math.max(0, $head.parentOffset - 1), $head.parentOffset, undefined, " ")
}

/**
 * Live dictation's words that aren't settled yet, drawn dimmed at the cursor. A widget, not text: it isn't
 * saved, isn't in the undo history and follows the cursor. The settled words replace it as real text.
 */
export const DictationPreview = Extension.create({
  name: "dictationPreview",
  addProseMirrorPlugins() {
    return [
      new Plugin<string>({
        key: previewKey,
        state: {
          init: () => "",
          apply: (tr, text) => {
            const next = tr.getMeta(previewKey)
            return typeof next === "string" ? next : text
          },
        },
        props: {
          decorations(state) {
            const text = previewKey.getState(state)
            if (!text) return null
            const shown = spacedDictation(charBeforeCursor(state), text)
            const widget = Decoration.widget(
              state.selection.head,
              () => {
                const span = document.createElement("span")
                span.className = "text-text-3"
                span.setAttribute("aria-hidden", "true")
                span.textContent = shown
                return span
              },
              { side: 1, key: `dictation:${shown}` },
            )
            return DecorationSet.create(state.doc, [widget])
          },
        },
      }),
    ]
  },
})

export function setDictationPreview(editor: Editor, text: string) {
  if (editor.isDestroyed || previewKey.getState(editor.state) === text) return
  editor.view.dispatch(editor.state.tr.setMeta(previewKey, text).setMeta("addToHistory", false))
}
