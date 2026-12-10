import { Extension, type Editor, type Range } from "@tiptap/react"
import { PluginKey } from "@tiptap/pm/state"
import Suggestion from "@tiptap/suggestion"
import {
  CalendarDays,
  CheckSquare,
  Code,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Mic,
  Minus,
  Quote,
  Type,
} from "lucide-react"
import { filterSlashItems, type SlashAction, type SlashItem } from "../slashItems"
import { suggestionPopup } from "./suggestionPopup"
import type { LinkProvider } from "./LinkSuggestion"

const ICONS: Record<SlashAction, React.ReactNode> = {
  text: <Type size={14} />, h1: <Heading1 size={14} />, h2: <Heading2 size={14} />, h3: <Heading3 size={14} />,
  bullet: <List size={14} />, ordered: <ListOrdered size={14} />, checklist: <CheckSquare size={14} />,
  quote: <Quote size={14} />, code: <Code size={14} />, divider: <Minus size={14} />,
  link: <FileText size={14} />, due: <CalendarDays size={14} />, dictate: <Mic size={14} />,
}

function run(editor: Editor, range: Range, action: SlashAction, provider: LinkProvider | null, dictate: (() => void) | null) {
  const chain = editor.chain().focus().deleteRange(range)
  switch (action) {
    case "text": return chain.setParagraph().run()
    case "h1": return chain.setHeading({ level: 1 }).run()
    case "h2": return chain.setHeading({ level: 2 }).run()
    case "h3": return chain.setHeading({ level: 3 }).run()
    case "bullet": return chain.toggleBulletList().run()
    case "ordered": return chain.toggleOrderedList().run()
    case "checklist": return chain.toggleTaskList().run()
    case "quote": return chain.toggleBlockquote().run()
    case "code": return chain.toggleCodeBlock().run()
    case "divider": return chain.setHorizontalRule().run()
    // Typing [[ opens the link menu, so insert exactly that.
    case "link": return chain.insertContent("[[").run()
    case "due":
      chain.run()
      provider?.openDueDate?.()
      return true
    case "dictate":
      chain.run()
      dictate?.()
      return true
  }
}

interface SlashOptions {
  provider: { current: LinkProvider | null } | null
  /** Starts dictation; its current is null where there's none (the web app). */
  dictate: { current: (() => void) | null } | null
}

/** Type / to insert a block. Reads the same provider ref as [[ links (for opening the due date picker). */
export const SlashCommands = Extension.create<SlashOptions>({
  name: "slashCommands",

  // null, not { current: null }: TipTap deep-merges options into these defaults, which would copy the refs
  // passed to configure() (a React ref is a plain object) and never see them change.
  addOptions() {
    return { provider: null, dictate: null }
  },

  addProseMirrorPlugins() {
    const { provider, dictate } = this.options
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        pluginKey: new PluginKey("slashCommands"),
        char: "/",
        // Not inside code, and only at the start of a word (so URLs and dates like 1/2 are left alone).
        allow: ({ editor }) => !editor.isActive("codeBlock"),
        items: ({ query }) =>
          filterSlashItems(query)
            .filter((item) => item.action !== "due" || !!provider?.current?.openDueDate)
            .filter((item) => item.action !== "dictate" || !!dictate?.current)
            .map((item) => ({ ...item, icon: ICONS[item.action] })),
        command: ({ editor, range, props: item }) => {
          run(editor, range, item.action, provider?.current ?? null, dictate?.current ?? null)
        },
        render: suggestionPopup<SlashItem>({ title: "Insert block", empty: () => "No matching blocks", detailInline: true }),
      }),
    ]
  },
})
