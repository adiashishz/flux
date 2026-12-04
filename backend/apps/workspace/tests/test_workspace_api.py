import pytest
from rest_framework.test import APIClient

from apps.workspace.models import Board, Workspace

from .factories import BoardFactory, WorkspaceFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    return APIClient()


def test_create_workspace_with_colour(client):
    response = client.post("/api/v1/workspaces/", {"title": "Research", "color": "green"}, format="json")
    assert response.status_code == 201
    assert response.json()["color"] == "green"


def test_create_workspace_defaults_to_blue(client):
    assert client.post("/api/v1/workspaces/", {"title": "Studio"}, format="json").json()["color"] == "blue"


def test_unknown_colour_is_rejected(client):
    response = client.post("/api/v1/workspaces/", {"title": "X", "color": "teal"}, format="json")
    assert response.status_code == 400


def test_patch_colour(client):
    workspace = WorkspaceFactory()
    response = client.patch(f"/api/v1/workspaces/{workspace.id}/", {"color": "purple"}, format="json")
    assert response.status_code == 200
    assert Workspace.objects.get(id=workspace.id).color == "purple"


def test_delete_workspace_removes_its_boards(client):
    workspace = WorkspaceFactory()
    BoardFactory(workspace=workspace)
    assert client.delete(f"/api/v1/workspaces/{workspace.id}/").status_code == 204
    assert not Board.objects.filter(workspace_id=workspace.id).exists()
