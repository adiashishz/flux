import uuid

import pytest
from django.core.management import call_command
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from apps.ai.tools import run_tool
from apps.workspace.models import Card, Tag
from apps.workspace.services.card_service import CardService
from apps.workspace.services.tag_service import TagService

from .factories import CardFactory, ColumnFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    return APIClient()


class TestTagService:
    def test_names_are_unique_ignoring_case_and_spaces(self):
        first = TagService.create_tag("Research")
        assert TagService.create_tag("  research ") == first
        assert Tag.objects.count() == 1

    def test_colours_go_round_in_order(self):
        colours = [TagService.create_tag(f"t{i}").color for i in range(7)]
        assert colours == ["blue", "purple", "green", "amber", "red", "gray", "blue"]

    def test_rename_cannot_clash(self):
        TagService.create_tag("Copy")
        design = TagService.create_tag("Design")
        with pytest.raises(ValidationError):
            TagService.update_tag(design.id, name="COPY")

    def test_bad_colour_and_empty_name_are_rejected(self):
        with pytest.raises(ValidationError):
            TagService.create_tag("x", color="pink")
        with pytest.raises(ValidationError):
            TagService.create_tag("   ")


class TestTagApi:
    def test_create_list_rename_delete(self, client):
        created = client.post("/api/v1/tags/", {"name": "Launch", "color": "purple"}, format="json")
        assert created.status_code == 201
        tag_id = created.json()["id"]
        assert client.get("/api/v1/tags/").json() == [{"id": tag_id, "name": "Launch", "color": "purple"}]
        assert client.patch(f"/api/v1/tags/{tag_id}/", {"color": "red"}, format="json").json()["color"] == "red"
        assert client.delete(f"/api/v1/tags/{tag_id}/").status_code == 204
        assert client.delete(f"/api/v1/tags/{tag_id}/").status_code == 404

    def test_card_tags_are_set_by_id_and_returned(self, client):
        card = CardFactory()
        research, copy = TagService.create_tag("Research"), TagService.create_tag("Copy")
        body = client.patch(f"/api/v1/cards/{card.id}/", {"tag_ids": [str(copy.id), str(research.id)]}, format="json").json()
        assert [t["name"] for t in body["tags"]] == ["Copy", "Research"]
        assert "tag_ids" not in body
        body = client.patch(f"/api/v1/cards/{card.id}/", {"tag_ids": []}, format="json").json()
        assert body["tags"] == []

    def test_unknown_tag_id_is_400(self, client):
        card = CardFactory()
        response = client.patch(f"/api/v1/cards/{card.id}/", {"tag_ids": [str(uuid.uuid4())]}, format="json")
        assert response.status_code == 400

    def test_deleting_a_tag_removes_it_from_cards(self, client):
        card = CardFactory()
        tag = TagService.create_tag("Temp")
        CardService.update_card(card.id, tag_ids=[tag.id])
        client.delete(f"/api/v1/tags/{tag.id}/")
        assert card.tags.count() == 0

    def test_board_detail_tags_dont_add_queries_per_card(self, client, django_assert_max_num_queries):
        column = ColumnFactory()
        tag = TagService.create_tag("Research")
        for _ in range(8):
            CardService.update_card(CardFactory(column=column).id, tag_ids=[tag.id])
        with django_assert_max_num_queries(8):
            body = client.get(f"/api/v1/boards/{column.board_id}/detail/").json()
        assert all(card["tags"][0]["name"] == "Research" for card in body["columns"][0]["cards"])


class TestAiTags:
    def test_update_card_replaces_tags_and_creates_missing_ones(self):
        card = CardFactory()
        TagService.create_tag("Research")
        ok, data = run_tool("update_card", {"card_id": str(card.id), "tags": ["research", "Urgent"]})
        assert ok and data["tags"] == ["Research", "Urgent"]
        ok, data = run_tool("update_card", {"card_id": str(card.id), "tags": []})
        assert ok and data["tags"] == []

    def test_bad_tags_argument_is_an_error(self):
        card = CardFactory()
        ok, data = run_tool("update_card", {"card_id": str(card.id), "tags": "Research"})
        assert not ok and "list of tag names" in data["error"]

    def test_get_board_lists_tag_names(self):
        card = CardFactory()
        CardService.update_card(card.id, tag_ids=[TagService.create_tag("Design").id])
        ok, data = run_tool("get_board", {"board_id": str(card.column.board_id)})
        assert ok and data["columns"][0]["cards"][0]["tags"] == ["Design"]


def test_seed_tags_and_clear_keeps_tags_you_use():
    call_command("seed_demo")
    launch = Card.objects.get(title="Write launch announcement")
    assert sorted(t.name for t in launch.tags.all()) == ["Copy", "Launch"]
    mine = CardFactory()
    CardService.update_card(mine.id, tag_ids=[Tag.objects.get(name="Research").id])
    call_command("seed_demo", "--clear")
    assert sorted(Tag.objects.values_list("name", flat=True)) == ["Research"]
