import pytest
from rest_framework.test import APIClient

from apps.workspace.models import Card, CardLink
from apps.workspace.services import canvas_content
from apps.workspace.services.canvas_content import canvas_card_ids, canvas_to_text

from .factories import CardFactory, ColumnFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    return APIClient()


def shape(node_id, label, x=0, y=0, **data):
    return {"id": node_id, "type": "rect", "position": {"x": x, "y": y}, "data": {"label": label, **data}}


def card_node(node_id, card_id):
    return {"id": node_id, "type": "card", "position": {"x": 0, "y": 0}, "data": {"cardId": str(card_id)}}


def doc(nodes=(), edges=()):
    return {"version": 1, "nodes": list(nodes), "edges": list(edges), "viewport": {"x": 0, "y": 0, "zoom": 1}}


@pytest.fixture
def canvas_card(client):
    column = ColumnFactory()
    response = client.post(f"/api/v1/columns/{column.id}/cards/", {"title": "System sketch", "kind": "canvas"}, format="json")
    assert response.status_code == 201
    return Card.objects.get(id=response.json()["id"])


def patch(client, card, body):
    return client.patch(f"/api/v1/cards/{card.id}/", body, format="json")


def test_a_canvas_card_starts_with_an_empty_canvas(client, canvas_card):
    assert canvas_card.kind == "canvas"
    assert canvas_card.canvas == {"version": 1, "nodes": [], "edges": []}
    body = client.get(f"/api/v1/cards/{canvas_card.id}/").json()
    assert body["kind"] == "canvas" and body["canvas"]["nodes"] == []


def test_cards_are_notes_by_default(client):
    column = ColumnFactory()
    body = client.post(f"/api/v1/columns/{column.id}/cards/", {"title": "Plain"}, format="json").json()
    assert body["kind"] == "note"
    assert Card.objects.get(id=body["id"]).canvas is None


def test_unknown_kind_is_400(client):
    column = ColumnFactory()
    assert client.post(f"/api/v1/columns/{column.id}/cards/", {"title": "X", "kind": "image"}, format="json").status_code == 400


def test_kind_cannot_change(client, canvas_card):
    assert patch(client, canvas_card, {"kind": "note"}).status_code == 200
    canvas_card.refresh_from_db()
    assert canvas_card.kind == "canvas"


def test_saving_a_canvas_keeps_it_and_previews_its_labels(client, canvas_card):
    canvas = doc([shape("b", "Worker", x=0, y=200), shape("a", "API", x=0, y=0, sublabel="Django")])
    response = patch(client, canvas_card, {"canvas": canvas})
    assert response.status_code == 200
    assert response.json()["canvas"] == canvas
    assert response.json()["content_preview"] == "API · Django · Worker"


def test_the_note_wins_the_preview_when_there_is_one(client, canvas_card):
    note = '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Read me first"}]}]}'
    patch(client, canvas_card, {"content_markdown": note})
    body = patch(client, canvas_card, {"canvas": doc([shape("a", "API")])}).json()
    assert body["content_preview"] == "Read me first"


@pytest.mark.parametrize(
    "canvas",
    [
        [],
        {"nodes": []},
        {"nodes": {}, "edges": []},
        {"nodes": ["not an object"], "edges": []},
        None,
    ],
)
def test_malformed_canvases_are_400(client, canvas_card, canvas):
    assert patch(client, canvas_card, {"canvas": canvas}).status_code == 400


def test_oversized_canvases_are_400(client, canvas_card, monkeypatch):
    monkeypatch.setattr(canvas_content, "MAX_NODES", 2)
    assert patch(client, canvas_card, {"canvas": doc([shape(str(i), "x") for i in range(3)])}).status_code == 400
    monkeypatch.setattr(canvas_content, "MAX_BYTES", 50)
    assert patch(client, canvas_card, {"canvas": doc([shape("a", "x" * 100)])}).status_code == 400


