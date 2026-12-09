import json

from apps.workspace.services.note_content import tiptap_to_markdown
from apps.workspace.services.note_markdown import markdown_to_tiptap

ROUND_TRIP = """## Plan

Ship **soon**, *maybe* — `npm i` [docs](https://example.com) ~~old~~ and see [[Card A]] or [[Nope]].

- Parent
  - Child

3. c
4. d

- [x] done
- [ ] todo **bold**
  - [ ] nested

```py
print(1)
```

> one
>
> two

---

a\\
b"""


def resolve(title):
    return ("card-a", "Card A") if title == "Card A" else None


def blocks(markdown, resolver=None):
    return markdown_to_tiptap(markdown, resolver)["content"]


def test_round_trips_through_the_reader():
    document = markdown_to_tiptap(ROUND_TRIP, resolve)
    assert tiptap_to_markdown(json.dumps(document)) == ROUND_TRIP


def test_checklists_become_task_lists():
    [task_list] = blocks("- [x] done\n- [ ] todo")
    assert task_list["type"] == "taskList"
    assert [item["attrs"]["checked"] for item in task_list["content"]] == [True, False]
    assert task_list["content"][0]["content"][0]["content"][0]["text"] == "done"


def test_a_list_that_is_only_partly_checkboxes_stays_a_bullet_list():
    [bullets] = blocks("- [x] done\n- plain")
    assert bullets["type"] == "bulletList"


def test_card_links_resolve_and_unknown_ones_stay_text():
    [paragraph] = blocks("See [[Card A]] and [[Nope]]", resolve)
    assert paragraph["content"] == [
        {"type": "text", "text": "See "},
        {"type": "noteLink", "attrs": {"cardId": "card-a", "label": "Card A"}},
        {"type": "text", "text": " and [[Nope]]"},
    ]


def test_no_card_links_inside_code():
    [paragraph] = blocks("`[[Card A]]`", resolve)
    assert paragraph["content"] == [{"type": "text", "text": "[[Card A]]", "marks": [{"type": "code"}]}]


def test_html_stays_text_and_images_become_links():
    [html, image] = blocks("<b>hi</b>\n\n![chart](https://x.test/c.png)")
    assert html["content"][0]["text"] == "<b>hi</b>"
    assert image["content"][0] == {
        "type": "text", "text": "chart", "marks": [{"type": "link", "attrs": {"href": "https://x.test/c.png"}}],
    }


def test_soft_line_breaks_are_spaces_like_in_the_editor():
    [paragraph] = blocks("one\ntwo")
    assert paragraph["content"] == [{"type": "text", "text": "one two"}]


def test_empty_markdown_is_one_empty_paragraph():
    assert markdown_to_tiptap("") == {"type": "doc", "content": [{"type": "paragraph"}]}
