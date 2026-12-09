"""Tools the assistant may call. Every mutation goes through the workspace services, the same
code path as the HTTP API. Deleting is never executed here: it only asks the user to confirm."""
import json
import uuid
from contextlib import contextmanager
from datetime import date
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Callable

from rest_framework.exceptions import ValidationError

from apps.ai.services.search import semantic_search
from apps.workspace.constants import CANVAS
from apps.workspace.models import Board, Card, Column
from apps.workspace.selectors.board_selectors import get_board_detail, list_boards
from apps.workspace.selectors.card_selectors import card_location, list_notes
from apps.workspace.services.canvas_content import canvas_to_text
from apps.workspace.services.card_service import CardService
from apps.workspace.services.note_content import _document, link_labels, linked_card_ids, tiptap_to_markdown
from apps.workspace.services.note_markdown import markdown_blocks, markdown_to_tiptap
from apps.workspace.services.tag_service import TagService

TITLE_MAX = 500
DESCRIPTION_MAX = 2000
MAX_CARDS_PER_COLUMN = 100
UUID_SCHEMA = {"type": "string", "description": "UUID"}
MAX_TAGS = 10
MAX_NOTES = 100
NOTE_MAX_CHARS = 60_000  # well under the 25,000-token cap Claude puts on one tool result
NOTE_WRITE_MAX = 100_000  # Markdown one write_note call may send
WRITE_MODES = ("append", "replace")


_board_scope = ContextVar("tool_board_scope", default=None)


@contextmanager
def scoped_boards(board_ids):
    """Inside the block, list_boards and get_board only see these boards. The evals use it so a live
    model never sees (or sends to a provider) the boards of your real workspace."""
    token = _board_scope.set(frozenset(str(board_id) for board_id in board_ids))
    try:
        yield
    finally:
        _board_scope.reset(token)


def _in_scope(board_id):
    scope = _board_scope.get()
    return scope is None or str(board_id) in scope


class ToolError(Exception):
    """A problem the model can read and recover from."""


def _uuid(arguments, name):
    try:
        return uuid.UUID(str(arguments[name]))
    except (KeyError, ValueError):
        raise ToolError(f"'{name}' must be a valid UUID taken from earlier tool results.")


def _text(arguments, name, max_length, required=True):
    value = arguments.get(name)
    if value is None:
        if required:
            raise ToolError(f"'{name}' is required.")
        return None
    if not isinstance(value, str) or (required and not value.strip()):
        raise ToolError(f"'{name}' must be a non empty string.")
    if len(value) > max_length:
        raise ToolError(f"'{name}' is too long (max {max_length} characters).")
    return value.strip()


def _card(card_id):
    try:
        return Card.objects.select_related("column__board").get(id=card_id)
    except Card.DoesNotExist:
        raise ToolError("Card not found.")


def _column(column_id):
    try:
        return Column.objects.select_related("board").get(id=column_id)
    except Column.DoesNotExist:
        raise ToolError("Column not found.")


def _due_date(arguments):
    """The due_date argument: a YYYY-MM-DD string. An empty string (or null) clears it."""
    value = arguments["due_date"]
    if value is None or (isinstance(value, str) and not value.strip()):
        return None
    message = "'due_date' must be a YYYY-MM-DD string, or an empty string to clear it."
    if not isinstance(value, str):
        raise ToolError(message)
    try:
        return date.fromisoformat(value.strip())
    except ValueError:
        raise ToolError(message)


def _location(card):
    """Column and board of a card; all None for a standalone note (a note on no board)."""
    location = card_location(card)
    return {key: location[key] for key in ("column_id", "column_title", "board_id")}


def _card_summary(card):
    return {
        "card_id": str(card.id),
        "title": card.title,
        **_location(card),
        "due_date": card.due_date.isoformat() if card.due_date else None,
        "pinned": card.pinned,
        "tags": [tag.name for tag in card.tags.all()],
    }


def list_boards_tool(arguments):
    return {
        "boards": [
            {
                "board_id": str(board.id),
                "title": board.title,
                "workspace": board.workspace.title if board.workspace else None,
            }
            for board in list_boards()
            if _in_scope(board.id)
        ]
    }


def get_board_tool(arguments):
    board_id = _uuid(arguments, "board_id")
    try:
        board = get_board_detail(board_id)
    except Board.DoesNotExist:
        raise ToolError("Board not found.")
    if not _in_scope(board.id):
        raise ToolError("Board not found.")
    return {
        "board_id": str(board.id),
        "title": board.title,
        "columns": [
            {
                "column_id": str(column.id),
                "title": column.title,
                "cards": [
                    {
                        "card_id": str(card.id),
                        "title": card.title,
                        "due_date": card.due_date.isoformat() if card.due_date else None,
                        "pinned": card.pinned,
                        "tags": [tag.name for tag in card.tags.all()],
                    }
                    for card in list(column.cards.all())[:MAX_CARDS_PER_COLUMN]
                ],
            }
            for column in board.columns.all()
        ],
    }


