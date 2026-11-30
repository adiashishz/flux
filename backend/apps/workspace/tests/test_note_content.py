import json

from apps.workspace.services.note_content import checklist_counts, preview_text, tiptap_to_text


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
