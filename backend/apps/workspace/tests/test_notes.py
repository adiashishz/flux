"""Standalone notes: cards on no board, listed under Notes in the sidebar."""
import json

import pytest
from rest_framework.test import APIClient

from apps.workspace.models import Card
from apps.workspace.selectors.dashboard_selectors import get_dashboard
from apps.workspace.services.card_service import CardService

from .factories import CardFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def api():
    return APIClient()


def link_to(card):
    doc = {"type": "doc", "content": [{"type": "paragraph", "content": [
        {"type": "noteLink", "attrs": {"cardId": str(card.id), "label": card.title}},
    ]}]}
    return json.dumps(doc)


def test_create_and_list_newest_first(api):
    first = api.post("/api/v1/notes/", {"title": "Ideas"}, format="json")
    second = api.post("/api/v1/notes/", {}, format="json")
    assert first.status_code == second.status_code == 201
    assert second.json()["title"] == "Untitled" and second.json()["kind"] == "note"
    assert [n["title"] for n in api.get("/api/v1/notes/").json()] == ["Untitled", "Ideas"]


def test_board_cards_are_not_notes(api):
    CardFactory(title="On a board")
    assert api.get("/api/v1/notes/").json() == []


def test_detail_has_no_board(api):
    note = CardService.create_note("Ideas")
    body = api.get(f"/api/v1/cards/{note.id}/").json()
    assert body["column_id"] is None and body["column_title"] is None


def test_edit_pin_and_delete_like_any_card(api):
    note = CardService.create_note("Ideas")
    body = api.patch(f"/api/v1/cards/{note.id}/", {"title": "Better ideas", "pinned": True}, format="json").json()
    assert body["title"] == "Better ideas" and body["pinned"] is True
    pinned = api.get("/api/v1/cards/pinned/").json()
    assert pinned[0]["board_id"] is None and pinned[0]["board_title"] is None
    assert api.delete(f"/api/v1/cards/{note.id}/").status_code == 204
    assert not Card.objects.filter(id=note.id).exists()


def test_links_and_backlinks_between_notes_and_cards(api):
    note = CardService.create_note("Ideas")
    card = CardFactory(title="Launch")
    CardService.update_card(note.id, content_markdown=link_to(card))
    CardService.update_card(card.id, content_markdown=link_to(note))

    backlinks = api.get(f"/api/v1/cards/{card.id}/backlinks/").json()
    assert backlinks[0]["title"] == "Ideas" and backlinks[0]["board_id"] is None
    lookup = api.get(f"/api/v1/cards/lookup/?ids={note.id}").json()
    assert lookup[0]["board_title"] is None
    assert api.get(f"/api/v1/cards/{note.id}/backlinks/").json()[0]["board_title"] == card.column.board.title


def test_title_search_finds_notes(api):
    CardService.create_note("Reading list")
    result = api.get("/api/v1/search/?q=reading").json()[0]
    assert result["title"] == "Reading list" and result["board_id"] is None and result["column_id"] is None


def test_notes_cannot_be_moved(api):
    note = CardService.create_note("Ideas")
    column = CardFactory().column
    response = api.post(f"/api/v1/cards/{note.id}/move/", {
        "source_column_id": str(column.id), "destination_column_id": str(column.id), "destination_index": 0,
    }, format="json")
    assert response.status_code == 400


def test_dashboard_leaves_notes_out():
    note = CardService.create_note("Ideas")
    data = get_dashboard()
    assert data["summary"]["open_cards"] == 0
    assert note.id not in [c.id for c in data["recent"]]
