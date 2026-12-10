# Flux — Future Plans

This file tracks features and ideas planned for future development. Items marked _(in progress)_ are being built on `feature/ai-assistant`.

---

## AI Assistant _(in progress)_

- **Phase 1 (done):** semantic search over cards with pgvector (`GET /api/v1/ai/search/`), local embeddings, Celery + Redis indexing, first backend tests. The score cutoff `AI_SEARCH_MIN_SCORE` is uncalibrated until the Phase 3 eval.
- **Phase 2 (done):** tool calling assistant with SSE streaming (create, update, move cards; deletes need confirmation). See `docs/ai-assistant.md`.
- **Phase 3 (done):** plan-my-week agent and an eval harness (recall@5, MRR, cutoff sweep, tool-call accuracy with `--live`). Model vendors are pluggable (Anthropic, Gemini, Ollama, Groq, OpenRouter, Mistral, any OpenAI compatible server). Next: grow the eval corpus with real cards, run `--live` per provider and compare.
- AI endpoints have no per-user scoping until the auth work below lands.

---

## Redesign _(in progress)_

Design reference: the "Flux Redesign" canvas (Board view, Note open, Home, ⌘K search, Dark + Ask AI, Focus mode).

- **Phase 1 (done):** colour tokens + dark mode (System / Light / Dark), new wave logo, light sidebar with workspace → board tree, board header/toolbar, card restyle, command-palette search with match bars and an "Ask AI" hand-off, AI panel restyle.
- **Phase 2 (done):** floating note panel (no scrim), status pill that moves the card between columns, live checklist progress, save indicator, word count, focus mode.
- **Phase 3 (done):** `due_date` (calendar popover + quick picks in the note, coloured chip on cards), pins (`pinned_at`; pin button in the note header, sidebar "Pinned" section, `GET /api/v1/cards/pinned/`), checklist counts computed on save and shown on cards as `2/4` + bar. The server now writes `content_preview` as plain text (it used to store raw JSON); migration `0007` backfilled old cards. Board detail now returns `workspace_id` and `description`. Ask AI can set due dates and pin cards. Column colours were skipped.
- **Phase 4 (done):** Home at `/` from one endpoint (`GET /api/v1/home/`): greeting + summary sentence, quick capture into any open column (last destination remembered), This week = open cards due in the next 7 days across all boards (overdue first; no AI call — plan-my-week stays per board), boards as rows with progress (also on My Boards and workspace pages), In progress = recently edited open cards, Gone quiet = open and untouched for 14+ days.
- **Phase 4b (done): Dashboard** (was My Boards) at `/dashboard`, from the canvas's "My Boards — dashboard": stat tiles, "Where things stand" status bars per workspace (with a table view), due this week, every board as cards or rows with workspace tabs and sorting. Gaps for later: plan-my-week across boards (the button only opens the chosen board with Ask AI), manual board order on the dashboard (still possible on workspace pages), letting users set a column's status instead of inferring it from its name.
- **Phase 5 (done):** tags shared across boards (chips on cards, picker in the note, board filter; Ask AI can set them), `[[` note links as live chips with a "Linked from" section (`CardLink`, rebuilt on save), and a `/` slash menu for blocks, links and the due date. Gap: "Ask AI to write" in the slash menu needs an assistant tool that can edit notes safely.
- **Phase 6a (done): Dialogs & menus**, from the canvas's "Dialogs & menus" board: one dialog shell (16px radius, no footer band, ink primary, Enter submits), New/Edit workspace with a colour (`Workspace.color`, same palette as tags; migration `0010` spread existing workspaces over four colours), one New/Edit board dialog with a "Start with" template (`template: "simple"` creates To do / In progress / Done), red delete confirmations that say what goes with it (boards, columns, workspaces, cards — deletes used to be instant), one ⋯ menu everywhere (Rename F2 · Edit details · Pin · Delete… ⌫) including a hover menu on kanban cards, inline rename in the sidebar, column headers and the board title, pinned boards in the sidebar (`Board.pinned_at`, `GET /api/v1/boards/pinned/`), and toasts (bottom centre; success hides after 5s, errors stay; every failed save now says so, with Retry for network/server errors). Gaps: **move a board to another workspace** (in the design's menu; needs a cross-workspace move in `BoardService`), **undo for deletes** (would need soft delete), and an offline notice (React Query pauses saves while the browser is offline instead of failing them).
- **Phase 6b (done): Canvas card**, from the canvas's "Canvas card — whiteboard" board: a second kind of card (`Card.kind` = `note` | `canvas`, migration `0011`) whose whiteboard lives in `Card.canvas` (a versioned React Flow doc, validated in `services/canvas_content.py`) and opens full page at `/boards/:id/canvas/:cardId`. React Flow (`@xyflow/react`) with a tool bar (select, hand, rectangle, ellipse, diamond, arrow, draw, text, sticky, frame, link a card), a style bar (colour, fill, dashed, stroke width, text size), labelled arrows, frames that adopt what's drawn inside them, undo/redo, zoom, a minimap, PNG / SVG export, Notes (the note panel over the canvas) and **Diagram with AI** (`POST /api/v1/ai/diagrams/`, laid out with dagre into a frame, one undo removes it). Canvas labels feed the card preview, search and embeddings; linked cards become backlinks. New card is a split button (Note / Canvas) and the column ⋯ menu has "New canvas". Gaps: **the Image tool** (needs uploads, see `POST /api/v1/uploads/` below), **copy / paste / duplicate** of shapes, **real-time collaboration**, and **assistant tools that edit canvases** (Ask AI can read canvas text through search but not draw).
- **Home / Dashboard split and standalone notes (done):** Home lists boards and notes side by side (title, counts, New note / New board, quick capture into a new note or any open column, nothing preselected); the greeting, summary sentence, This week, Recently edited and Gone quiet moved to the Dashboard. **Notes** are cards on no board (`Card.column` null, migration `0012`): `GET/POST /api/v1/notes/`, a Notes section in the sidebar, a full page at `/notes/:cardId` (the EditorPanel fills the main column). They link, pin, tag, search and delete like cards; the dashboard leaves them out. Gaps: **move a note into a board / turn a card into a note** (`CardService.move_card` refuses notes today), **canvas notes** (notes are `kind=note` only), and an Ask AI tool to create notes.
- **Sticky notes (done, desktop app):** stick any note or board card to the screen in a small always-on-top window that reopens after a restart; the main window shows it read only meanwhile. On Wayland the app runs under XWayland for this. Gaps: a keyboard shortcut (`Ctrl+Shift+S` is strikethrough in the editor), collapsing a sticky to its title bar, transparency, and canvas cards. No web version planned.
- **MCP connector (done, desktop app):** Claude Code can read and write boards and notes through a local MCP server at `127.0.0.1:47800/mcp`, with its own key, an on/off switch and "Last used" in Settings → Connectors (see `docs/mcp.md`). Notes go out as Markdown and come back as TipTap JSON, `[[Title]]` links included. The app refreshes, and reloads an open note, within about 4 seconds of a write. Gaps: **`stick_note` / `unstick_note`** (the backend records the request and the main window opens the sticky through the same polling; only while the main window is open), **claude.ai and ChatGPT** (they connect from their own servers: a public URL through an ngrok tunnel with the key in the path, or a hosted Flux with OAuth once Auth & Sync exists), **delete** through the connector (it would need a confirmation the app can show), paging for `list_notes` past 100 notes, and tables and images in notes (the editor has neither).

