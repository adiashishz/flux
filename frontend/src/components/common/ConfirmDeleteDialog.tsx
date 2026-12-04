import { useRef, type ReactNode } from "react"
import { Trash2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

interface ConfirmDeleteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** e.g. Delete “Brand Refresh”? */
  title: string
  /** Says what goes with it, e.g. “its 4 columns and 12 cards”. */
  description: ReactNode
  confirmLabel: string
  onConfirm: () => void
  pending?: boolean
}

/** One confirmation for every delete. Focus starts on Cancel so Enter never deletes by accident. */
export function ConfirmDeleteDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  pending = false,
}: ConfirmDeleteDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent initialFocus={cancelRef}>
        <span
          aria-hidden="true"
          className="grid size-10 place-items-center rounded-[11px] bg-danger-soft text-danger-ink"
        >
          <Trash2 size={19} strokeWidth={1.8} />
        </span>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button
            ref={cancelRef}
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-9 rounded-[9px] border-border-strong px-3.5 text-[13.5px]"
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            disabled={pending}
            className="h-9 rounded-[9px] px-3.5 text-[13.5px]"
          >
            {pending ? "Deleting…" : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Bold count phrase for delete descriptions, e.g. count(4, "column") → “4 columns”. */
export function count(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? "" : "s"}`
}

export function Strong({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-text">{children}</strong>
}
