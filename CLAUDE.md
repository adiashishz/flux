# Flux — Claude Code Instructions

## Project

Flux is a lightweight productivity workspace: workspaces → boards → columns → cards → markdown notes.
Personal boards (no workspace) live under "My Boards".
Location: `/home/skrrt/coding/flux`
**Philosophy:** fast, minimal, maintainable, server-first.
Backend is the single source of truth. Reference patterns from alpha7 at `/home/skrrt/code/alpha7` (same stack, same developer).

---

## ⚠️ Hard Rules — Do Not Deviate

1. **APIView pattern only** — never `ModelViewSet` or `DefaultRouter`
2. **Integer positions** (1000, 2000, 3000) — never FloatField
3. **Backend calculates all positions** via `CardService.move_card()` — frontend only sends `card_id`, `source_column_id`, `destination_column_id`, `destination_index`
4. **EditorPanel stays mounted** in `AppLayout` at all times (conditionally visible, never unmounted). On `/notes/:cardId` it is the note's page (the URL picks the card; `NotePage` renders nothing itself)
5. **No ViewSets** — each endpoint is a separate `APIView` subclass
6. **Tailwind v4** — `@tailwindcss/vite` plugin, theme in `src/index.css` `@theme {}` block, NO `tailwind.config.js`
7. **shadcn/ui** — do not import `@radix-ui` directly in feature code; all primitives via `src/components/ui/`
8. **Top-down data flow** — only `HomePage`, `DashboardPage`, `WorkspaceList`, `BoardList` (workspace pages), `BoardView`, `CanvasPage`, `StickyPage`, `Sidebar`, `EditorPanel`, `SearchDialog`, `AIPanel` and `SettingsPage` (the desktop parts over IPC) fetch data; all other components receive props
9. **Zustand for UI state only** — `selectedCardId`, `editorPanelOpen`, `editorMode` (`peek` | `focus`), `sidebarOpen`, `searchOpen`, `aiPanelOpen`, `aiPendingPrompt` (search → Ask AI hand-off), `isDragging`, `theme` (`system` | `light` | `dark`, kept in localStorage). All data comes from the API. Toasts have their own small store, `store/toast.ts` (`toast.success` / `toast.error`).
10. **3-layer API pattern** — `services/api.ts` → `services/*Api.ts` → `hooks/queries/use*.ts`. No business logic in hooks or services.

---

## Tech Stack

| Tool | Version |
|------|---------|
| Python | >=3.12 (uv) |
| Django | 6.0+ |
| DRF | 3.15+ |
| psycopg | 3.2+ (binary) |
| PostgreSQL | 16 with pgvector (`pgvector/pgvector:pg16`) |
| Celery + Redis | Redis is the broker only (not an app cache) |
| fastembed | local ONNX embeddings, `BAAI/bge-small-en-v1.5` (384 dims) |
| Node | 22 |
| pnpm | 10.32.1 |
| React | 19.x |
| Vite | 8.x |
| Tailwind | v4 (via @tailwindcss/vite) |
| @tanstack/react-query | v5 |
| zustand | latest |
| axios | latest |
| @dnd-kit/sortable | ^10.0.0 |
| shadcn/ui | latest (Tailwind v4 compatible) |

---

## Running Locally

### Docker (Postgres + Redis)
```bash
cd ~/coding/flux
make dev                    # postgres (pgvector) on :5434, redis on :6380
make down                   # stop
```

### Backend
```bash
cd ~/coding/flux/backend
uv run python manage.py runserver 7000          # API on :7000
uv run python manage.py makemigrations          # only when models change
uv run python manage.py migrate                 # only when models change
uv run python manage.py embed_cards             # backfill card embeddings (first run downloads the model)
uv run python manage.py seed_demo               # or: make seed — demo data from the redesign mockups (--clear removes it)
uv run celery -A config worker -l info          # or: make worker (embeds cards after saves)
uv run pytest                                   # or: make test (needs make dev first)
```

### Frontend
```bash
cd ~/coding/flux/frontend
pnpm dev                    # app on :3000
```

API docs: http://localhost:7000/api/docs/

### Desktop app (Fedora, see `docs/desktop-app.md`)
```bash
make desktop             # frontend (--mode desktop) → PyInstaller backend → RPM in desktop/dist/
make desktop-install     # sudo dnf install the RPM
make desktop-dev         # Electron against `uv run python desktop_main.py` (no PyInstaller), data in ~/.local/share/flux-dev
make desktop-seed        # demo data into ~/.local/share/flux-dev (the installed app's ~/.local/share/flux has the real notes)
make desktop-import      # copy the Docker Postgres boards into ~/.local/share/flux
make test-sqlite         # backend tests on SQLite, the desktop database
```

