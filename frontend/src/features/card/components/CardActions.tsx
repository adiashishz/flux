import { useState } from "react"
import { PanelRightOpen, Pin, PinOff, Trash2 } from "lucide-react"
import { EventBoundary } from "@/components/common/EventBoundary"
import { ActionsMenu, type MenuAction } from "@/components/common/ActionsMenu"
import { ConfirmDeleteDialog } from "@/components/common/ConfirmDeleteDialog"
import { useDeleteCard, useUpdateCard } from "@/hooks/queries/useCards"
import { useUIStore } from "@/store/ui"
import { toast } from "@/store/toast"
import type { Card } from "@/types"

interface CardActionsProps {
  card: Pick<Card, "id" | "title" | "pinned">
  boardId: string
  /** Adds “Open”; leave out where the note is already open. */
  onOpen?: () => void
  /** Adds Pin / Unpin; the note panel has its own pin button. */
  showPin?: boolean
  /** Runs just before the delete request, e.g. to stop the note's autosave. */
  beforeDelete?: () => void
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
  align,
  triggerClassName,
}: CardActionsProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { mutate: updateCard } = useUpdateCard(boardId)
  const { mutate: deleteCard, isPending: deleting } = useDeleteCard(boardId)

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
    {
      label: "Delete card…",
      icon: <Trash2 />,
      role: "delete",
      separatorBefore: !!onOpen || showPin,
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
        toast.success(`Card “${card.title}” deleted`)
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
          description="This deletes the card and its note. Links to it from other notes stop working. This can't be undone."
          confirmLabel="Delete card"
          onConfirm={handleDelete}
          pending={deleting}
        />
      </EventBoundary>
    </>
  )
}
