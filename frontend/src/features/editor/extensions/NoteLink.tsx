import { useContext } from "react"
import { Node, mergeAttributes } from "@tiptap/react"
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react"
import { FileText } from "lucide-react"
import { NoteLinkContext } from "./noteLinkContext"
import { cardPlace } from "@/utils/cardPlace"

export const NOTE_LINK = "noteLink"

function NoteLinkChip({ node }: ReactNodeViewProps) {
  const { cards, onOpen } = useContext(NoteLinkContext)
  const cardId = node.attrs.cardId as string | null
  const card = cardId ? cards?.get(cardId) : undefined
  // While titles load, show the title from when the link was made; once loaded, a missing card was deleted.
  const deleted = cards !== undefined && !card
  const title = card?.title ?? (deleted ? "Deleted card" : (node.attrs.label as string) || "Linked card")

  return (
    <NodeViewWrapper as="span" className="inline">
      <button
        type="button"
        contentEditable={false}
        disabled={deleted}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => card && onOpen(card)}
        title={card ? cardPlace(card) : undefined}
        className={
          deleted
            ? "inline-flex items-baseline gap-1 rounded-[5px] bg-hover px-1.25 text-text-3 line-through"
            : "inline-flex items-baseline gap-1 rounded-[5px] bg-brand-soft px-1.25 font-medium text-brand-ink transition-opacity hover:opacity-80"
        }
      >
        <FileText size={12} className="self-center" aria-hidden="true" />
        {title}
      </button>
    </NodeViewWrapper>
  )
}

/** An inline link to another card: stores its id, shows its current title. */
export const NoteLink = Node.create({
  name: NOTE_LINK,
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      cardId: { default: null, parseHTML: (el) => el.getAttribute("data-card-id") },
      // Title at the moment of linking: used for plain text (previews, search) and while titles load.
      label: { default: "", parseHTML: (el) => el.textContent ?? "" },
    }
  },

  parseHTML() {
    return [{ tag: "span[data-note-link]" }]
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-note-link": "", "data-card-id": node.attrs.cardId }), node.attrs.label]
  },

  renderText({ node }) {
    return node.attrs.label
  },

  addNodeView() {
    return ReactNodeViewRenderer(NoteLinkChip)
  },
})