---

## Backend — Key Notes

- **Postgres port:** 5434 (mapped from container's 5432)
- **DRF auth disabled** — `DEFAULT_AUTHENTICATION_CLASSES: []`, `DEFAULT_PERMISSION_CLASSES: [AllowAny]` in both `base.py` and `development.py`
- **`django.contrib.auth` in INSTALLED_APPS** — required by DRF even with auth disabled
- **Settings module:** `DJANGO_SETTINGS_MODULE=config.settings.development` (set in `.env`)
- **Tags and links:** `Tag` is global (names unique ignoring case); cards take `tag_ids`. Notes link to cards with the TipTap node `noteLink` (`attrs.cardId`, `attrs.label`); `CardService.update_card` rebuilds `CardLink` rows from the note on every save. `GET /cards/lookup/?ids=` gives live titles and `GET /cards/:id/backlinks/` the "Linked from" list. Keep the `noteLink` node when changing the editor schema, or saved links break.
- **Workspaces and boards:** `Workspace.color` uses the tag palette (`constants.COLORS`). Boards are created through `BoardService.create_board` (`template`: `empty` by default, `simple` adds To do / In progress / Done) and updated through `BoardService.update_board` (`pinned` sets `pinned_at`, like cards). `GET /api/v1/boards/pinned/` feeds the sidebar's Pinned section with pinned cards.
- **Dashboard:** `GET /api/v1/dashboard/` (`selectors/dashboard_selectors.py`) also carries the open-card lists and summary sentence that used to be on Home: `summary`, `due` (this week, overdue included), `recent`, `quiet` (14+ days untouched). Card status comes from the column title (`constants.column_status`: Done, Review, In progress, else To do). Status colours are the `--color-status-*` tokens, checked with the dataviz palette validator.
- **Home:** `GET /api/v1/home/` (`selectors/home_selectors.py`) returns `today`, every board (with columns, for quick capture) and the standalone notes (most recently edited first). "Open" cards are those not in a done column — `apps/workspace/constants.py` (`DONE_COLUMN_TITLES`, shared with plan-my-week). Board list endpoints annotate `card_count` / `done_count` / `last_activity_at` via `board_selectors.with_progress`.
- **Standalone notes:** a card with `column = None` (Sidebar → Notes, `/notes/:cardId`). `GET/POST /api/v1/notes/` (`CardService.create_note`, `card_selectors.list_notes`); edit, pin and delete through `/cards/:id/` like any card. Payloads give `column_id` / `column_title` / `board_id` / `board_title` / `workspace_id` as null for them (`card_selectors.card_location` for hand-built dicts); the frontend labels them with `utils/cardPlace.ts` and `useOpenCard` routes them to their page. They can't be moved to a board yet and the dashboard (`open_cards`) leaves them out. Anything new that reads `card.column` must handle None.
- **Canvas cards:** `Card.kind` is `note` (default) or `canvas`, fixed at create. A canvas card keeps its whiteboard in `Card.canvas`: `{version: 1, nodes, edges, viewport}` in React Flow's shape (nodes `{id, type, position, width?, height?, parentId?, data}`, edges `{id, source, target, sourceHandle?, targetHandle?, data}`), validated by `services/canvas_content.py` (2,000 nodes, 4,000 edges, 1 MB). The card's note still works (Notes opens the panel). Preview is the note text, else the canvas labels; any node with `data.cardId` becomes a `CardLink`; labels go into search and embeddings. `kind` comes with every card payload (board detail, pinned, home, lookup, backlinks, search) so clicks can route to the canvas; board detail never sends `canvas`. `POST /api/v1/ai/diagrams/` (`apps/ai/services/diagram.py`) returns a diagram (`title`, `nodes`, `edges`) and saves nothing: the client lays it out and inserts it.
- **Sticky notes (desktop app):** a note in a small always-on-top window (`desktop/src/stickies.ts`, frontend route `/sticky/:cardId` outside `AppLayout`, `features/sticky/StickyPage.tsx`). A sticky stays on its workspace unless its layers button shows it on every workspace (`setVisibleOnAllWorkspaces`, saved per sticky in `stickies.json`; X11 and macOS only). Stuck notes are read only in the main window (`useStickies`), which refreshes from `flux:card-saved` and handles "Open in Flux" (`hooks/useDesktopSync.ts`, mounted in `AppLayout`). On a Wayland session `desktop/src/main.ts` relaunches once with `--ozone-platform=x11`, because GNOME ignores always-on-top for Wayland windows (`FLUX_NATIVE_WAYLAND=1` opts out). See `docs/desktop-app.md`.
- **MCP connector (desktop app):** `desktop_main.py` serves `/mcp` next to Django (`apps/ai/mcp_server.py`, the `mcp` SDK, stateless Streamable HTTP) for Claude Code, behind its own key (`MCP_KEY`, `~/.local/share/flux/mcp_key`; the per-launch token doesn't open it). Tools: `CONNECTOR_TOOLS` in `apps/ai/tools.py` (the assistant's minus `delete_card`, plus `list_notes`, `read_card`, `create_note`, `write_note`). Notes go out as Markdown (`note_content.tiptap_to_markdown`) and come back through `services/note_markdown.py` (markdown-it; `[[Title]]` back to `noteLink`). Settings → Connectors (`GET/PATCH /api/v1/ai/connector/`) shows the command, the on/off switch and the last use (`connector_state.py`, `connector.json`); the app polls it to refresh after Claude writes (`hooks/useConnectorWrites.ts`). See `docs/mcp.md`.
- **Dictation (desktop app):** `apps/ai/services/voice.py` (models `live` (Nemotron streaming, sherpa-onnx), `small.en` / `base.en` (faster-whisper), downloaded into `DATA_DIR/models/whisper`, settings in `voice.json`) behind `/api/v1/ai/voice/…` (`VOICE_ENABLED`, desktop settings only). The Whisper prompt carries Flux's words (`voice.vocabulary()`). Transcription runs off the shared ASGI thread (streamed response, `thread_sensitive=False`). Live dictation is a WebSocket outside Django (`apps/ai/voice_socket.py`, wrapped in `desktop_main.py`; session in `services/voice_live.py`) sending `partial` / `final` events. Frontend: `useDictation` (+ `liveDictation.ts`, `extensions/DictationPreview.ts` for the dimmed words) + `DictationControl` in `TipTapEditor` (the `dictation` prop, passed by EditorPanel and StickyPage), `/dictate`, `Ctrl+Shift+D` (tap, or hold to talk: `dictationKey.ts`, a window listener in `TipTapEditor`), Settings → Voice. TipTap deep-merges `configure()` options into an extension's defaults, which copies a plain object such as a React ref: default ref options to `null`. See `docs/voice.md`.
- **Desktop app:** `config.settings.desktop` (SQLite in `~/.local/share/flux`, `BACKGROUND_TASKS = "thread"`, `VECTOR_BACKEND = "numpy"`, `DesktopTokenMiddleware`, Django serves `frontend/dist`). Entry point `backend/desktop_main.py`, served by uvicorn (ASGI). Queue background work with `apps.core.background.enqueue(task, …)`, never `task.delay()`. Anything Postgres-only needs a SQLite path too; `make test-sqlite` must stay green. Modules Django loads by name may need a hidden import in `backend/flux-backend.spec`.
- **Service layer:** card create, update, and delete live in `CardService` (not in the views), so the HTTP API and the AI tools share one code path
- **`apps/ai`:** `CardEmbedding` (pgvector, HNSW cosine index), `GET /api/v1/ai/search/?q=`, Celery task `embed_card` queued after commit by a `post_save` signal. Embeddings are skipped when the text hash and model are unchanged. A broker outage is logged and never fails a card save.
- **Assistant:** `POST /api/v1/ai/chat/` streams SSE from a tool-use loop (`apps/ai/services/chat.py`, tools in `apps/ai/tools.py`). Off unless `AI_ENABLED=true` and a provider is configured (`AI_PROVIDER`: anthropic, gemini, groq, openrouter, mistral, ollama, openai_compatible; model vendors sit behind `apps/ai/services/providers/`). `POST /api/v1/ai/check/` is Settings → AI → Test (one short call, reports the latency; only the desktop app may send unsaved settings). Also `POST /api/v1/ai/plans/` (plan my week as a Celery job) and `manage.py run_evals` (`make eval`). See `docs/ai-assistant.md`.
- **Tests:** `uv run pytest` (pytest-django + factory_boy). `AI_EMBEDDINGS_ENABLED` is forced off in `conftest.py`. Frontend: `pnpm test` (vitest) for the SSE parser, chat reducer and the canvas helpers (history, serialize, layout, placement, export).
- **Env examples:** `backend/.env.example` and `docker/.env.example`. Copy to `.env` locally.

---

## Frontend — Key Notes

- **shadcn `components.json`** — aliases use `src/` prefix (not `@/`). Do not change.
- **shadcn component imports** use `@/lib/utils` — do not edit these imports
- **`src/lib/utils.ts`** — re-export shim for shadcn compat only, do not add logic here
- **Tailwind v4** — no `tailwind.config.js`, all tokens in `src/index.css` `@theme {}` block. Tailwind only emits an `@theme` variable when a utility uses it, so tokens read only through `var()` (the canvas shape colours) go in the plain `:root {}` block next to it
- **Colour tokens only** — use semantic classes (`bg-bg`, `bg-surface`, `bg-sidebar`, `bg-canvas`, `border-border`, `bg-hover`, `text-text` / `text-text-2` / `text-text-3`, `bg-brand` / `text-brand-ink` / `bg-brand-soft`, `bg-ink` + `text-on-ink` for primary buttons). Never hard-code hex or `slate-*` / `teal-*`. Dark values live under `:root[data-theme="dark"]`; the `dark:` variant keys off `data-theme` (set by `useApplyTheme` and a pre-paint script in `index.html`). shadcn's `accent` token means hover background — the brand colour is `brand`.
- **Dialogs, menus, toasts** — every modal uses `ui/dialog` (or `ui/alert-dialog` for confirmations) with the pieces in `components/common/` (`dialogParts`, `ConfirmDeleteDialog`, `ActionsMenu` for ⋯ menus with F2 / ⌫, `InlineRenameInput`, `WorkspaceTile`, `ColorSwatches`, `Toaster`). Every delete goes through `ConfirmDeleteDialog`. Failed mutations toast globally from the `MutationCache` in `app/providers.tsx`; set `meta: { silentError: true }` when a mutation shows its own error, `noRetry` when re-sending would be unsafe. Dialogs and menus rendered inside a clickable or draggable row go in an `EventBoundary`: portalled React events still bubble to the row. Never stop Escape from propagating — base-ui closes popups from a document listener.
- **Settings** — `/settings` (`features/settings/`), tabs General / AI / Voice and Connectors (desktop app only) / Shortcuts / About in the URL (`?tab=ai`); `⌘/Ctrl+,` opens it (`AppLayout`). Web and desktop share it; the AI form, start at login and the file paths only show in the desktop app (`isDesktop()`). "Open Flux to: Last board" is a loader on the root route (`startPage.ts`, first load only). A new keyboard shortcut also goes in `features/settings/shortcuts.ts`. `ui/tabs` and `ui/switch` are the base-ui primitives. The logo is `components/layout/FluxMark.tsx`, the "Night crystal" mark (a glowing wave on a near-black tile): `public/favicon.svg` (heavier strokes, 32px and below) and `public/logo.svg`; the desktop icons are `desktop/resources/icons/` (16–1024 px) and `resources/icon.png` (the window).
- **Canvas** — `features/canvas/` on React Flow (`@xyflow/react` v13: `onNodesChange` gets a changeset, use `changes.applyTo(nodes)`). Undo/redo keeps whole-canvas snapshots committed when an edit finishes, not on every pointer move. Autosave is 800ms like notes and sends `canvas` only. Open cards with `useOpenCard` (canvas cards go to their URL). Keyboard handlers in nodes stop propagation for every key but Escape.
- **Note panel** — `EditorPanel` floats over the board in `peek` mode (no scrim, board stays draggable) and fills the window in `focus` mode. Esc: focus → peek → closed; `⌘/Ctrl+Shift+F` toggles focus. In peek, a click outside the panel closes it, unless the click opened a card (counted by `editorOpenCount()` in `store/ui.ts`, so call `openEditor()` whenever a card opens), landed in a menu, dialog or toast, or ended a drag.
- **Sidebar** — collapsed, it's an icon rail (Search, Dashboard, Home, Ask AI, Settings, at the same heights as the full sidebar's rows). Resting the pointer on the rail slides the full sidebar out over the page; it slides back when the pointer leaves, unless a menu, dialog or rename started from it is open.
- **Vite proxy** — `/api` → `http://localhost:7000` (set in `vite.config.ts`)
- **EditorPanel auto-save** — debounced 800ms, sends `content_markdown` only. The server derives `content_preview` (plain text, 200 chars) and `checklist_done` / `checklist_total` from the TipTap JSON in `CardService.update_card` (`apps/workspace/services/note_content.py`)
- **Editor content format** — stored as **TipTap JSON** (`editor.getJSON()` serialised to string) in the `content_markdown` DB field. The field name is legacy; the value is always JSON now. Loading: tries `JSON.parse` first (new format), falls back to `@tiptap/markdown` `manager.parse()` for older markdown content. Do **not** switch back to markdown storage — JSON preserves all structure (empty list items, blank paragraphs) that markdown cannot round-trip.

