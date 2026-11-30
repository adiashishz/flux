from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.workspace.models import Card
from apps.workspace.selectors.home_selectors import get_home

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


def titles(cards):
    return [card.title for card in cards]


def test_cards_in_done_columns_are_never_open(board):
    _, todo, done = board
    today = timezone.localdate()
    make_card(todo, "Open", due=today)
    make_card(done, "Finished", due=today, age=timedelta(days=30))
    home = get_home()
    assert titles(home["this_week"]) == ["Open"]
    assert "Finished" not in titles(home["recent"]) + titles(home["quiet"])
    assert home["summary"]["open_cards"] == 1


def test_this_week_covers_overdue_through_day_six(board):
    _, todo, _ = board
    today = timezone.localdate()
    make_card(todo, "Day 6", due=today + timedelta(days=6))
    make_card(todo, "Day 7", due=today + timedelta(days=7))
    make_card(todo, "Overdue", due=today - timedelta(days=3))
    make_card(todo, "Today", due=today)
    make_card(todo, "No date")
    assert titles(get_home()["this_week"]) == ["Overdue", "Today", "Day 6"]


def test_recent_is_newest_edit_first(board):
    _, todo, _ = board
    make_card(todo, "Older", age=timedelta(days=2))
    make_card(todo, "Newest", age=timedelta(minutes=5))
    assert titles(get_home()["recent"])[:2] == ["Newest", "Older"]


def test_quiet_starts_after_fourteen_days(board):
    _, todo, _ = board
    make_card(todo, "13 days", age=timedelta(days=13))
    make_card(todo, "15 days", age=timedelta(days=15))
    make_card(todo, "40 days", age=timedelta(days=40))
    home = get_home()
    assert titles(home["quiet"]) == ["40 days", "15 days"]
    assert home["summary"]["quiet"] == 2


def test_summary_counts(board):
    _, todo, _ = board
    today = timezone.localdate()
    make_card(todo, "a", due=today)
    make_card(todo, "b", due=today - timedelta(days=1))
    other = ColumnFactory(board=BoardFactory(), title="Doing")
    make_card(other, "c", age=timedelta(days=10))
    assert get_home()["summary"] == {
        "open_cards": 3, "active_boards": 1, "due_today": 1, "overdue": 1, "quiet": 0,
    }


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
    assert body["recent"][0]["board_title"] == "Launch"
