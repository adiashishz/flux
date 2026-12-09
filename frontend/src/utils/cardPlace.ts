import type { CardPlace } from "@/types"

/** "Board · Column" for a card on a board, "Note" for a standalone note. */
export function cardPlace(card: Pick<CardPlace, "board_title" | "column_title">): string {
  return card.board_title ? `${card.board_title} · ${card.column_title}` : "Note"
}
