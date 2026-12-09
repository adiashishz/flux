import json

from apps.workspace.services.note_content import checklist_counts, preview_text, tiptap_to_markdown, tiptap_to_text


def doc(*blocks):
    return json.dumps({"type": "doc", "content": list(blocks)})


def paragraph(text):
    return {"type": "paragraph", "content": [{"type": "text", "text": text}]}


def task(text, checked, *nested):
    return {"type": "taskItem", "attrs": {"checked": checked}, "content": [paragraph(text), *nested]}


class TestChecklistCounts:
    def test_counts_done_and_total_including_nested_items(self):
        note = doc(
            paragraph("Intro"),
            {"type": "taskList", "content": [
                task("a", True),
                task("b", False, {"type": "taskList", "content": [task("c", True), task("d", False)]}),
            ]},
        )
        assert checklist_counts(note) == (2, 4)

    def test_bullet_lists_are_not_checklists(self):
        note = doc({"type": "bulletList", "content": [{"type": "listItem", "content": [paragraph("x")]}]})
        assert checklist_counts(note) == (0, 0)

    def test_legacy_markdown_and_junk_count_nothing(self):
        assert checklist_counts("- [x] markdown task") == (0, 0)
        assert checklist_counts("") == (0, 0)
        assert checklist_counts("[1, 2]") == (0, 0)


class TestPreviewText:
    def test_json_note_becomes_one_line_of_words(self):
        note = doc({"type": "heading", "content": [{"type": "text", "text": "Todo"}]}, paragraph("Fix the table"))
        assert preview_text(note) == "Todo Fix the table"

    def test_legacy_markdown_is_kept_and_cut_to_200(self):
        assert preview_text("y" * 300) == "y" * 200

    def test_tiptap_to_text_keeps_line_breaks_between_blocks(self):
        assert tiptap_to_text(doc(paragraph("a"), paragraph("b"))) == "a\nb"


def text(value, *marks, href=None):
    node = {"type": "text", "text": value}
    mark_list = [{"type": mark} for mark in marks]
    if href:
        mark_list.append({"type": "link", "attrs": {"href": href}})
    if mark_list:
        node["marks"] = mark_list
    return node


def items(kind, *texts):
    return {"type": kind, "content": [{"type": "listItem", "content": [paragraph(t)]} for t in texts]}


class TestTiptapToMarkdown:
    def test_headings_paragraphs_and_marks(self):
        note = doc(
            {"type": "heading", "attrs": {"level": 2}, "content": [text("Plan")]},
            {"type": "paragraph", "content": [
                text("Ship "), text("soon", "bold"), text(", "), text("maybe", "italic"), text(" — "),
                text("npm i", "code"), text(" "), text("docs", href="https://example.com"), text(" "),
                text("old", "strike"),
            ]},
        )
        assert tiptap_to_markdown(note) == (
            "## Plan\n\nShip **soon**, *maybe* — `npm i` [docs](https://example.com) ~~old~~"
        )

    def test_lists_checklists_and_nesting(self):
        nested = {"type": "listItem", "content": [paragraph("Parent"), items("bulletList", "Child")]}
        note = doc(
            {"type": "bulletList", "content": [nested]},
            {"type": "orderedList", "attrs": {"start": 3}, "content": items("orderedList", "c", "d")["content"]},
            {"type": "taskList", "content": [task("done", True), task("todo", False)]},
        )
        assert tiptap_to_markdown(note) == (
            "- Parent\n  - Child\n\n3. c\n4. d\n\n- [x] done\n- [ ] todo"
        )

    def test_code_quote_rule_and_breaks(self):
        note = doc(
            {"type": "codeBlock", "attrs": {"language": "py"}, "content": [text("print(1)\nprint(2)")]},
            {"type": "blockquote", "content": [paragraph("one"), paragraph("two")]},
            {"type": "horizontalRule"},
            {"type": "paragraph", "content": [text("a"), {"type": "hardBreak"}, text("b")]},
        )
        assert tiptap_to_markdown(note) == "```py\nprint(1)\nprint(2)\n```\n\n> one\n>\n> two\n\n---\n\na\\\nb"

    def test_card_links_use_live_titles_when_given(self):
        link = {"type": "noteLink", "attrs": {"cardId": "c1", "label": "Old title"}}
        note = doc({"type": "paragraph", "content": [text("See "), link]})
        assert tiptap_to_markdown(note) == "See [[Old title]]"
        assert tiptap_to_markdown(note, {"c1": "New title"}) == "See [[New title]]"

    def test_empty_blocks_are_dropped_and_legacy_markdown_is_kept(self):
        assert tiptap_to_markdown(doc({"type": "paragraph"}, paragraph("x"), {"type": "paragraph"})) == "x"
        assert tiptap_to_markdown("# Old *markdown* note\n") == "# Old *markdown* note"
        assert tiptap_to_markdown("") == ""
