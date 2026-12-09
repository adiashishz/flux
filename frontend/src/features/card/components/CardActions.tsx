import { useState } from "react"
import { PanelRightOpen, Pin, PinOff, StickyNote, Trash2 } from "lucide-react"
import { EventBoundary } from "@/components/common/EventBoundary"
import { ActionsMenu, type MenuAction } from "@/components/common/ActionsMenu"
import { ConfirmDeleteDialog } from "@/components/common/ConfirmDeleteDialog"
import { useDeleteCard, useUpdateCard } from "@/hooks/queries/useCards"
import { useUIStore } from "@/store/ui"
import { toast } from "@/store/toast"
import * as desktopApi from "@/services/desktopApi"
import type { Card, CardKind } from "@/types"

interface CardActionsProps {
  /** column_id null: a standalone note, so the menu says "note" instead of "card". */
  card: Pick<Card, "id" | "title" | "pinned"> & { kind?: CardKind; column_id?: string | null }
  boardId: string
  /** Adds “Open”; leave out where the note is already open. */
  onOpen?: () => void
  /** Adds Pin / Unpin; the note panel has its own pin button. */
  showPin?: boolean
  /** Runs just before the delete request, e.g. to stop the note's autosave. */
  beforeDelete?: () => void
  /** Runs after the card is gone, e.g. to leave its canvas page. */
  onDeleted?: () => void
  align?: "start" | "end"
  triggerClassName?: string
}

/** ⋯ menu for a card: Open · Pin · Delete…, with the delete confirmation. */
export function CardActions({
  card,
  boardId,
  onOpen,
  showPin = true,
  beforeDelete,
  onDeleted,
  align,
  triggerClassName,
}: CardActionsProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { mutate: updateCard } = useUpdateCard(boardId)
  const { mutate: deleteCard, isPending: deleting } = useDeleteCard(boardId)
  const noun = card.column_id === null ? "note" : "card"

  const actions: MenuAction[] = [
    ...(onOpen ? [{ label: "Open", icon: <PanelRightOpen />, onSelect: onOpen }] : []),
    ...(showPin
      ? [
          {
            label: card.pinned ? "Unpin" : "Pin to sidebar",
            icon: card.pinned ? <PinOff /> : <Pin />,
            onSelect: () => updateCard({ id: card.id, data: { pinned: !card.pinned } }),
          },
        ]
      : []),
    // Desktop app: a note in a small window that stays on top of other apps.
    ...(desktopApi.isDesktop() && card.kind !== "canvas"
      ? [{ label: "Stick to screen", icon: <StickyNote />, onSelect: () => void desktopApi.stickNote(card.id) }]
      : []),
    {
      label: `Delete ${noun}…`,
      icon: <Trash2 />,
      role: "delete",
      separatorBefore: !!onOpen || showPin || desktopApi.isDesktop(),
      onSelect: () => setConfirmDelete(true),
    },
  ]

  function handleDelete() {
    beforeDelete?.()
    deleteCard(card.id, {
      onSuccess: () => {
        setConfirmDelete(false)
        const ui = useUIStore.getState()
        if (ui.selectedCardId === card.id) ui.closeEditor()
        if (desktopApi.isDesktop()) void desktopApi.unstickNote(card.id)
        toast.success(`${noun === "note" ? "Note" : "Card"} “${card.title}” deleted`)
        onDeleted?.()
      },
    })
  }

  return (
    <>
      <ActionsMenu
        label={`${card.title} actions`}
        actions={actions}
        align={align}
        triggerClassName={triggerClassName}
      />
      <EventBoundary>
        <ConfirmDeleteDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={`Delete “${card.title}”?`}
          description={
            card.kind === "canvas"
              ? "This deletes the canvas and its notes. Links to it from other cards stop working. This can't be undone."
              : noun === "note"
                ? "This deletes the note. Links to it from other notes stop working. This can't be undone."
                : "This deletes the card and its note. Links to it from other notes stop working. This can't be undone."
          }
          confirmLabel={`Delete ${noun}`}
          onConfirm={handleDelete}
          pending={deleting}
        />
      </EventBoundary>
    </>
  )
}
