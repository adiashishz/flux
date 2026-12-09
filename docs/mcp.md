# The MCP connector (desktop app)

The desktop app runs an MCP server, so Claude Code can read and write your boards and notes. It's local: Claude Code talks to Flux on `127.0.0.1`, and nothing leaves the computer. The Docker and dev setup don't have it.

## Connecting Claude Code

1. Open **Settings → Connectors** (`Ctrl+,`) and **Copy** the command. It looks like this:
   ```bash
   claude mcp add --transport http --scope user flux http://127.0.0.1:47800/mcp \
     --header "Authorization: Bearer flux_…"
   ```
2. Run it once in a terminal. `--scope user` adds Flux to Claude Code in every project.
3. Start a new Claude Code session. `/mcp` (or `claude mcp list`) shows `flux` as connected.

Flux has to be open while you use it; when it's closed, `/mcp` shows `flux` as failed. To turn it off for one project, pick `flux` in `/mcp` → **Disable**. To remove it everywhere: `claude mcp remove flux --scope user`.

The Connectors tab also has:
- **Let Claude Code use Flux:** off refuses every request, even with the right key. On by default.
- **Last used:** the last tool call and when. Claude Code's health checks (`initialize`, `tools/list`, `claude mcp list`) don't count.

## Tools

| Tool | What it does |
|---|---|
| `list_boards`, `get_board` | Boards; a board's columns and cards |
| `search_cards` | Semantic search over every card and note |
| `list_notes` | Standalone notes, most recently edited first |
| `read_card` | A card or note in full: the note as Markdown, board, column, due date, tags, checklist progress (and a canvas's text) |
| `create_card`, `update_card`, `move_card` | The assistant's own tools: a card at the bottom of a column; title, description, due date, pin, tags; move between columns |
| `create_note` | A standalone note, optionally with its text |
| `write_note` | A note's text in Markdown: `append` (default) or `replace` |

There's no delete: in the app, deletes need the confirm dialog. Writes are marked `destructiveHint` where they change what's there (`update_card`, `move_card`, `write_note`), and Claude Code asks before each write unless you allow the tool.

Notes are stored as TipTap JSON. `read_card` turns them into Markdown (`note_content.tiptap_to_markdown`) and `write_note` turns Markdown back (`services/note_markdown.py`, markdown-it): headings, lists, checklists (`- [ ]` / `- [x]`), code blocks, quotes, rules, bold, italic, strike, code, links. Links to other cards read as `[[Title]]` with the card's current title, and `[[Title]]` written back becomes a link again: first to the cards the note already links to (by current title or saved label), then to the one card with exactly that title (ignoring case). Anything else stays plain text and comes back in `unresolved_links`. Tables and images aren't in the editor, so they don't survive.

Sizes: the tool list is about a thousand tokens; `read_card` returns at most 60,000 characters of note (`note_truncated` says when it cut); `write_note` takes up to 100,000.

## When Claude writes while you're looking

Every write is recorded (`last_write_at` and the last 20 cards written, in `connector.json`). While the connector is on, the app polls `GET /api/v1/ai/connector/` every 4 seconds (`hooks/useConnectorWrites.ts`):
- the main window refreshes cards, boards, notes, Home and the Dashboard (`useDesktopSync`);
- a note open in the panel or in a sticky reloads with Claude's version, unless something typed there isn't saved yet. Then the typing wins and is saved over Claude's change, as between any two editors.

## How it's built

- `apps/ai/mcp_server.py`: the MCP server (the SDK's low-level `Server`, stateless Streamable HTTP with JSON responses) and `ConnectorApp`, an ASGI app that sends `/mcp` to it and everything else to Django. `desktop_main.py` wraps the Django app with it, so only the desktop app serves it. The ASGI app also runs the lifespan the SDK's session manager needs.
- The tools are `CONNECTOR_TOOLS` in `apps/ai/tools.py`: the assistant's tools but `delete_card`, plus `list_notes`, `read_card`, `create_note` and `write_note`. They run on Django's sync thread (`sync_to_async`), and close their database connection after each call, like a request.
- `apps/ai/services/connector_state.py`: the switch, the last use and the recent writes, in `~/.local/share/flux/connector.json`.
- `GET/PATCH /api/v1/ai/connector/`: what Settings → Connectors shows and the switch. It's empty outside the desktop app.
- `flux-backend manage mcp_command` (or `uv run python desktop_main.py manage mcp_command`) prints the `claude mcp add` line.

### The key

`/mcp` needs `Authorization: Bearer <key>`. The key is made once and kept in `~/.local/share/flux/mcp_key` (`MCP_KEY`), so the command keeps working across restarts, unlike the per-launch token. The two are separate: the per-launch token doesn't open `/mcp`, and the key doesn't open the rest of the API. A wrong key, or the switch off, gets a 403 (a 401 would send MCP clients looking for an OAuth server). To make a new key, delete the file, restart Flux, run `claude mcp remove flux --scope user` and the new command.

## Not yet

- claude.ai and ChatGPT: they connect from their own servers, so they'd need a public URL (an ngrok tunnel with the key in the path, or a hosted Flux with OAuth). See FUTURE_PLANS.md.
- Sticking a note to the screen from Claude (`stick_note`): the main window could pick the request up through the same polling.
