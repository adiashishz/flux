import pytest
from rest_framework.test import APIClient

from apps.workspace.models import Board, Column

from .factories import BoardFactory, CardFactory, ColumnFactory, WorkspaceFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    return APIClient()


def column_titles(board_id):
    return list(Column.objects.filter(board_id=board_id).order_by("position").values_list("title", flat=True))


def test_simple_template_starts_with_three_columns(client):
    response = client.post("/api/v1/boards/", {"title": "Roadmap", "template": "simple"}, format="json")
    assert response.status_code == 201
    assert column_titles(response.json()["id"]) == ["To do", "In progress", "Done"]
    assert response.json()["column_count"] == 3


def test_empty_template_and_default_have_no_columns(client):
    empty = client.post("/api/v1/boards/", {"title": "A", "template": "empty"}, format="json").json()
    default = client.post("/api/v1/boards/", {"title": "B"}, format="json").json()
    assert column_titles(empty["id"]) == []
    assert column_titles(default["id"]) == []


def test_unknown_template_is_rejected(client):
    response = client.post("/api/v1/boards/", {"title": "A", "template": "kanban"}, format="json")
    assert response.status_code == 400


def test_workspace_board_create_uses_template_and_appends(client):
    workspace = WorkspaceFactory()
    BoardFactory(workspace=workspace, position=1000)
    response = client.post(
        f"/api/v1/workspaces/{workspace.id}/boards/", {"title": "New", "template": "simple"}, format="json"
    )
    assert response.status_code == 201
    body = response.json()
    assert body["workspace_id"] == str(workspace.id)
    assert body["position"] == 2000
    assert len(column_titles(body["id"])) == 3


def test_pin_keeps_original_time_and_unpin_clears(client):
    board = BoardFactory(workspace=None)
    url = f"/api/v1/boards/{board.id}/"
    assert client.patch(url, {"pinned": True}, format="json").json()["pinned"] is True
    first = Board.objects.get(id=board.id).pinned_at
    client.patch(url, {"pinned": True}, format="json")
    assert Board.objects.get(id=board.id).pinned_at == first
    assert client.patch(url, {"pinned": False}, format="json").json()["pinned"] is False
    assert Board.objects.get(id=board.id).pinned_at is None


def test_pinned_list_is_newest_first_with_workspace(client):
    workspace = WorkspaceFactory(color="green")
    older = BoardFactory(workspace=workspace)
    newer = BoardFactory(workspace=None)
    BoardFactory(workspace=None)  # not pinned
    client.patch(f"/api/v1/boards/{older.id}/", {"pinned": True}, format="json")
    client.patch(f"/api/v1/boards/{newer.id}/", {"pinned": True}, format="json")
    rows = client.get("/api/v1/boards/pinned/").json()
    assert [r["id"] for r in rows] == [str(newer.id), str(older.id)]
    assert rows[1]["workspace_color"] == "green"
    assert rows[0]["workspace_id"] is None


def test_patch_updates_title_and_description(client):
    board = BoardFactory(workspace=None)
    response = client.patch(
        f"/api/v1/boards/{board.id}/", {"title": "Renamed", "description": "Why"}, format="json"
    )
    assert response.status_code == 200
    board.refresh_from_db()
    assert (board.title, board.description) == ("Renamed", "Why")


def test_get_board_has_real_card_count(client):
    board = BoardFactory(workspace=None)
    column = ColumnFactory(board=board)
    CardFactory(column=column)
    CardFactory(column=column)
    body = client.get(f"/api/v1/boards/{board.id}/").json()
    assert (body["column_count"], body["card_count"]) == (1, 2)


def test_delete_board_removes_columns(client):
    board = BoardFactory(workspace=None)
    ColumnFactory(board=board)
    assert client.delete(f"/api/v1/boards/{board.id}/").status_code == 204
    assert not Column.objects.filter(board_id=board.id).exists()
