"""Writing card notes from Markdown, for the MCP connector: Markdown in, TipTap JSON out.

The editor's schema (StarterKit, task lists, noteLink) is the target: paragraphs, headings, bullet, ordered and
task lists (`- [ ]` / `- [x]`), code blocks, quotes, rules, hard breaks; bold, italic, strike, code and links.
`[[Title]]` becomes a link to that card when `resolve(title)` finds it, else stays text. Raw HTML stays text.
The reverse is note_content.tiptap_to_markdown.
"""
import re

from markdown_it import MarkdownIt

from apps.workspace.services.note_content import NOTE_LINK

_parser = MarkdownIt("commonmark", {"html": False}).enable("strikethrough")

CARD_LINK = re.compile(r"\[\[([^\[\]\n]{1,200})\]\]")
TASK_PREFIX = re.compile(r"^\[([ xX])\]\s+")
INLINE_MARKS = {"strong": "bold", "em": "italic", "s": "strike"}


def _paragraph(content=None):
    return {"type": "paragraph", "content": content} if content else {"type": "paragraph"}


def _add_text(nodes, text, marks):
    if not text:
        return
    previous = nodes[-1] if nodes else None
    if previous and previous.get("type") == "text" and previous.get("marks", []) == marks:
        previous["text"] += text
        return
    node = {"type": "text", "text": text}
    if marks:
        node["marks"] = [dict(mark) for mark in marks]
    nodes.append(node)


def _without(marks, kind):
    """Close the innermost open mark of this kind."""
    for index in range(len(marks) - 1, -1, -1):
        if marks[index]["type"] == kind:
            return marks[:index] + marks[index + 1:]
    return marks


def _card_links(nodes, resolve):
    """Split `[[Title]]` out of plain text runs (not code, not inside a link) into noteLink nodes."""
    if resolve is None:
        return nodes
    result = []
    for node in nodes:
        marks = node.get("marks", [])
        if node.get("type") != "text" or any(mark["type"] in {"code", "link"} for mark in marks):
            result.append(node)
            continue
        text, start = node["text"], 0
        for match in CARD_LINK.finditer(text):
            found = resolve(match.group(1).strip())
            if not found:
                continue
            card_id, title = found
            _add_text(result, text[start:match.start()], marks)
            result.append({"type": NOTE_LINK, "attrs": {"cardId": card_id, "label": title}})
            start = match.end()
        _add_text(result, text[start:], marks)
    return result


def _inline(token, resolve):
    nodes, marks = [], []
    for child in token.children or []:
        kind = child.type
        if kind == "text":
            _add_text(nodes, child.content, marks)
        elif kind == "code_inline":
            _add_text(nodes, child.content, [*marks, {"type": "code"}])
        elif kind == "softbreak":
            _add_text(nodes, " ", marks)
        elif kind == "hardbreak":
            nodes.append({"type": "hardBreak"})
        elif kind.endswith("_open") and kind[:-5] in INLINE_MARKS:
            marks = [*marks, {"type": INLINE_MARKS[kind[:-5]]}]
        elif kind.endswith("_close") and kind[:-6] in INLINE_MARKS:
            marks = _without(marks, INLINE_MARKS[kind[:-6]])
        elif kind == "link_open":
            marks = [*marks, {"type": "link", "attrs": {"href": child.attrGet("href")}}]
        elif kind == "link_close":
            marks = _without(marks, "link")
        elif kind == "image":
            # The editor has no images: keep the alt text, linked to the image.
            alt = "".join(grandchild.content for grandchild in child.children or []) or "image"
            _add_text(nodes, alt, [*marks, {"type": "link", "attrs": {"href": child.attrGet("src")}}])
        elif child.content:
            _add_text(nodes, child.content, marks)
    return _card_links(nodes, resolve)


def _task_items(items):
    """A bullet list whose items all start with [ ] or [x] is a checklist."""
    tasks = []
    for item in items:
        first = (item.get("content") or [{}])[0]
        lead = (first.get("content") or [{}])[0] if first.get("type") == "paragraph" else {}
        match = TASK_PREFIX.match(lead.get("text", "")) if lead.get("type") == "text" else None
        if not match:
            return None
        rest = lead["text"][match.end():]
        paragraph_content = ([{**lead, "text": rest}] if rest else []) + first["content"][1:]
        tasks.append({
            "type": "taskItem",
            "attrs": {"checked": match.group(1) != " "},
            "content": [_paragraph(paragraph_content), *item["content"][1:]],
        })
    return tasks


def _list_items(tokens, index, end, resolve):
    items = []
    while index < len(tokens) and tokens[index].type != end:
        if tokens[index].type == "list_item_open":
            content, index = _blocks(tokens, index + 1, "list_item_close", resolve)
            if not content or content[0]["type"] != "paragraph":
                content = [_paragraph(), *content]
            items.append({"type": "listItem", "content": content})
        else:
            index += 1
    return items, index + 1


def _blocks(tokens, index, end, resolve):
    nodes = []
    while index < len(tokens):
        token = tokens[index]
        kind = token.type
        if kind == end:
            return nodes, index + 1
        if kind == "paragraph_open":
            nodes.append(_paragraph(_inline(tokens[index + 1], resolve)))
            index += 3
        elif kind == "heading_open":
            level = int(token.tag[1])
            heading = {"type": "heading", "attrs": {"level": level}}
            content = _inline(tokens[index + 1], resolve)
            nodes.append({**heading, "content": content} if content else heading)
            index += 3
        elif kind == "bullet_list_open":
            items, index = _list_items(tokens, index + 1, "bullet_list_close", resolve)
            tasks = _task_items(items)
            nodes.append({"type": "taskList", "content": tasks} if tasks else {"type": "bulletList", "content": items})
        elif kind == "ordered_list_open":
            start = int(token.attrGet("start") or 1)
            items, index = _list_items(tokens, index + 1, "ordered_list_close", resolve)
            nodes.append({"type": "orderedList", "attrs": {"start": start}, "content": items})
        elif kind == "blockquote_open":
            content, index = _blocks(tokens, index + 1, "blockquote_close", resolve)
            nodes.append({"type": "blockquote", "content": content or [_paragraph()]})
        elif kind in {"fence", "code_block"}:
            code = token.content.rstrip("\n")
            language = token.info.strip().split()[0] if token.info.strip() else None
            block = {"type": "codeBlock", "attrs": {"language": language}}
            nodes.append({**block, "content": [{"type": "text", "text": code}]} if code else block)
            index += 1
        elif kind == "hr":
            nodes.append({"type": "horizontalRule"})
            index += 1
        elif kind == "html_block" and token.content.strip():
            nodes.append(_paragraph([{"type": "text", "text": token.content.strip()}]))
            index += 1
        else:
            index += 1
    return nodes, index


def markdown_blocks(markdown, resolve=None):
    """The TipTap blocks for some Markdown. `resolve(title)` returns (card_id, title) or None."""
    blocks, _ = _blocks(_parser.parse(markdown or ""), 0, None, resolve)
    return blocks


def markdown_to_tiptap(markdown, resolve=None):
    """A whole TipTap document for some Markdown; an empty note is one empty paragraph, as the editor makes it."""
    return {"type": "doc", "content": markdown_blocks(markdown, resolve) or [_paragraph()]}