def search_cards_tool(arguments):
    query = _text(arguments, "query", 200)
    results = semantic_search(query, limit=8)
    return {
        "results": [
            {
                "card_id": item["id"],
                "title": item["title"],
                "preview": item["content_preview"][:120],
                "column_id": item["column_id"],
                "column_title": item["column_title"],
                "board_id": item["board_id"],
                "board_title": item["board_title"],
                "score": item["score"],
            }
            for item in results
        ]
    }


def list_notes_tool(arguments):
    notes = list_notes().order_by("-updated_at").prefetch_related("tags")[:MAX_NOTES]
    return {
        "notes": [
            {
                "card_id": str(note.id),
                "title": note.title,
                "preview": note.content_preview[:120],
                "pinned": note.pinned,
                "tags": [tag.name for tag in note.tags.all()],
                "updated_at": note.updated_at.isoformat(),
            }
            for note in notes
        ]
    }


def read_card_tool(arguments):
    card = _card(_uuid(arguments, "card_id"))
    location = card_location(card)
    titles = {
        str(linked.id): linked.title for linked in Card.objects.filter(id__in=linked_card_ids(card.content_markdown))
    }
    note = tiptap_to_markdown(card.content_markdown, titles)
    truncated = len(note) > NOTE_MAX_CHARS
    result = {
        "card_id": str(card.id),
        "title": card.title,
        "kind": card.kind,
        "board_title": location["board_title"],
        "column_title": location["column_title"],
        "description": card.description,
        "due_date": card.due_date.isoformat() if card.due_date else None,
        "pinned": card.pinned,
        "tags": [tag.name for tag in card.tags.all()],
        "checklist": {"done": card.checklist_done, "total": card.checklist_total},
        "updated_at": card.updated_at.isoformat(),
        "note": note[:NOTE_MAX_CHARS],
        "note_truncated": truncated,
    }
    if card.kind == CANVAS:
        result["canvas_text"] = canvas_to_text(card.canvas)[:NOTE_MAX_CHARS]
    return result


def _link_resolver(card=None):
    """Turns [[Title]] in Markdown back into card links: first the links the note already has (by their saved
    label or the card's current title), then the one card with exactly that title. Collects what it couldn't find."""
    known = {}
    if card is not None:
        pairs = link_labels(card.content_markdown)
        titles = dict(Card.objects.filter(id__in=[card_id for card_id, _ in pairs]).values_list("id", "title"))
        for card_id, label in pairs:
            title = titles.get(uuid.UUID(card_id)) if _is_uuid(card_id) else None
            if title is None:
                continue
            for name in (label, title):
                known.setdefault(name.strip().lower(), (card_id, title))
    unresolved = []

    def resolve(title):
        key = title.strip().lower()
        if key not in known:
            matches = list(Card.objects.filter(title__iexact=title.strip()).values_list("id", "title")[:2])
            known[key] = (str(matches[0][0]), matches[0][1]) if len(matches) == 1 else None
        if known[key] is None and title not in unresolved:
            unresolved.append(title)
        return known[key]

    return resolve, unresolved


def _is_uuid(value):
    try:
        uuid.UUID(str(value))
    except ValueError:
        return False
    return True


def _note_markdown(arguments, required):
    value = arguments.get("markdown")
    if value is None and not required:
        return None
    if not isinstance(value, str) or (required and not value.strip()):
        raise ToolError("'markdown' must be a non empty string.")
    if len(value) > NOTE_WRITE_MAX:
        raise ToolError(f"'markdown' is too long (max {NOTE_WRITE_MAX} characters). Split it over several appends.")
    return value


def _written(card, unresolved, **extra):
    return {
        **_card_summary(card),
        "checklist": {"done": card.checklist_done, "total": card.checklist_total},
        **extra,
        "unresolved_links": unresolved,
    }


def create_note_tool(arguments):
    title = _text(arguments, "title", TITLE_MAX)
    markdown = _note_markdown(arguments, required=False)
    note = CardService.create_note(title)
    resolve, unresolved = _link_resolver()
    if markdown:
        note = CardService.update_card(note.id, content_markdown=json.dumps(markdown_to_tiptap(markdown, resolve)))
    return _written(note, unresolved)