---

## Frontend Structure

```
frontend/src/
├── app/                         ← RouterProvider, Providers
├── features/
│   ├── workspace/
│   │   ├── WorkspaceList.tsx    ← DATA OWNER
│   │   └── components/
│   │       ├── WorkspaceDialog.tsx   ← new + edit (name, colour)
│   │       └── WorkspaceActions.tsx  ← ⋯ menu + its dialogs
│   ├── board/
│   │   ├── BoardList.tsx        ← DATA OWNER (personal + workspace mode)
│   │   ├── BoardView.tsx        ← DATA OWNER
│   │   └── components/
│   │       ├── BoardDialog.tsx       ← new + edit
│   │       └── BoardActions.tsx      ← ⋯ menu + its dialogs
│   ├── column/
│   │   ├── Column.tsx
│   │   └── components/AddColumnButton.tsx
│   ├── card/
│   │   ├── CardList.tsx
│   │   └── components/Card.tsx, CardActions.tsx
│   ├── canvas/
│   │   ├── CanvasPage.tsx       ← DATA OWNER (canvas card, autosave)
│   │   ├── components/          ← Whiteboard, ToolBar, StyleBar, CanvasTopBar, DiagramDialog, CardPicker
│   │   ├── nodes/, edges/       ← React Flow node and edge types
│   │   └── model, serialize, history, placement, layout (dagre), export
│   ├── editor/
│   │   ├── EditorPanel.tsx      ← DATA OWNER (always mounted)
│   │   └── components/
│   └── settings/
│       ├── SettingsPage.tsx     ← DATA OWNER (tabs; desktop settings over IPC)
│       ├── components/          ← GeneralTab, AiTab, VoiceTab, ConnectorsTab, ShortcutsTab, AboutTab, SettingsParts
│       └── providers, shortcuts, startPage
├── components/
│   ├── ui/                      ← shadcn primitives only
│   ├── common/                  ← shared dialog/menu/toast pieces (see Frontend notes)
│   └── layout/                  ← AppLayout, Sidebar, Toolbar
├── services/
│   ├── api.ts                   ← axios instance
│   ├── workspacesApi.ts
│   ├── boardsApi.ts
│   └── cardsApi.ts
├── hooks/
│   ├── useDebounce.ts
│   └── queries/
│       ├── useWorkspaces.ts
│       ├── useBoards.ts
│       └── useCards.ts
├── store/ui.ts, toast.ts        ← Zustand UI state only
├── utils/                       ← cn, formatDate, relativeTime
├── lib/utils.ts                 ← shadcn re-export shim
├── types/index.ts
└── routes/index.tsx
```

