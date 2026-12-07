import { useEffect, useRef } from "react"
import { Link } from "react-router-dom"
import { CalendarDays, RotateCcw, Sparkles, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { useUIStore } from "@/store/ui"
import { isDesktop } from "@/services/desktopApi"
import { useAssistantChat } from "@/hooks/useAssistantChat"
import { usePlanWeek } from "@/hooks/usePlanWeek"
import { useAiStatus } from "@/hooks/queries/useAiStatus"
import { useBoard } from "@/hooks/queries/useBoards"
import { useCurrentBoardId } from "@/hooks/useCurrentBoardId"
import { ChatInput } from "./components/ChatInput"
import { ChatMessageView } from "./components/ChatMessageView"
import { PlanRunCard } from "./components/PlanRunCard"
import { isActive } from "./planState"
import { isReady, modelLabel, statusProblem } from "./statusLabel"

const SUGGESTIONS = [
  "What is on this board?",
  "Find cards about invoices",
  "Create a card called Review PRs in the first column",
]

export function AIPanel() {
  const open = useUIStore((s) => s.aiPanelOpen)
  const setOpen = useUIStore((s) => s.setAiPanelOpen)
  const boardId = useCurrentBoardId()
  const { messages, streaming, send, stop, reset, confirmDelete, cancelDelete } = useAssistantChat(boardId)
  const { data: status } = useAiStatus(open)
  const ready = isReady(status)
  const problem = statusProblem(status)
  const plan = usePlanWeek(boardId)
  const setSelectedCard = useUIStore((s) => s.setSelectedCard)
  const openEditor = useUIStore((s) => s.openEditor)
  const pendingPrompt = useUIStore((s) => s.aiPendingPrompt)
  const clearPendingPrompt = useUIStore((s) => s.clearAiPendingPrompt)
  const { data: board } = useBoard(boardId ?? "")
  const endRef = useRef<HTMLDivElement>(null)

  // Cmd/Ctrl+J toggles the panel from anywhere (listed in features/settings/shortcuts.ts).
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "j") {
        e.preventDefault()
        const state = useUIStore.getState()
        state.setAiPanelOpen(!state.aiPanelOpen)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  // A question handed over from search (Ask AI row) is sent once the assistant is ready.
  useEffect(() => {
    if (!open || !pendingPrompt || !ready || streaming) return
    clearPendingPrompt()
    send(pendingPrompt)
  }, [open, pendingPrompt, ready, streaming, send, clearPendingPrompt])

  function openPlanCard(cardId: string) {
    setSelectedCard(cardId)
    openEditor()
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
  }, [messages, plan.run])

  return (
    <aside
      aria-label="Ask AI"
      inert={!open}
      className={cn(
        "relative z-20 flex h-screen shrink-0 flex-col overflow-hidden bg-sidebar transition-[width] duration-300",
        open ? "w-[420px] border-l border-border" : "w-0"
      )}
    >
      <div className="flex h-full w-[420px] flex-col">
        <div className="flex h-13 shrink-0 items-center gap-1.5 border-b border-border pr-3 pl-4.5">
          <Sparkles size={16} className="text-brand" aria-hidden="true" />
          <h2 className="flex-1 text-sm font-semibold text-text">Ask AI</h2>
          {boardId && (
            <button
              onClick={() => plan.start()}
              disabled={!ready || plan.starting || isActive(plan.run)}
              className="flex h-7 items-center gap-1.5 rounded-[7px] border border-border px-2.5 text-[12.5px] text-text transition-colors hover:bg-hover disabled:opacity-40"
              title="Pick the cards that matter and spread them over the week"
            >
              <CalendarDays size={13} aria-hidden="true" />
              Plan my week
            </button>
          )}
          <button
            onClick={reset}
            disabled={messages.length === 0}
            aria-label="New conversation"
            title="New conversation"
            className="grid size-7 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text disabled:opacity-40"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={() => setOpen(false)}
            aria-label="Close"
            title="Close"
            className="grid size-7 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text"
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4.5 py-5 text-sm leading-relaxed">
          {messages.length === 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-text-2">Ask about your boards, or have me change them.</p>
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => send(suggestion)}
                  disabled={!ready}
                  className="rounded-lg border border-border bg-raised px-3 py-2 text-left text-sm text-text-2 transition-colors hover:bg-hover hover:text-text disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-4.5">
              {messages.map((message) => (
                <ChatMessageView
                  key={message.id}
                  message={message}
                  onConfirmDelete={(confirmation) => confirmDelete(message.id, confirmation)}
                  onCancelDelete={(confirmation) => cancelDelete(message.id, confirmation)}
                />
              ))}
            </div>
          )}
          {(plan.run || plan.starting || plan.error) && (
            <div className="mt-4">
              <PlanRunCard
                run={plan.run}
                starting={plan.starting}
                error={plan.error}
                onOpenCard={openPlanCard}
                onRetry={() => plan.start()}
                onDismiss={plan.dismiss}
              />
            </div>
          )}
          <div ref={endRef} />
        </div>

        {problem && (
          <p className="mx-3.5 mb-1 rounded-lg border border-warning-border bg-warning-soft px-3 py-2 text-xs text-warning-ink">
            {/* The desktop app sets AI up in Settings; the server's message talks about environment variables. */}
            {isDesktop() ? "AI is off or not set up yet." : problem}{" "}
            <Link to="/settings?tab=ai" className="font-medium underline underline-offset-2">
              Open AI settings
            </Link>
          </p>
        )}
        <ChatInput
          streaming={streaming}
          disabled={!ready}
          scopeLabel={board ? `Scoped to ${board.title}` : "All boards"}
          onSend={send}
          onStop={stop}
        />
        {modelLabel(status) && (
          <p className="-mt-2 px-4.5 pb-3 text-[11px] text-text-3" title="Set with AI_PROVIDER and AI_MODEL on the server">
            Model: {modelLabel(status)}
          </p>
        )}
      </div>
    </aside>
  )
}
