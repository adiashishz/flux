import { Extension } from "@tiptap/react"
import { PluginKey } from "@tiptap/pm/state"
import Suggestion from "@tiptap/suggestion"
import { buildLinkItems, type LinkItem } from "../linkItems"
import { suggestionPopup } from "./suggestionPopup"
import { NOTE_LINK } from "./NoteLink"
import type { SearchResult } from "@/types"

/** What EditorPanel (the data owner) provides for linking; read through a ref so it can change per card. */
export interface LinkProvider {
  currentCardId: string
  /** Where [[New…]] creates the card; null when the note is standalone (it makes another standalone note). */
  columnTitle: string | null
  search: (query: string) => Promise<Omit<SearchResult, "score">[]>
  createCard: (title: string) => Promise<{ id: string; title: string }>
  /** The / menu's "Due date" item opens the note's due date picker; left out where there is none (a sticky). */
  openDueDate?: () => void
}

export const LinkSuggestion = Extension.create<{ provider: { current: LinkProvider | null } | null }>({
  name: "linkSuggestion",

  // null, not { current: null }: TipTap deep-merges options into the defaults, which would copy the ref.
  addOptions() {
    return { provider: null }
  },

  addProseMirrorPlugins() {
    const provider = this.options.provider
    return [
      Suggestion<LinkItem, LinkItem>({
        editor: this.editor,
        pluginKey: new PluginKey("linkSuggestion"),
        char: "[[",
        allowSpaces: true,
        allowedPrefixes: null,
        items: async ({ query }) => {
          const p = provider?.current
          if (!p) return []
          const results = query.trim() ? await p.search(query.trim()).catch(() => []) : []
          return buildLinkItems(results, query, p.currentCardId, p.columnTitle)
        },
        command: ({ editor, range, props: item }) => {
          const insert = (cardId: string, title: string) =>
            editor
              .chain()
              .focus()
              .insertContent([{ type: NOTE_LINK, attrs: { cardId, label: title } }, { type: "text", text: " " }])
              .run()
          editor.chain().focus().deleteRange(range).run()
          if (item.kind === "card") insert(item.cardId, item.title)
          else provider?.current?.createCard(item.title).then((card) => insert(card.id, card.title)).catch(() => {})
        },
        render: suggestionPopup<LinkItem>({
          title: "Link to note",
          empty: (q) => (q.trim() ? "No matching cards" : "Type to search cards by title"),
        }),
      }),
    ]
  },
})
