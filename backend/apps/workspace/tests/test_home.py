from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.workspace.models import Card

from .factories import BoardFactory, CardFactory, ColumnFactory

pytestmark = pytest.mark.django_db


def make_card(column, title, *, due=None, age=timedelta(hours=1)):
    card = CardFactory(column=column, title=title, due_date=due)
    Card.objects.filter(id=card.id).update(updated_at=timezone.now() - age)
    return card


@pytest.fixture
def board():
    board = BoardFactory(title="Launch")
    return board, ColumnFactory(board=board, title="To do"), ColumnFactory(board=board, title="  DONE ")


def test_endpoint_lists_boards_by_activity_with_columns(board):
    launch, todo, done = board
    quiet_board = BoardFactory(title="Quiet board", workspace=None)
    make_card(ColumnFactory(board=quiet_board, title="Ideas"), "old", age=timedelta(days=20))
    make_card(todo, "fresh")
    make_card(done, "shipped", age=timedelta(days=2))
    empty = BoardFactory(title="Empty", workspace=None)

    body = APIClient().get("/api/v1/home/").json()
    boards = [b["title"] for b in body["boards"]]
    assert boards == ["Launch", "Quiet board", "Empty"]
    first = body["boards"][0]
    assert (first["card_count"], first["done_count"]) == (2, 1)
    assert first["workspace_title"] == launch.workspace.title
    assert [(c["title"], c["is_done"]) for c in first["columns"]] == [("To do", False), ("  DONE ", True)]
    assert body["boards"][2]["last_activity_at"] is None and empty.workspace is None
    assert set(body) == {"today", "boards", "notes"}


def test_endpoint_lists_notes_by_last_edit():
    from apps.workspace.services.card_service import CardService

    older = CardService.create_note("Older")
    CardService.create_note("Newer")
    CardService.update_card(older.id, title="Older, edited")
    make_card(ColumnFactory(), "On a board")
    notes = APIClient().get("/api/v1/home/").json()["notes"]
    assert [n["title"] for n in notes] == ["Older, edited", "Newer"]
    assert "content_preview" in notes[0]
    assert (notes[0]["checklist_done"], notes[0]["checklist_total"]) == (0, 0)
