from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.workspace.constants import column_status
from apps.workspace.models import Card
from apps.workspace.selectors.dashboard_selectors import get_dashboard

from .factories import BoardFactory, CardFactory, ColumnFactory, WorkspaceFactory

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(
    "title, status",
    [
        ("Done", "done"), ("  shipped ", "done"), ("Review", "review"), ("In  Review", "review"),
        ("QA", "review"), ("In progress", "in_progress"), ("doing", "in_progress"),
        ("Interviewing", "in_progress"), ("To do", "todo"), ("Backlog", "todo"), ("Undone", "todo"),
    ],
)
def test_column_status_by_title(title, status):
    assert column_status(title) == status


def cards(column, n, **fields):
    return [CardFactory(column=column, **fields) for _ in range(n)]


@pytest.fixture
def studio():
    """Studio workspace: one board with 2 to do, 1 in progress, 1 in review, 3 done."""
    workspace = WorkspaceFactory(title="Studio")
    board = BoardFactory(workspace=workspace, title="Launch")
    today = timezone.localdate()
    cards(ColumnFactory(board=board, title="To do"), 1, due_date=today - timedelta(days=2))
    cards(ColumnFactory(board=board, title="Backlog"), 1, due_date=today + timedelta(days=3))
    cards(ColumnFactory(board=board, title="Doing"), 1, due_date=today + timedelta(days=9))
    cards(ColumnFactory(board=board, title="Review"), 1)
    cards(ColumnFactory(board=board, title="Done"), 3, due_date=today - timedelta(days=1))
    return workspace, board


def test_board_bucket_and_due_counts(studio):
    board = get_dashboard()["boards"][0]
    assert board.status_counts == {"todo": 2, "in_progress": 1, "review": 1, "done": 3}
    # Done cards never count as due or overdue.
    # Due this week is today..today+6, so only the Backlog card (+3 days) counts; +9 days doesn't.
    assert (board.due_week_count, board.overdue_count) == (1, 1)


def test_totals_and_groups(studio):
    personal = BoardFactory(workspace=None, title="Mine")
    cards(ColumnFactory(board=personal, title="To do"), 2)
    WorkspaceFactory(title="Empty workspace")

    data = get_dashboard()
    assert data["totals"] == {
        "todo": 4, "in_progress": 1, "review": 1, "done": 3,
        "boards": 2, "workspaces": 1, "cards": 9, "open": 6, "due_week": 1, "overdue": 1,
    }
    assert [(g["title"], g["todo"], g["done"]) for g in data["groups"]] == [("Studio", 2, 3), ("Personal", 2, 0)]


def test_endpoint_shape(studio):
    body = APIClient().get("/api/v1/dashboard/").json()
    board = body["boards"][0]
    assert board["title"] == "Launch" and board["workspace_title"] == "Studio"
    assert (board["todo_count"], board["in_progress_count"], board["review_count"], board["done_count"]) == (2, 1, 1, 3)
    assert [c["title"] for c in body["due"]] and all(c["column_title"] != "Done" for c in body["due"])
    assert body["groups"][0]["key"] == str(studio[0].id)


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
    data = get_dashboard()
    assert titles(data["due"]) == ["Open"]
    assert "Finished" not in titles(data["recent"]) + titles(data["quiet"])
    assert data["summary"]["open_cards"] == 1


def test_this_week_covers_overdue_through_day_six(board):
    _, todo, _ = board
    today = timezone.localdate()
    make_card(todo, "Day 6", due=today + timedelta(days=6))
    make_card(todo, "Day 7", due=today + timedelta(days=7))
    make_card(todo, "Overdue", due=today - timedelta(days=3))
    make_card(todo, "Today", due=today)
    make_card(todo, "No date")
    assert titles(get_dashboard()["due"]) == ["Overdue", "Today", "Day 6"]


def test_recent_is_newest_edit_first(board):
    _, todo, _ = board
    make_card(todo, "Older", age=timedelta(days=2))
    make_card(todo, "Newest", age=timedelta(minutes=5))
    assert titles(get_dashboard()["recent"])[:2] == ["Newest", "Older"]


def test_quiet_starts_after_fourteen_days(board):
    _, todo, _ = board
    make_card(todo, "13 days", age=timedelta(days=13))
    make_card(todo, "15 days", age=timedelta(days=15))
    make_card(todo, "40 days", age=timedelta(days=40))
    data = get_dashboard()
    assert titles(data["quiet"]) == ["40 days", "15 days"]
    assert data["summary"]["quiet"] == 2


def test_summary_counts(board):
    _, todo, _ = board
    today = timezone.localdate()
    make_card(todo, "a", due=today)
    make_card(todo, "b", due=today - timedelta(days=1))
    other = ColumnFactory(board=BoardFactory(), title="Doing")
    make_card(other, "c", age=timedelta(days=10))
    assert get_dashboard()["summary"] == {
        "open_cards": 3, "active_boards": 1, "due_today": 1, "overdue": 1, "quiet": 0,
    }


def test_endpoint_sends_summary_recent_and_quiet(board):
    _, todo, _ = board
    make_card(todo, "Fresh")
    make_card(todo, "Stale", age=timedelta(days=20))
    body = APIClient().get("/api/v1/dashboard/").json()
    assert body["summary"]["quiet"] == 1
    assert body["recent"][0]["title"] == "Fresh" and body["recent"][0]["board_title"] == "Launch"
    assert [c["title"] for c in body["quiet"]] == ["Stale"]
