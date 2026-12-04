import { Card } from "./components/Card"
import type { Card as CardType } from "@/types"

interface CardListProps {
  cards: CardType[]
  boardId: string
  activeCardId?: string
}

export function CardList({ cards, boardId, activeCardId }: CardListProps) {
  return (
    <div className="flex flex-col gap-2">
      {cards.map((card) => (
        <Card key={card.id} card={card} boardId={boardId} isBeingDragged={card.id === activeCardId} />
      ))}
    </div>
  )
}
