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


def link_labels(raw):
    """(card_id, label) for every card link in the note, labels as saved (the title when it was linked)."""
    document = _document(raw)
    if document is None:
        return []
    pairs = []
    for node in _walk(document):
        attrs = node.get("attrs") or {}
        if node.get("type") == NOTE_LINK and isinstance(attrs.get("cardId"), str):
            pairs.append((attrs["cardId"], attrs.get("label") or ""))
    return pairs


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


# Markdown for readers outside the app (the MCP connector). Marks are written innermost first.
MARKDOWN_MARKS = {"code": ("`", "`"), "bold": ("**", "**"), "italic": ("*", "*"), "strike": ("~~", "~~")}


def _inline_markdown(nodes, titles=None):
    parts = []
    for node in nodes or []:
        kind = node.get("type")
        if kind == "text":
            text = node.get("text", "")
            marks = node.get("marks") or []
            names = {mark.get("type") for mark in marks}
            for name, (left, right) in MARKDOWN_MARKS.items():
                if name in names:
                    text = f"{left}{text}{right}"
            link = next((mark for mark in marks if mark.get("type") == "link"), None)
            href = ((link or {}).get("attrs") or {}).get("href")
            parts.append(f"[{text}]({href})" if href else text)
        elif kind == NOTE_LINK:
            parts.append(f"[[{_link_label(node, titles)}]]")
        elif kind == "hardBreak":
            parts.append("\\\n")  # a backslash at the end of a line: Markdown's hard break
    return "".join(parts)


def _indent(text, prefix):
    return "\n".join(prefix + line if line else line for line in text.split("\n"))


def _list_item_markdown(item, marker, titles):
    """A list item: its first paragraph after the marker, anything after (nested lists) indented under it."""
    blocks = [_block_markdown(child, titles) for child in item.get("content") or []]
    blocks = [block for block in blocks if block] or [""]
    first, rest = blocks[0], blocks[1:]
    lines = f"{marker} {first}".rstrip()
    # Nested blocks line up with the item's text; a checkbox is part of the text, not the marker.
    pad = " " * (len(marker.split(" ")[0]) + 1)
    for block in rest:
        lines += "\n" + _indent(block, pad)
    return lines


def _block_markdown(node, titles=None):
    kind = node.get("type")
    attrs = node.get("attrs") or {}
    content = node.get("content") or []
    if kind == "paragraph":
        return _inline_markdown(content, titles)
    if kind == "heading":
        level = min(max(int(attrs.get("level") or 1), 1), 6)
        return f"{'#' * level} {_inline_markdown(content, titles)}"
    if kind == "bulletList":
        return "\n".join(_list_item_markdown(item, "-", titles) for item in content)
    if kind == "orderedList":
        start = int(attrs.get("start") or 1)
        return "\n".join(_list_item_markdown(item, f"{start + i}.", titles) for i, item in enumerate(content))
    if kind == "taskList":
        return "\n".join(
            _list_item_markdown(item, "- [x]" if (item.get("attrs") or {}).get("checked") else "- [ ]", titles)
            for item in content
        )
    if kind == "codeBlock":
        code = "".join(child.get("text", "") for child in content)
        return f"```{attrs.get('language') or ''}\n{code}\n```"
    if kind == "blockquote":
        quoted = "\n\n".join(_block_markdown(child, titles) for child in content)
        return "\n".join(f"> {line}" if line else ">" for line in quoted.split("\n"))
    if kind == "horizontalRule":
        return "---"
    if kind in {"listItem", "taskItem"}:
        return _list_item_markdown(node, "-", titles)
    return "\n\n".join(filter(None, (_block_markdown(child, titles) for child in content)))


def tiptap_to_markdown(raw, titles=None):
    """The note as Markdown: headings, lists, checklists, code, quotes, links; links to other cards as
    [[Title]] (live titles from `titles`, {card_id: title}, when given). Legacy markdown notes come back as is."""
    if not raw:
        return ""
    document = _document(raw)
    if document is None:
        return raw.strip()
    blocks = (_block_markdown(child, titles) for child in document.get("content") or [])
    return "\n\n".join(block for block in blocks if block.strip()).strip()
