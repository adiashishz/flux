# Flux desktop app

Flux as an installed app: in the app menu, in its own window, with no Docker, Postgres or Redis. Phase 1 targets Fedora (an RPM). Windows and Mac are phase 2 (see `FUTURE_PLANS.md` → Desktop roadmap).

## How it fits together

```
Flux (Electron, desktop/)
 ├─ starts the bundled backend (backend/desktop_main.py, built with PyInstaller as flux-backend)
 │    back up the database if migrations are pending → migrate → uvicorn on 127.0.0.1:47800
 ├─ waits for GET /api/v1/health/, then opens the window at http://127.0.0.1:47800/
 ├─ adds the launch's token (X-Flux-Token) to every request the window makes
 └─ stops the backend when you quit
```

- **Same code as the web app.** Django serves the built frontend (`frontend/dist`, built with `--mode desktop`, so no service worker) and the API from one origin.
- **Settings module:** `config.settings.desktop`.
  - Database: SQLite in WAL mode with `IMMEDIATE` transactions, which serialise writes as `select_for_update` does on Postgres.
  - `BACKGROUND_TASKS = "thread"`: `apps/core/background.enqueue()` runs the Celery tasks (`embed_card`, `run_plan_week`) on a small thread pool, so there's no Redis.
  - `VECTOR_BACKEND = "numpy"`: semantic search ranks in memory (`apps/ai/services/vector_index.py`) instead of with pgvector. The HNSW index is only created on Postgres.
  - It reads only the process environment. `backend/.env` is ignored, so dev keys never leak into the app.
- **ASGI:** the chat view streams through an async generator under ASGI. Docker keeps gunicorn and WSGI, unchanged.
- **The port is fixed (47800).** `localStorage` (theme, board view, quick-capture column) belongs to the origin, so a random port would reset it on every launch. A second launch focuses the open window. If something else holds the port, Flux says so and exits.

### Security
The backend listens only on 127.0.0.1, but any program or web page on the machine could still try to reach it. So:
- every request must carry a random per-launch token, which the Electron shell injects (`DesktopTokenMiddleware`);
- `ALLOWED_HOSTS` is only `127.0.0.1` and `localhost`, which stops DNS rebinding.

The page itself never sees the token. Links to other sites open in your browser. The MCP connector at `/mcp` has its own long-lived key instead (see [mcp.md](mcp.md)).

## Where things live

| What | Where |
|---|---|
| Database | `~/.local/share/flux/flux.db` |
| Backups (taken before each migration, last 5 kept) | `~/.local/share/flux/backups/` |
| Embedding model (downloaded on first use, about 65 MB) | `~/.local/share/flux/models/` |
| Dictation models (downloaded from Settings → Voice) and settings | `~/.local/share/flux/models/whisper/`, `voice.json` |
| Logs | `~/.local/share/flux/logs/backend.log` (Django), `backend-output.log` (process output) |
| Settings, window size | `~/.config/Flux/settings.json` |
| Stuck notes and where they sit | `~/.config/Flux/stickies.json` |
| MCP connector key; its switch, last use and recent writes | `~/.local/share/flux/mcp_key`, `connector.json` |
| Start at login (when on) | `~/.config/autostart/flux.desktop` |
| AI API key | in `settings.json`, encrypted with Electron `safeStorage` (GNOME Keyring / KWallet through libsecret) |

`make desktop-dev` keeps its data in `~/.local/share/flux-dev` instead, so development never touches the
installed app's notes (`FLUX_DATA_DIR` overrides both). The two share `~/.config/Flux` (settings, AI key, stuck
notes) and the port, so run one at a time.
| The app | `/opt/Flux/`, started by `/usr/bin/flux` |

`~/.local/share` follows `XDG_DATA_HOME` if it's set.

## Settings
**Settings** sits at the bottom of the sidebar, or press `Ctrl+,` anywhere. The web app has the same page without the desktop-only parts.
- **General:** theme, "Open Flux to" (Home or the last board), **Start when I log in**, and the data folder.
  - Start at login writes `~/.config/autostart/flux.desktop`, which runs `/opt/Flux/flux --minimized`, so Flux starts minimized. It only works in the installed app; `make desktop-dev` shows it disabled.
- **AI:**
  - Pick the provider and model and paste the key. **Test** makes one short call with what's on screen, saved or not (`POST /api/v1/ai/check/`).
  - **Save** restarts the backend with the new settings (about 2 seconds). Leaving the page with unsaved changes asks first.
  - **Ollama** defaults to `http://localhost:11434/v1`.
  - If there's no system keyring, the page says the key has only light protection.
- **Voice:** download a dictation model (Accurate or Fast), pick one, add words it should expect. See [voice.md](voice.md).
- **Connectors:** connect Claude Code to Flux (the `claude mcp add` command to copy), switch it on or off, and see when it was last used. See [mcp.md](mcp.md).
- **Shortcuts:** every key, from `frontend/src/features/settings/shortcuts.ts`.
- **About:** the version, and buttons that open the data and logs folders.

## Sticky notes