The Electron shell lives in `desktop/` at the repo root (`src/main.ts` starts the backend and the window, `backend.ts` the process, `settings.ts` the AI settings with the key in `safeStorage`, `preload.ts` the `window.fluxDesktop` bridge that `services/desktopApi.ts` wraps; `electron-builder.yml` makes the RPM).

### Routes
```
/                                → HomePage (New note / New board, quick capture into a note or any open column, boards, notes)
/dashboard                       → DashboardPage (date, greeting and summary sentence, stat tiles, this week, recently edited, gone quiet, status bars per workspace, board grid/list)
/boards                          → redirect to /dashboard
/boards/:id                      → BoardView (personal board)
/workspaces                      → WorkspaceList
/workspaces/:workspaceId         → BoardList (that workspace's boards, drag to reorder)
/workspaces/:workspaceId/boards/:id → BoardView
/settings                        → SettingsPage (?tab=general | ai | voice | connectors | shortcuts | about)
/notes/:cardId                   → NotePage (a standalone note, full page; the EditorPanel draws it)
/sticky/:cardId                  → StickyPage (desktop app: a note stuck to the screen; outside AppLayout)
/boards/:id/canvas/:cardId        → CanvasPage (a canvas card, personal or workspace board; Back returns to the board)
```

---

## Context Mockups

Design reference (read before any UI changes):
- `context/mockup.png` — visual reference
- `context/mockup.html` — layout/spacing reference. Do NOT copy HTML literally into React.

---

## Future Plans

Planned features and ideas that are **not yet being built** live in `FUTURE_PLANS.md` at the project root. Read it before suggesting new features — the idea may already be scoped there. Add new ideas to that file rather than implementing them speculatively.