- **Dictation (done, desktop app):** speech to text in notes on this computer with faster-whisper (Accurate `small.en` / Fast `base.en`) or the Live model (downloaded from Settings → Voice), steered by Flux's own words (tags, workspace and board names, recent titles, extra words). Mic in the note toolbar, `Ctrl+Shift+D` (tap, or hold to talk), `/dictate`; also in stickies. See `docs/voice.md`. **Live** (Nemotron streaming through sherpa-onnx, over a WebSocket) shows the words while you speak. Gaps: **cloud speech to text with your own API key** (scoped below, not started), **Flux's words for Live** (sherpa-onnx hotwords need beam search and a BPE vocabulary the export lacks), **spoken punctuation and commands** ("new line", "colon"; careful, "column" is a Kanban word), other languages, dictating into a card title or Ask AI, and the web app (it would need a server-side model or a cloud provider).
  - **Cloud dictation (scoped, to discuss before building):** paste a speech-to-text API key in Settings → Voice and Live dictation runs in the cloud instead of on this computer.
    - **Why:** words arrive in about 0.1–0.3 s (the local Live model takes 0.5–1 s), it takes Flux's words as hints (the local Live model can't), and no 662 MB download.
    - **Provider:** Deepgram first (Nova-3 streaming, `wss://api.deepgram.com/v1/listen`, `Authorization: Token <key>`, `keyterm=` repeated for Flux's words, 500 tokens max). About $0.0048/min ($0.0077 without the promo) plus $0.0013/min for keyterms, roughly $0.36/hour; new accounts get $200 free credit (about 43,000 minutes). Behind a small provider interface, so AssemblyAI, Soniox, ElevenLabs or OpenAI realtime can follow; Whisper-style providers (Groq) for the record-then-transcribe path.
    - **Design:** the key is stored like the AI key (desktop shell, encrypted with `safeStorage`, passed to the backend as an env var at start; the window never sees it again). Saving checks it (`GET /v1/auth/token`) and a Cloud row appears next to Live, Accurate and Fast. The browser side and the socket stay as they are: `voice_socket.py` relays the audio to the provider (16-bit PCM, `interim_results`, `punctuate`, `smart_format`, `KeepAlive` every few seconds, `CloseStream` on stop) and turns its interim/final results into the same `partial` / `final` events.
    - **Open questions:** Deepgram or another provider first; whether saving a key switches to Cloud automatically or only offers it; privacy wording (Settings → Voice promises nothing leaves the computer: keep that for local models and label the Cloud row clearly); on failure (bad key, no credit, offline) show an error or fall back to the local Live model if downloaded (leaning: fall back with a short notice); saving the key restarts the backend for a few seconds, as the AI key does.

---

## Auth & Sync

Add user accounts so boards are tied to an identity and accessible from any device. No real-time collaboration — just server-state-as-truth, one user per account.

**Concept:**
- Register / log in with email + password
- JWT tokens — stored in `localStorage`, sent via `Authorization: Bearer` header on every request
- All data (workspaces, boards, columns, cards) is scoped to the logged-in user
- "Sync" is just React Query refetching from the hosted backend — no websockets or CRDTs needed

**Backend changes:**

_Settings_
```python
# Replace in base.py / development.py
DEFAULT_AUTHENTICATION_CLASSES: ["rest_framework_simplejwt.authentication.JWTAuthentication"]
DEFAULT_PERMISSION_CLASSES: ["rest_framework.permissions.IsAuthenticated"]
```

_New endpoints_
```
POST /api/v1/auth/register/    → create user, return tokens
POST /api/v1/auth/login/       → return access + refresh tokens
POST /api/v1/auth/refresh/     → rotate access token
POST /api/v1/auth/logout/      → blacklist refresh token
```

_Model changes_
```
Workspace   →  add user FK (owner)
Board       →  add user FK (owner)
```
Column and Card are already scoped transitively through Board → Workspace.

_All APIView `get_queryset` calls filter by `request.user`_ — users never see each other's data.

**Frontend changes:**
- `/login` and `/register` routes — simple forms, no sidebar/layout
- `authApi.ts` + `useAuth.ts` hook for token management
- Axios interceptor in `api.ts` — attaches `Authorization` header, handles 401 → redirect to `/login`
- Token stored in `localStorage`; on app load, check token validity before rendering `AppLayout`
- Zustand `ui.ts` gets a `currentUser` slice (id, email) populated after login

**Frontend auth flow:**
```
App loads
  └── token in localStorage?
        yes → validate (GET /api/v1/auth/me/) → render AppLayout
        no  → redirect to /login
```

**"From anywhere" requirement — hosting:**
Sync only works if the backend is reachable outside localhost. Recommended targets:
- **Fly.io** — free tier, Postgres addon, Docker-native (easy fit for this stack)
- **Railway** — zero-config Django + Postgres deploys
- **Self-hosted VPS** — full control, nginx + gunicorn + managed Postgres

**Implementation order (when the time comes):**
1. Add `djangorestframework-simplejwt`, wire auth endpoints
2. Add `user` FK to Workspace + Board, write migrations
3. Scope all APIView queries to `request.user`
4. Frontend: login/register pages + axios interceptor
5. Deploy backend to Fly.io / Railway
6. Point frontend `VITE_API_URL` at the hosted backend

**What this is NOT (intentionally out of scope for v1):**
- Multi-user collaboration on the same board
- Real-time sync (websockets / CRDTs)
- OAuth / social login (email + password only to start)
- Email verification / password reset (add later)

---

## Projects (Sidebar Section)

Add a third top-level section to the sidebar alongside **My Boards** and **Workspaces**.

**Concept:**
- Sidebar gets a new "Projects" section
- Each project is a focused unit of work — think a product launch, a client engagement, a research initiative
- A project contains boards, and each board contains columns + cards (same hierarchy as workspaces)
- Clicking a project in the sidebar opens that project's board list
- Clicking a board opens columns/cards as usual

**How it differs from Workspaces:**
- Workspaces are broad organizational folders (e.g. "School", "Work", "Personal")
- Projects are specific, time-bounded efforts (e.g. "Website Redesign Q3", "Client Onboarding — Acme")
- Projects may eventually have additional metadata: status (active/archived), due date, owner, description

**Model:**
```
Project
  id (UUID)
  title
  status  (active | archived)  ← future field
  created_at, updated_at

Board  →  workspace FK (nullable)
       →  project FK (nullable)   ← new FK, same pattern as workspace
```

**Routes (future):**
```
/projects                          → ProjectList
/projects/:projectId               → BoardList (scoped to project)
/projects/:projectId/boards/:id    → BoardView
```

**Sidebar layout (future):**
```
  My Boards
──────────────────────────────
WORKSPACES          [+]
  • School
  • Work
──────────────────────────────
PROJECTS            [+]
  • Website Redesign Q3
  • Client Onboarding — Acme
──────────────────────────────
  Quick search…
```

**Implementation notes (when the time comes):**
- Follow the exact same pattern as Workspace: new model, nullable FK on Board, serializers, APIView endpoints, 3-layer frontend
- `BoardList` will need a third mode alongside personal and workspace
- `CreateBoardDialog` gets a `projectId` prop path
- Board can belong to a workspace OR a project OR neither (My Boards) — mutually exclusive

---

## App Header

The header was removed to keep the UI minimal — the sidebar handles all navigation and the content area is uncluttered. When auth and collaboration are added, a top header bar will make sense.

**Vision:**
```
┌──────────────────────────────────────────────────────────────────────┐
│  [← breadcrumb: My Boards / Q3 Launch / BoardView]   [🔍]  [🔔]  [👤] │
└──────────────────────────────────────────────────────────────────────┘
```

**Planned contents:**
- **Breadcrumb** — workspace → board path (links back to each level)
- **Global search** — wire to existing `GET /api/v1/search/?q=` endpoint
- **Notifications bell** — activity on boards you follow
- **User profile/avatar** — name, logout, settings

**Implementation notes (when the time comes):**
- Add a `<Header />` component in `src/components/layout/`
- Mount it in `AppLayout` above `<main>` (no per-page imports)
- Breadcrumb reads from route params + query cache — no extra API calls
- Keep sidebar expand button in `AppLayout` (absolute-positioned, already there)

---

## Editor Enhancements

Extend the TipTap editor in `EditorPanel` with richer content types. The current stack is `StarterKit`, `Underline`, `TaskList`, `TaskItem.configure({ nested: true })`, `@tiptap/markdown` (official v3.23.4 — used only for parsing legacy markdown content on load), and a custom `ListShortcuts` extension. Content is stored as **TipTap JSON** (`editor.getJSON()`) in the `content_markdown` DB field — do not revert to markdown storage.

**Low effort — drop-in TipTap extensions:**

| Feature | Package | Notes |
|---|---|---|
| Syntax-highlighted code blocks | `@tiptap/extension-code-block-lowlight` + `lowlight` | Replaces plain `code` block with language-aware highlighting |
| Tables | `@tiptap/extension-table` | Render and edit markdown tables in-editor |
| Text color / highlight | `@tiptap/extension-color` + `@tiptap/extension-highlight` | Colour-coded text, like a highlighter pen |
| Horizontal rule | already in StarterKit | Just needs a toolbar button wired up |

**Medium effort:**

- **Image support** — `@tiptap/extension-image`. Paste or drag an image URL, renders inline. For file uploads, a backend endpoint stores the file and returns a URL that the extension inserts.
- **Slash commands** — typing `/` opens an inline command palette (heading, list, table, image, etc.). Very Notion-like UX. There are community TipTap extensions for this; alternatively hand-roll a `ReactRenderer` suggestion plugin.
- **Collapsible sections** — a custom TipTap node; fold a heading and its content body. Useful for long cards.

**Higher effort — custom nodes:**

- **Drawing / freehand canvas** — done differently: a canvas is its own kind of card (phase 6b), not a node inside a note. A small sketch embedded in a note is still open.
- **Embed blocks** — paste a URL (YouTube, GitHub, tweet) and get a rich preview card rendered as a TipTap node. Requires a backend `/api/v1/unfurl/?url=` endpoint that fetches Open Graph metadata.
- **File attachments** — not an editor node but surfaced in `EditorPanel` below the editor. Upload PDFs or files via a backend endpoint, listed as download links on the card.

**Implementation notes (when the time comes):**
- Add extensions one at a time — each is its own PR
- Toolbar in `TipTapEditor.tsx` grows a button per new extension; keep it icon-only with tooltips to avoid clutter
- Content is JSON — verify each new extension serialises correctly via `editor.getJSON()` and rehydrates via `editor.commands.setContent(json)` before shipping
- Image upload endpoint: `POST /api/v1/uploads/` → returns `{ url }` — store files in `/media/`, served via Django in dev and a CDN/object store in prod

---

## Remove shadcn/ui — Build Own Component Library

Replace all shadcn/ui primitives with hand-rolled components that match Flux's exact design language. The goal is full ownership — no third-party base UI opinions, no `@base-ui/react` dependency, no `src/lib/utils.ts` shim.

**Components to replace (current shadcn usage):**
- `Button` — used in dialogs and forms
- `Dialog` — create board/workspace modals
- `DropdownMenu` — column/card context menus
- `Input`, `Textarea` — form fields
- `ScrollArea` — editor and sidebar scrolling
- `Separator` — sidebar dividers
- `Tooltip` — toolbar hints in TipTapEditor

**Approach:**
- Build each component in `src/components/ui/` as a plain React + Tailwind v4 component — no Radix, no base-ui
- Match the existing visual style exactly so no UI regressions
- Remove `components.json`, `src/lib/utils.ts` shim, and all `@base-ui/react` / `@radix-ui` packages once migration is complete
- Replace one component at a time, ship each as its own PR

**Implementation order (when the time comes):**
1. `Button`, `Input`, `Textarea` — stateless, trivial to replace
2. `Separator`, `ScrollArea` — minimal behaviour
3. `Tooltip` — needs positioning logic (use CSS or a tiny custom hook)
4. `DropdownMenu` — needs focus trap + keyboard nav
5. `Dialog` — needs portal, focus trap, escape handling

---

## Export — JSON & Markdown

Allow users to download their data at the board or card level.

**Where:** an "Export…" button next to "Open folder" in Settings → General → Your data (drawn in the design artifact, left out of the first Settings page), plus per-board and per-card actions.

**Scope:**
- **Board export** — entire board (all columns + cards + card content) as a single file
- **Card export** — individual card (title, description, content) as a single file

**Formats:**
- **JSON** — structured dump, useful for backups or importing into other tools
- **Markdown** — human-readable; board exports as a single `.md` file with each column as a heading and cards as sections beneath it

**Rough JSON shape (board):**
```json
{
  "title": "My Board",
  "exported_at": "2026-05-15T10:00:00Z",
  "columns": [
    {
      "title": "To Do",
      "cards": [
        { "title": "Card I", "description": "...", "content": "..." }
      ]
    }
  ]
}
```

**Rough Markdown shape (board):**
```markdown
# My Board

## To Do

### Card I
> This is a description for card

[card content here]
```

**Implementation notes (when the time comes):**
- Backend: add `GET /api/v1/boards/:id/export/?format=json` and `?format=markdown` endpoints — backend renders the file, sets `Content-Disposition: attachment`
- Frontend: export button in the board header (three-dot menu or dedicated icon); card export from the EditorPanel toolbar
- No new models needed — pure read/serialise

---

## Other Ideas (Parking Lot)

- ~~**Card due dates**~~ ✅ — redesign Phase 3
- **Renameable app** — app name ("Flux") is hardcoded in `Sidebar.tsx` and `index.html`. When needed, centralise it in `src/config.ts` (`APP_NAME`, `APP_INITIAL`) and update those two files. One-line change after that.
- **Card labels/tags** — lightweight tagging system for cards
- ~~**Drag-and-drop**~~ ✅ — reorder cards within a column, move cards across columns, reorder columns, reorder boards. See `docs/drag-and-drop.md`.
- **Search** — wire the existing `GET /api/v1/search/?q=` endpoint to the Quick Search bar
- **Board templates** — create a board with predefined columns (e.g. "To Do / In Progress / Done")
- **Archive** — soft-delete boards/cards instead of hard delete

---

## Desktop roadmap

Flux as an installed, multi-platform app, shipped in phases. Each phase is usable on its own. Details of how the app works are in `docs/desktop-app.md`.

- **Phase 1 (done): Fedora.** A self-contained Electron app installed as an RPM. Its pieces:
  - The Django backend bundled with PyInstaller.
  - SQLite in `~/.local/share/flux`.
  - Background tasks on threads (no Redis or Celery) and semantic search ranked in numpy (no pgvector).
  - A per-launch token on 127.0.0.1.
  - A Settings screen for the AI provider, with the key kept in the system keyring.
  - A one-time import from the Docker Postgres (`make desktop-import`).

  The Docker and dev setup is unchanged.
- **Phase 2: Windows and Mac.**
  - The same app built on each OS: a GitHub Actions matrix for Linux, Windows, macOS arm64 and macOS x64, with PyInstaller run on each.
  - Installers: NSIS on Windows and dmg on Mac, plus an AppImage for other Linux distros.
  - Signing: Mac notarization with an Apple Developer ID ($99 a year), and Windows code signing (Azure Trusted Signing or a certificate).
  - Auto-update through electron-updater and GitHub releases; the database is already backed up before each migration.
  - Check the process handling on Windows (stopping the backend, the port check).
- **Phase 3: hosted server and accounts.**
  - A Flux server with logins (see Auth & Sync above), running the current Postgres, pgvector and Celery stack.
  - The desktop app gets a "connect to a server" option alongside its local data. There's no syncing between the two: you pick where your data lives.
- **Later, not planned:**
  - Mobile apps (they'd need phase 3, since a phone can't run the backend; Capacitor could wrap the same React code).
  - Offline sync between devices.

---

## Feature Index

All planned features at a glance:

| Feature | Summary |
|---------|---------|
| **Projects** | Third sidebar section for time-bounded efforts, sits alongside Workspaces |
| **App Header** | Breadcrumb done in the board top bar (redesign Phase 1); notifications + user profile still need auth |
| ~~**Drag-and-drop**~~ ✅ | Cards (within column + cross-column), columns, and boards are all draggable and reorderable. See `docs/drag-and-drop.md`. |
| ~~**Search**~~ ✅ | ⌘K palette over semantic search (`GET /api/v1/ai/search/`), with an Ask AI hand-off |
| ~~**Card due dates**~~ ✅ | `due_date` on Card, chip on the board, calendar in the note (redesign Phase 3) |
| **Card labels/tags** | Lightweight colour-coded tagging system for cards |
| **Board templates** | Create a board with predefined columns (e.g. "To Do / In Progress / Done") |
| **Archive** | Soft-delete for boards and cards instead of hard delete |
| **Renameable app** | Centralise app name in `src/config.ts` so a single change renames the whole app |
| **Desktop app — Windows & Mac** | Phase 2 of the desktop roadmap: CI builds per OS, signing, auto-update (Fedora is done) |
| **Auth & Sync** | JWT login/register, user-scoped data, hosted backend — access your boards from any device |
| **Own component library** | Replace all shadcn/ui primitives with hand-rolled Tailwind v4 components; remove all Radix/base-ui dependencies |
| **Export (JSON & Markdown)** | Download boards or individual cards as JSON (structured backup) or Markdown (human-readable) |
| **Editor — syntax highlighting** | Code blocks with language-aware highlighting via `@tiptap/extension-code-block-lowlight` |
| **Editor — tables** | Render and edit markdown tables in-editor via `@tiptap/extension-table` |
| **Editor — slash commands** | `/` command palette for inserting blocks (Notion-style) |
| **Editor — image support** | Inline images via URL paste or file upload to backend `/api/v1/uploads/` |
| **Editor — embeds** | Paste a URL → rich preview card (YouTube, GitHub, tweet) via backend unfurl endpoint |
