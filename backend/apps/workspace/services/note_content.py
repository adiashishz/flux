"""Reading card notes. Notes are stored as TipTap JSON in `content_markdown` (older notes are markdown)."""
import json

BLOCK_NODES = {"paragraph", "heading", "listItem", "taskItem", "codeBlock", "blockquote"}
PREVIEW_LENGTH = 200


def _document(raw):
    """The parsed TipTap document, or None for legacy markdown and anything that isn't a doc."""
    if not raw:
        return None
    try:
        document = json.loads(raw)
    except (TypeError, ValueError):
        return None
    return document if isinstance(document, dict) else None


def tiptap_to_text(raw):
    """Plain text from TipTap JSON, falling back to the raw string for legacy markdown notes."""
    if not raw:
        return ""
    document = _document(raw)
    if document is None:
        return raw.strip()

    parts = []

    def walk(node):
        if node.get("type") == "text":
            parts.append(node.get("text", ""))
        for child in node.get("content") or []:
            walk(child)
        if node.get("type") in BLOCK_NODES:
            parts.append("\n")

    walk(document)
    return "".join(parts).strip()


def preview_text(raw, length=PREVIEW_LENGTH):
    """The note's words on one line, for the card preview on the board."""
    return " ".join(tiptap_to_text(raw).split())[:length]


def checklist_counts(raw):
    """(done, total) over every checklist item in the note, nested ones included."""
    document = _document(raw)
    if document is None:
        return 0, 0

    done = total = 0
    stack = [document]
    while stack:
        node = stack.pop()
        if not isinstance(node, dict):
            continue
        if node.get("type") == "taskItem":
            total += 1
            if (node.get("attrs") or {}).get("checked") is True:
                done += 1
        stack.extend(node.get("content") or [])
    return done, total