def test_notes_cannot_take_a_canvas(client):
    card = CardFactory()
    assert patch(client, card, {"canvas": doc()}).status_code == 400


def test_linked_cards_on_a_canvas_become_backlinks(client, canvas_card):
    target, other = CardFactory(title="Auth service"), CardFactory()
    patch(client, canvas_card, {"canvas": doc([card_node("n1", target.id), card_node("n2", target.id), card_node("n3", other.id)])})
    assert set(CardLink.objects.filter(source=canvas_card).values_list("target_id", flat=True)) == {target.id, other.id}

    backlinks = client.get(f"/api/v1/cards/{target.id}/backlinks/").json()
    assert [(b["id"], b["kind"]) for b in backlinks] == [(str(canvas_card.id), "canvas")]

    patch(client, canvas_card, {"canvas": doc([card_node("n3", other.id)])})
    assert list(CardLink.objects.filter(source=canvas_card).values_list("target_id", flat=True)) == [other.id]


def test_note_links_and_canvas_links_are_combined(client, canvas_card):
    from_note, from_canvas = CardFactory(), CardFactory()
    note = (
        '{"type":"doc","content":[{"type":"paragraph","content":'
        f'[{{"type":"noteLink","attrs":{{"cardId":"{from_note.id}","label":"x"}}}}]}}]}}'
    )
    patch(client, canvas_card, {"content_markdown": note})
    patch(client, canvas_card, {"canvas": doc([card_node("n", from_canvas.id)])})
    assert set(CardLink.objects.filter(source=canvas_card).values_list("target_id", flat=True)) == {from_note.id, from_canvas.id}


def test_board_detail_has_the_kind_but_not_the_canvas(client, canvas_card):
    patch(client, canvas_card, {"canvas": doc([shape("a", "API")])})
    board = canvas_card.column.board
    body = client.get(f"/api/v1/boards/{board.id}/detail/").json()
    card = body["columns"][0]["cards"][0]
    assert card["kind"] == "canvas"
    assert "canvas" not in card and "content_markdown" not in card


def test_kind_comes_with_pinned_cards_lookup_and_search(client, canvas_card):
    patch(client, canvas_card, {"pinned": True})
    assert client.get("/api/v1/cards/pinned/").json()[0]["kind"] == "canvas"
    assert client.get(f"/api/v1/cards/lookup/?ids={canvas_card.id}").json()[0]["kind"] == "canvas"
    assert client.get("/api/v1/search/?q=System").json()[0]["kind"] == "canvas"


class TestCanvasContent:
    def test_text_reads_top_to_bottom_then_arrows_and_skips_linked_cards(self):
        canvas = doc(
            [shape("b", "Second", x=0, y=100), shape("a", "First", x=50, y=0), card_node("c", "x")],
            [{"id": "e", "source": "a", "target": "b", "data": {"label": "calls"}}],
        )
        assert canvas_to_text(canvas) == "First\nSecond\ncalls"

    def test_shapes_in_a_frame_read_after_the_frame_title(self):
        frame = {"id": "f", "type": "frame", "position": {"x": 100, "y": 100}, "data": {"label": "Request flow"}}
        canvas = doc([shape("a", "Inside", x=10, y=10) | {"parentId": "f"}, frame, shape("b", "Above", x=500, y=50)])
        assert canvas_to_text(canvas) == "Above\nRequest flow\nInside"

    def test_text_tolerates_odd_shapes(self):
        canvas = {"nodes": [{"id": "x"}, {"data": "nope"}, {"data": {"label": 3}}, "junk"], "edges": None}
        assert canvas_to_text(canvas) == ""
        assert canvas_to_text(None) == ""

    def test_card_ids_in_order_without_duplicates(self):
        canvas = doc([card_node("1", "b"), card_node("2", "a"), card_node("3", "b"), shape("4", "x", cardId="z")])
        assert canvas_card_ids(canvas) == ["b", "a", "z"]
        assert canvas_card_ids({"nodes": ["junk", {"data": {"cardId": 3}}]}) == []