def write_note_tool(arguments):
    card = _card(_uuid(arguments, "card_id"))
    markdown = _note_markdown(arguments, required=True)
    mode = arguments.get("mode", "append")
    if mode not in WRITE_MODES:
        raise ToolError("'mode' must be 'append' or 'replace'.")
    resolve, unresolved = _link_resolver(card)
    blocks = markdown_blocks(markdown, resolve)
    if mode == "append":
        existing = _document(card.content_markdown)
        if existing is None:  # empty, or a legacy markdown note: read it the same way
            existing = markdown_to_tiptap(card.content_markdown, resolve) if card.content_markdown else {"content": []}
        kept = list(existing.get("content") or [])
        while kept and kept[-1].get("type") == "paragraph" and not kept[-1].get("content"):
            kept.pop()  # the editor's trailing empty line
        blocks = kept + blocks
    document = {"type": "doc", "content": blocks or [{"type": "paragraph"}]}
    updated = CardService.update_card(card.id, content_markdown=json.dumps(document))
    updated.column = card.column
    return _written(updated, unresolved, mode=mode)


def create_card_tool(arguments):
    column = _column(_uuid(arguments, "column_id"))
    title = _text(arguments, "title", TITLE_MAX)
    description = _text(arguments, "description", DESCRIPTION_MAX, required=False) or ""
    card = CardService.create_card(column.id, title=title, description=description)
    card.column = column
    return _card_summary(card)


def update_card_tool(arguments):
    card = _card(_uuid(arguments, "card_id"))
    changes = {}
    title = _text(arguments, "title", TITLE_MAX, required=False)
    description = _text(arguments, "description", DESCRIPTION_MAX, required=False)
    if title is not None:
        changes["title"] = title
    if description is not None:
        changes["description"] = description
    if "due_date" in arguments:
        changes["due_date"] = _due_date(arguments)
    if "pinned" in arguments:
        if not isinstance(arguments["pinned"], bool):
            raise ToolError("'pinned' must be true or false.")
        changes["pinned"] = arguments["pinned"]
    if "tags" in arguments:
        names = arguments["tags"]
        if not isinstance(names, list) or not all(isinstance(n, str) and n.strip() for n in names):
            raise ToolError("'tags' must be a list of tag names (an empty list removes all tags).")
        if len(names) > MAX_TAGS:
            raise ToolError(f"At most {MAX_TAGS} tags per card.")
        try:
            changes["tag_ids"] = [tag.id for tag in TagService.get_or_create_by_names(names)]
        except ValidationError as error:
            raise ToolError(f"Invalid tag name: {error.detail}")
    if not changes:
        raise ToolError("Provide at least one of 'title', 'description', 'due_date', 'pinned' or 'tags'.")
    updated = CardService.update_card(card.id, **changes)
    updated.column = card.column
    return _card_summary(updated)


def move_card_tool(arguments):
    card = _card(_uuid(arguments, "card_id"))
    destination = _column(_uuid(arguments, "destination_column_id"))
    index = arguments.get("destination_index", 0)
    if isinstance(index, bool) or not isinstance(index, int) or index < 0:
        raise ToolError("'destination_index' must be an integer of 0 or more.")
    if card.column_id is None:
        raise ToolError("That card is a standalone note; it can't be moved to a board.")
    moved = CardService.move_card(card.id, card.column_id, destination.id, index)
    moved.column = destination
    return _card_summary(moved)


def delete_card_tool(arguments):
    card = _card(_uuid(arguments, "card_id"))
    return {
        "requires_confirmation": True,
        "card_id": str(card.id),
        "title": card.title,
        "board_id": _location(card)["board_id"],
        "message": "NOT deleted. The user was asked to confirm in the UI. Tell them to confirm there.",
    }


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    input_schema: dict
    run: Callable[[dict], dict]
    read_only: bool = False
    # Changes or replaces what's there (vs only adding). Read by MCP clients as destructiveHint.
    destructive: bool = False


def _schema(properties, required=()):
    return {"type": "object", "properties": properties, "required": list(required)}


