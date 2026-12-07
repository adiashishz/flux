import { ReactRenderer } from "@tiptap/react"
import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion"
import { SuggestionMenu, type MenuItem, type SuggestionMenuHandle } from "../components/SuggestionMenu"

interface PopupOptions {
  title: string
  empty: (query: string) => string
  detailInline?: boolean
}

/** Renders a SuggestionMenu in a fixed-position layer at the caret, for any @tiptap/suggestion trigger. */
export function suggestionPopup<I extends MenuItem>({ title, empty, detailInline }: PopupOptions) {
  return () => {
    let renderer: ReactRenderer<SuggestionMenuHandle> | null = null
    let layer: HTMLDivElement | null = null

    const place = (props: SuggestionProps<I>) => {
      const rect = props.clientRect?.()
      if (!layer || !rect) return
      const below = rect.bottom + 6
      const fitsBelow = below + 320 < window.innerHeight
      layer.style.left = `${Math.min(rect.left, window.innerWidth - 336)}px`
      layer.style.top = fitsBelow ? `${below}px` : ""
      layer.style.bottom = fitsBelow ? "" : `${window.innerHeight - rect.top + 6}px`
    }

    const menuProps = (props: SuggestionProps<I>) => ({
      items: props.items,
      title,
      empty: empty(props.query),
      detailInline,
      onSelect: (item: MenuItem) => props.command(item as I),
    })

    return {
      onStart(props: SuggestionProps<I>) {
        layer = document.createElement("div")
        layer.style.position = "fixed"
        layer.style.zIndex = "60"
        layer.dataset.notePopup = "" // part of the note: clicks here don't close the panel
        document.body.appendChild(layer)
        renderer = new ReactRenderer(SuggestionMenu, { props: menuProps(props), editor: props.editor })
        layer.appendChild(renderer.element)
        place(props)
      },
      onUpdate(props: SuggestionProps<I>) {
        renderer?.updateProps(menuProps(props))
        place(props)
      },
      onKeyDown(props: SuggestionKeyDownProps) {
        // Escape closes the menu (the plugin handles it); report it as handled so the note stays open.
        if (props.event.key === "Escape") return true
        return renderer?.ref?.onKeyDown(props.event) ?? false
      },
      onExit() {
        renderer?.destroy()
        layer?.remove()
        renderer = null
        layer = null
      },
    }
  }
}
