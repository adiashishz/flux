"""The MCP connector, desktop app only: Flux's read only tools for Claude Code and other MCP clients.

desktop_main.py wraps the Django ASGI app with `with_connector`, so http://127.0.0.1:<port>/mcp is served
next to the app. It has its own long-lived key (`MCP_KEY`, kept in the data folder), sent as
`Authorization: Bearer <key>`; the app's per-launch token isn't needed and doesn't open it. Settings →
Connectors can switch it off (services/connector_state.py), which also keeps its last use. The tools are
the assistant's own (apps/ai/tools.py, CONNECTOR_TOOLS), run on Django's sync thread. See docs/mcp.md.
"""
import hmac
import json

from asgiref.sync import sync_to_async
from django.db import close_old_connections
from mcp import types
from mcp.server.lowlevel import Server
from mcp.server.streamable_http_manager import StreamableHTTPSessionManager

from apps.ai.services import connector_state
from apps.ai.tools import CONNECTOR_TOOLS, CONNECTOR_TOOLS_BY_NAME, run_tool

PATH = "/mcp"
NAME = "flux"
INSTRUCTIONS = (
    "Flux is the user's notes and kanban app: workspaces hold boards, boards hold columns, columns hold cards, "
    "and every card has a note. Standalone notes are cards on no board. Find things with search_cards (by "
    "meaning), list_boards / get_board or list_notes, then read_card for the full note. It can also create "
    "cards and notes, change a card's title, description, due date, pin or tags, move cards, and write notes "
    "in Markdown (write_note appends by default). It can't delete anything."
)


def _tool(tool):
    return types.Tool(
        name=tool.name,
        description=tool.description,
        input_schema=tool.input_schema,
        annotations=types.ToolAnnotations(
            read_only_hint=tool.read_only,
            destructive_hint=None if tool.read_only else tool.destructive,
            open_world_hint=False,
        ),
    )


async def _list_tools(ctx, params):
    return types.ListToolsResult(tools=[_tool(tool) for tool in CONNECTOR_TOOLS])


def _run(name, arguments):
    # Like a Django request: drop stale connections before, and close this thread's after.
    close_old_connections()
    try:
        tool = CONNECTOR_TOOLS_BY_NAME.get(name)
        if tool:
            connector_state.record_use(name)
        ok, data = run_tool(name, arguments, CONNECTOR_TOOLS_BY_NAME)
        if ok and tool and not tool.read_only and data.get("card_id"):
            # The app polls this to refresh, and to reload a note that's open while Claude writes to it.
            connector_state.record_write(data["card_id"])
        return ok, data
    finally:
        close_old_connections()


async def _call_tool(ctx, params):
    ok, data = await sync_to_async(_run)(params.name, params.arguments or {})
    text = json.dumps(data, ensure_ascii=False)
    return types.CallToolResult(content=[types.TextContent(type="text", text=text)], is_error=not ok)


def build_server():
    return Server(NAME, instructions=INSTRUCTIONS, on_list_tools=_list_tools, on_call_tool=_call_tool)


def _bearer(scope):
    for name, value in scope.get("headers") or []:
        if name == b"authorization":
            scheme, _, token = value.decode("latin-1").partition(" ")
            return token.strip().encode() if scheme.lower() == "bearer" else b""
    return b""


WRONG_KEY = b"Flux: missing or wrong connector key. Settings -> Connectors in the app shows the right one."
SWITCHED_OFF = b"Flux: the connector is switched off. Turn it on in Settings -> Connectors."


async def _forbidden(send, body):
    # 403 rather than 401: a 401 sends MCP clients off looking for an OAuth server, which Flux doesn't have.
    await send({"type": "http.response.start", "status": 403, "headers": [(b"content-type", b"text/plain")]})
    await send({"type": "http.response.body", "body": body})


class ConnectorApp:
    """ASGI: /mcp goes to the MCP server (with the key), everything else to Django. It also runs the
    lifespan the MCP session manager needs; Django's ASGI app has none of its own."""

    def __init__(self, django_app, key):
        if not key:
            raise ValueError("The MCP connector needs a key.")
        self.django_app = django_app
        self.key = key.encode()
        self.manager = StreamableHTTPSessionManager(app=build_server(), stateless=True, json_response=True)

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan":
            await self._lifespan(receive, send)
        elif scope["type"] == "http" and scope["path"].rstrip("/") == PATH:
            if not hmac.compare_digest(_bearer(scope), self.key):
                await _forbidden(send, WRONG_KEY)
            elif not connector_state.read()["on"]:
                await _forbidden(send, SWITCHED_OFF)
            else:
                await self.manager.handle_request(scope, receive, send)
        else:
            await self.django_app(scope, receive, send)

    async def _lifespan(self, receive, send):
        await receive()  # lifespan.startup
        async with self.manager.run():
            await send({"type": "lifespan.startup.complete"})
            await receive()  # lifespan.shutdown
        await send({"type": "lifespan.shutdown.complete"})


def with_connector(django_app, key):
    return ConnectorApp(django_app, key)


def claude_code_command(port, key):
    """The one line that adds Flux to Claude Code, for every project (user scope)."""
    return (
        f"claude mcp add --transport http --scope user {NAME} http://127.0.0.1:{port}{PATH} "
        f'--header "Authorization: Bearer {key}"'
    )
