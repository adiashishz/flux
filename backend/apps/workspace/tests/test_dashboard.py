from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.workspace.constants import column_status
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