Any note (a standalone note or a board card, not a canvas) can be **stuck to the screen**: the sticky-note button in the note's header, or a card's ⋯ menu → **Stick to screen**. It opens in a small window that stays on top of other apps (`desktop/src/stickies.ts`, page `/sticky/:cardId`, `features/sticky/StickyPage.tsx`).

- Drag it by its top bar; resize from the edges. Each sticky remembers its place, and the ones open when Flux quits come back at the next start.
- A sticky stays on the workspace it was opened on. The layers button in its top bar shows it on **every workspace** instead (click again to keep it on the one you're on). Off for a new sticky; each sticky remembers it in `stickies.json` with its place. It needs X11 (Flux's default on a Wayland session, see below) or macOS, so the button is hidden with `FLUX_NATIVE_WAYLAND=1` and on Windows. GNOME only switches workspaces on the main monitor by default, so a sticky on a second monitor is on every workspace anyway.
- × closes it, which unsticks the note. ↗ opens the card in the main window (reopening the main window if you closed it; Flux keeps running while a sticky is open).
- While a note is stuck, the main window shows it read only with **Bring to front** / **Unstick**, so two editors never overwrite each other. The sticky tells the main window when it saves (`flux:card-saved`), and the main window refreshes a moment after the typing stops. On unstick it refetches the note before making it editable.
- **Wayland:** GNOME doesn't let Wayland apps keep a window on top, so on a Wayland session Flux restarts itself once under XWayland (`--ozone-platform=x11`) before opening any window. `FLUX_NATIVE_WAYLAND=1` skips that; stickies then act like ordinary windows.

## AI

Search embeddings run locally with fastembed whether or not AI is on. The model downloads the first time a card is saved; until then, keyword search still works.

## Dictation

The mic in a note's toolbar (`Ctrl+Shift+D`: tap, or hold to talk; `/dictate`) turns speech into text on this computer with faster-whisper. The microphone is the only permission the window gets beyond what it had, audio only. See [voice.md](voice.md).

## Building and installing (Fedora)

**One-time setup:**
```bash
sudo dnf install rpm-build libxcrypt-compat   # electron-builder's packaging tool needs libcrypt.so.1
```

**Build and install:**
```bash
make desktop            # frontend (desktop mode) → PyInstaller backend → RPM in desktop/dist/
make desktop-install    # sudo dnf install the RPM (also how you update)
```

`make desktop` runs three steps:
1. `pnpm build --mode desktop` in `frontend/`.
2. `uv run --group desktop pyinstaller flux-backend.spec` in `backend/`. This gives `backend/dist/flux-backend/`, about 280 MB, with the frontend inside.
3. `pnpm build` in `desktop/`: tsc, then electron-builder (`electron-builder.yml`), which copies the backend into the app's `resources/backend`.

To uninstall: `sudo dnf remove flux-desktop`. Your data in `~/.local/share/flux` stays.

### Bringing over your boards from Docker
```bash
make dev               # the Docker Postgres must be running
make desktop-import    # quit Flux first; ARGS=--replace to overwrite what's already in the app
```

What the import does (`apps/core/management/commands/import_postgres.py`):
- It migrates a new database first.
- It copies workspaces, boards, columns, cards, tags, links and assistant runs, keeping ids, positions and timestamps.
- It then rebuilds the search embeddings.

The bundled app can run it too: `/opt/Flux/resources/backend/flux-backend manage import_postgres --from postgres://…`.

## Developing
```bash
make desktop-dev    # builds the frontend, then runs Electron against `uv run python desktop_main.py`, on ~/.local/share/flux-dev
make desktop-seed   # the demo data in ~/.local/share/flux-dev (ARGS=--clear removes it); its models/ links to the installed app's
make test-sqlite    # the backend suite on SQLite; keep it green alongside `make test`
```

You can run the backend without Electron:
```bash
FLUX_DATA_DIR=/tmp/flux FLUX_DESKTOP_TOKEN=x uv run python desktop_main.py
curl -H 'X-Flux-Token: x' http://127.0.0.1:47800/api/v1/health/
```

Rules for new backend code, so the app keeps working:
- Queue background work with `apps.core.background.enqueue(task, …)`, never `task.delay()`.
- Anything Postgres-only (pgvector, `contrib.postgres` fields, raw SQL) needs a SQLite path. `make test-sqlite` catches most of it.
- A new module that Django loads by name may need a hidden import in `flux-backend.spec`. This covers middleware, apps and backends. A missing one shows up as `ModuleNotFoundError` in `backend-output.log`.

## Phase 2 notes
- **Windows and Mac:**
  - Both need a PyInstaller build on their own OS, and Mac needs one per CPU architecture (arm64 and x64).
  - The Electron targets are NSIS (Windows) and dmg (Mac).
  - The data dir becomes `%APPDATA%\Flux` / `~/Library/Application Support/Flux`.
  - `ensurePortFree` and `kill("SIGTERM")` need checking on Windows.
- **Signing:**
  - Mac: notarization with an Apple Developer ID.
  - Windows: Azure Trusted Signing or a code-signing certificate.
- **Updates:** electron-updater with GitHub releases.
- **CI:** a GitHub Actions matrix (Ubuntu, Windows, macOS).
