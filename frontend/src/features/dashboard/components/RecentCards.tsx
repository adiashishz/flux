import relativeTime from "@/utils/relativeTime"
import type { HomeCard } from "@/types"

/** Open cards, most recently edited first. */
export function RecentCards({ cards, onOpen }: { cards: HomeCard[]; onOpen: (card: HomeCard) => void }) {
  return (
    <section aria-labelledby="recent-h" className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
        <h2 id="recent-h" className="flex-1 text-[15px] font-semibold tracking-[-0.01em] text-text">
          Recently edited
        </h2>
        <span className="text-[12.5px] text-text-3">open cards</span>
      </div>
      {cards.length === 0 ? (
        <p className="px-2.5 text-sm text-text-3">Nothing open.</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {cards.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => onOpen(card)}
                className="flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-hover"
              >
                <span className="text-[13.5px] leading-[1.4] font-medium text-text">{card.title}</span>
                <span className="text-xs text-text-3">
                  {card.board_title} · {relativeTime(card.updated_at)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
