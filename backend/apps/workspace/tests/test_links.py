import json
import uuid

import pytest
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.workspace.models import Card, CardLink
from apps.workspace.services.card_service import CardService
from apps.workspace.services.note_content import link_snippet, linked_card_ids, preview_text

from .factories import CardFactory

pytestmark = pytest.mark.django_db


def link(card_id, label="Old title"):
    return {"type": "noteLink", "attrs": {"cardId": str(card_id), "label": label}}


def note(*paragraphs):
    return json.dumps({"type": "doc", "content": [{"type": "paragraph", "content": list(p)} for p in paragraphs]})


def text(value):
    return {"type": "text", "text": value}


class TestNoteContent:
    def test_linked_ids_in_order_without_duplicates(self):
        a, b = uuid.uuid4(), uuid.uuid4()
        raw = note([text("see "), link(a), text(" and "), link(b)], [link(a)])
        assert linked_card_ids(raw) == [str(a), str(b)]
        assert linked_card_ids("# markdown [[x]]") == []

    def test_links_show_their_label_in_plain_text(self):
        raw = note([text("Quotes come from "), link(uuid.uuid4(), "Beta feedback"), text(".")])
        assert preview_text(raw) == "Quotes come from Beta feedback."

    def test_snippet_shows_the_current_title_around_the_link(self):
        target = uuid.uuid4()
        raw = note([text("Intro.")], [text("Thu: finish "), link(target, "stale"), text(" before the newsletter.")])
        assert link_snippet(raw, str(target), "Write launch announcement") == (
            "Thu: finish Write launch announcement before the newsletter."
        )
        assert link_snippet(raw, str(uuid.uuid4()), "x") == ""

    def test_long_snippets_are_trimmed_around_the_link(self):
        target = uuid.uuid4()
        raw = note([text("a" * 300), link(target), text("b" * 300)])
        snippet = link_snippet(raw, str(target), "Target")
        assert "Target" in snippet and snippet.startswith("…") and snippet.endswith("…")
        assert len(snippet) <= 145


class TestLinkSync:
    def test_saving_a_note_adds_and_removes_links(self):
        source, a, b = CardFactory(), CardFactory(), CardFactory()
        CardService.update_card(source.id, content_markdown=note([link(a.id), link(b.id)]))
        assert set(CardLink.objects.values_list("target_id", flat=True)) == {a.id, b.id}
        CardService.update_card(source.id, content_markdown=note([link(b.id)]))
        assert list(CardLink.objects.values_list("target_id", flat=True)) == [b.id]

    def test_self_links_and_unknown_or_bad_ids_are_ignored(self):
        source = CardFactory()
        bad = {"type": "noteLink", "attrs": {"cardId": "not-a-uuid"}}
        CardService.update_card(source.id, content_markdown=note([link(source.id), link(uuid.uuid4()), bad]))
        assert CardLink.objects.count() == 0

    def test_deleting_either_card_removes_the_link(self):
        source, target = CardFactory(), CardFactory()
        CardService.update_card(source.id, content_markdown=note([link(target.id)]))
        target.delete()
        assert CardLink.objects.count() == 0


class TestEndpoints:
    def test_lookup_returns_current_titles_and_skips_bad_ids(self):
        card = CardFactory(title="Beta feedback synthesis")
        ids = ",".join([str(card.id), "nope", str(uuid.uuid4())])
        rows = APIClient().get(f"/api/v1/cards/lookup/?ids={ids}").json()
        assert [(r["id"], r["title"], r["board_id"]) for r in rows] == [
            (str(card.id), "Beta feedback synthesis", str(card.column.board_id))
        ]

    def test_backlinks_list_sources_with_snippets(self):
        target = CardFactory(title="Write launch announcement")
        source = CardFactory(title="Release notes v2.0")
        CardService.update_card(
            source.id, content_markdown=note([text("The full story is in "), link(target.id, "old"), text(".")])
        )
        rows = APIClient().get(f"/api/v1/cards/{target.id}/backlinks/").json()
        assert rows == [{
            "id": str(source.id), "kind": "note", "title": "Release notes v2.0", "column_title": source.column.title,
            "board_id": str(source.column.board_id), "board_title": source.column.board.title,
            "workspace_id": str(source.column.board.workspace_id),
            "snippet": "The full story is in Write launch announcement.",
        }]
        assert APIClient().get(f"/api/v1/cards/{uuid.uuid4()}/backlinks/").status_code == 404


def test_seed_links_demo_notes_by_title():
    call_command("seed_demo")
    target = Card.objects.get(title="Write launch announcement")
    sources = sorted(CardLink.objects.filter(target=target).values_list("source__title", flat=True))
    assert sources == ["Launch week plan", "Plan next week", "Release notes v2.0"]
    assert CardLink.objects.filter(source=target, target__title="Beta feedback synthesis").exists()
    assert '"demoTitle"' not in target.content_markdown