TOOLS = [
    Tool(
        "list_boards",
        "List every board with its id, title and workspace. Use it to find a board id.",
        _schema({}),
        list_boards_tool,
        read_only=True,
    ),
    Tool(
        "get_board",
        "Get a board with its columns and cards (ids, titles, due dates, pins, tags). Use it before moving or creating cards.",
        _schema({"board_id": UUID_SCHEMA}, ["board_id"]),
        get_board_tool,
        read_only=True,
    ),
    Tool(
        "search_cards",
        "Semantic search over all cards by meaning. Returns card ids with their column and board "
        "(both null for a standalone note, which lives on no board).",
        _schema({"query": {"type": "string", "description": "What to look for, in plain words"}}, ["query"]),
        search_cards_tool,
        read_only=True,
    ),
    Tool(
        "create_card",
        "Create a card at the bottom of a column.",
        _schema(
            {"column_id": UUID_SCHEMA, "title": {"type": "string"}, "description": {"type": "string"}},
            ["column_id", "title"],
        ),
        create_card_tool,
    ),
    Tool(
        "update_card",
        "Change a card's title, short description, due date, pin or tags. It cannot edit the card's notes.",
        _schema(
            {
                "card_id": UUID_SCHEMA,
                "title": {"type": "string"},
                "description": {"type": "string"},
                "due_date": {
                    "type": "string",
                    "description": "Due date as YYYY-MM-DD, or an empty string to clear it",
                },
                "pinned": {"type": "boolean", "description": "Pin the card to the sidebar, or unpin it"},
                "tags": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Replace the card's tags with these names (missing tags are created; [] removes all)",
                },
            },
            ["card_id"],
        ),
        update_card_tool,
        destructive=True,
    ),
    Tool(
        "move_card",
        "Move a card to a column at a zero based index (0 is the top).",
        _schema(
            {
                "card_id": UUID_SCHEMA,
                "destination_column_id": UUID_SCHEMA,
                "destination_index": {"type": "integer", "minimum": 0},
            },
            ["card_id", "destination_column_id"],
        ),
        move_card_tool,
        destructive=True,
    ),
    Tool(
        "delete_card",
        "Ask the user to confirm deleting a card. It never deletes by itself.",
        _schema({"card_id": UUID_SCHEMA}, ["card_id"]),
        delete_card_tool,
    ),
]

TOOLS_BY_NAME = {tool.name: tool for tool in TOOLS}

NOTE_MARKDOWN_HELP = (
    "Markdown: headings, lists, checklists (- [ ] / - [x]), code blocks, quotes, bold, italic, strike, links; "
    "[[Card title]] links to that card (titles that match no single card stay plain text and come back in "
    "unresolved_links). No tables or images."
)

# Tools only the MCP connector offers. The assistant reads through search and get_board, and doesn't write notes.
CONNECTOR_EXTRA_TOOLS = [
    Tool(
        "list_notes",
        "List the standalone notes (pages on no board), most recently edited first, with a short preview.",
        _schema({}),
        list_notes_tool,
        read_only=True,
    ),
    Tool(
        "read_card",
        "Read a card or standalone note in full: its note as Markdown (links to other cards as [[Title]], "
        "checklists as - [ ] / - [x]), plus board, column, due date, tags and checklist progress.",
        _schema({"card_id": UUID_SCHEMA}, ["card_id"]),
        read_card_tool,
        read_only=True,
    ),
    Tool(
        "create_note",
        "Create a standalone note (a page on no board), optionally with its text. " + NOTE_MARKDOWN_HELP,
        _schema({"title": {"type": "string"}, "markdown": {"type": "string", "description": "The note's text"}}, ["title"]),
        create_note_tool,
    ),
    Tool(
        "write_note",
        "Write the note of a card or standalone note. mode 'append' (default) adds to the end; 'replace' "
        "rewrites the whole note, so read_card it first and keep what should stay. " + NOTE_MARKDOWN_HELP,
        _schema(
            {
                "card_id": UUID_SCHEMA,
                "markdown": {"type": "string"},
                "mode": {"type": "string", "enum": list(WRITE_MODES), "description": "append (default) or replace"},
            },
            ["card_id", "markdown"],
        ),
        write_note_tool,
        destructive=True,
    ),
]

# What the connector offers: everything but delete_card (which only works through the app's confirm dialog).
CONNECTOR_TOOLS = [tool for tool in TOOLS if tool.name != "delete_card"] + CONNECTOR_EXTRA_TOOLS
CONNECTOR_TOOLS_BY_NAME = {tool.name: tool for tool in CONNECTOR_TOOLS}


def tool_definitions():
    return [{"name": t.name, "description": t.description, "input_schema": t.input_schema} for t in TOOLS]


def run_tool(name, arguments, tools=TOOLS_BY_NAME):
    """Returns (ok, data). Errors become data the model can read, never exceptions."""
    tool = tools.get(name)
    if tool is None:
        return False, {"error": f"Unknown tool '{name}'."}
    if not isinstance(arguments, dict):
        return False, {"error": "Tool arguments must be an object."}
    try:
        return True, tool.run(arguments)
    except ToolError as exc:
        return False, {"error": str(exc)}
    except ValidationError as exc:
        return False, {"error": f"Rejected: {exc.detail}"}
