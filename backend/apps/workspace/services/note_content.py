"""Reading card notes. Notes are stored as TipTap JSON in `content_markdown` (older notes are markdown)."""
import json

BLOCK_NODES = {"paragraph", "heading", "listItem", "taskItem", "codeBlock", "blockquote"}
PREVIEW_LENGTH = 200
NOTE_LINK = "noteLink"  # inline link to another card: attrs.cardId, attrs.label (title when linked)
SNIPPET_LENGTH = 140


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
        elif node.get("type") == NOTE_LINK:
            parts.append(_link_label(node))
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


def _link_label(node, titles=None):
    attrs = node.get("attrs") or {}
    if titles and attrs.get("cardId") in titles:
        return titles[attrs["cardId"]]
    return attrs.get("label") or ""


def _walk(node):
    yield node
    for child in node.get("content") or []:
        if isinstance(child, dict):
            yield from _walk(child)


def linked_card_ids(raw):
    """Ids of every card this note links to, in order, without duplicates."""
    document = _document(raw)
    if document is None:
        return []
    ids = []
    for node in _walk(document):
        if node.get("type") == NOTE_LINK:
            card_id = (node.get("attrs") or {}).get("cardId")
            if isinstance(card_id, str) and card_id not in ids:
                ids.append(card_id)
    return ids


def link_snippet(raw, target_id, target_title, length=SNIPPET_LENGTH):
    """The text of the first block that links to target_id (the link shown as its current title),
    trimmed around the link. Empty when the note doesn't link there."""
    document = _document(raw)
    if document is None:
        return ""
    for block in _walk(document):
        if block.get("type") not in BLOCK_NODES:
            continue
        children = block.get("content") or []
        if not any(c.get("type") == NOTE_LINK and (c.get("attrs") or {}).get("cardId") == target_id for c in children):
            continue
        before, after, found = [], [], False
        for child in children:
            text = child.get("text", "") if child.get("type") == "text" else ""
            if child.get("type") == NOTE_LINK:
                if not found and (child.get("attrs") or {}).get("cardId") == target_id:
                    found = True
                    continue
                text = _link_label(child)
            (after if found else before).append(text)
        before_text, after_text = "".join(before), "".join(after)
        room = max(length - len(target_title), 20)
        lead = before_text[-(room // 2):] if len(before_text) > room // 2 else before_text
        tail = after_text[: room - len(lead)]
        prefix = "…" if len(lead) < len(before_text) else ""
        suffix = "…" if len(tail) < len(after_text) else ""
        return f"{prefix}{lead}{target_title}{tail}{suffix}".strip()
    return ""
