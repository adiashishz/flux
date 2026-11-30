import pytest
from rest_framework.test import APIClient

from .factories import BoardFactory, CardFactory, ColumnFactory, WorkspaceFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    return APIClient()


def fill(board):
    todo = ColumnFactory(board=board, title="To do")
    done = ColumnFactory(board=board, title="Done")
    CardFactory(column=todo)
    CardFactory(column=todo)
    CardFactory(column=done)


def test_personal_board_list_has_progress(client):
    board = BoardFactory(workspace=None)
    fill(board)
    row = client.get("/api/v1/boards/").json()[0]
    assert (row["card_count"], row["done_count"]) == (3, 1)
    assert row["last_activity_at"] is not None


def test_workspace_detail_boards_have_progress(client):
    workspace = WorkspaceFactory()
    fill(BoardFactory(workspace=workspace))
    BoardFactory(workspace=workspace)
    rows = client.get(f"/api/v1/workspaces/{workspace.id}/").json()["boards"]
    assert [(r["card_count"], r["done_count"]) for r in rows] == [(3, 1), (0, 0)]


def test_board_lists_keep_their_manual_order(client):
    # Aggregate queries drop Meta.ordering, so the order must be explicit.
    for position in (3000, 1000, 2000):
        fill(BoardFactory(workspace=None, position=position, title=f"P{position}"))
    assert [b["title"] for b in client.get("/api/v1/boards/").json()] == ["P1000", "P2000", "P3000"]


def test_created_board_still_serializes(client):
    response = client.post("/api/v1/boards/", {"title": "New"}, format="json")
    assert response.status_code == 201
    body = response.json()
    assert (body["card_count"], body["done_count"], body["last_activity_at"]) == (0, 0, None)
