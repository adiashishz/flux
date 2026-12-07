import json

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from apps.ai.services import diagram as diagram_service
from apps.ai.services.diagram import Diagram, DiagramEdge, DiagramNode, clean_diagram
from apps.ai.services.llm import LLMError
from apps.ai.services.text import build_card_text
from apps.workspace.tests.factories import CardFactory

pytestmark = pytest.mark.django_db

USAGE = {"input_tokens": 50, "output_tokens": 20}


@pytest.fixture(autouse=True)
def enabled(settings):
    settings.AI_ENABLED = True
    settings.AI_PROVIDER_KEYS = {"anthropic": "test-key"}
    cache.clear()


@pytest.fixture
def model(monkeypatch):
    """Scripted structured_completion: returns `fake.answer` (or raises it) and records the call."""
    calls = []

    def fake(*, system, messages, output_model):
        calls.append({"system": system, "messages": messages, "output_model": output_model})
        if isinstance(fake.answer, Exception):
            raise fake.answer
        return fake.answer, USAGE

    monkeypatch.setattr(diagram_service, "structured_completion", fake)
    fake.calls = calls
    fake.answer = Diagram(
        title="Request flow",
        nodes=[
            DiagramNode(id="client", label="Client", shape="ellipse"),
            DiagramNode(id="api", label="API", sublabel="Django", color="indigo"),
            DiagramNode(id="db", label="Postgres", shape="database"),
        ],
        edges=[
            DiagramEdge(source="client", target="api", label="HTTPS"),
            DiagramEdge(source="api", target="db", dashed=True),
        ],
    )
    return fake


def post(body):
    return APIClient().post("/api/v1/ai/diagrams/", body, format="json")


def test_returns_the_diagram_without_saving_anything(model):
    response = post({"prompt": "how a request reaches the database"})
    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "Request flow"
    assert [n["id"] for n in body["nodes"]] == ["client", "api", "db"]
    assert body["nodes"][1] == {"id": "api", "label": "API", "sublabel": "Django", "shape": "rect", "color": "indigo"}
    assert body["edges"][1] == {"source": "api", "target": "db", "label": "", "dashed": True}
    assert "how a request reaches the database" in model.calls[0]["messages"][0]["content"]


def test_card_notes_are_sent_as_background(model):
    note = json.dumps({"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Uses Redis for jobs"}]}]})
    card = CardFactory(title="Architecture", content_markdown=note)
    assert post({"prompt": "draw it", "card_id": str(card.id)}).status_code == 200
    content = model.calls[0]["messages"][0]["content"]
    assert "Architecture" in content and "Uses Redis for jobs" in content


def test_unknown_card_is_404(model):
    assert post({"prompt": "draw it", "card_id": "00000000-0000-0000-0000-000000000000"}).status_code == 404


def test_disabled_ai_is_503(settings, model):
    settings.AI_ENABLED = False
    assert post({"prompt": "draw it"}).status_code == 503
    assert model.calls == []


def test_prompt_is_required(model):
    assert post({"prompt": ""}).status_code == 400


def test_provider_errors_are_502_with_their_message(model):
    model.answer = LLMError("The provider is busy. Try again in a moment.")
    response = post({"prompt": "draw it"})
    assert response.status_code == 502
    assert response.json()["detail"] == "The provider is busy. Try again in a moment."


def test_an_empty_diagram_is_502(model):
    model.answer = Diagram(title="Nothing", nodes=[], edges=[])
    assert post({"prompt": "draw it"}).status_code == 502


def test_clean_drops_bad_shapes_and_arrows():
    raw = Diagram(
        title="  A   title ",
        nodes=[
            DiagramNode(id="a", label="A"),
            DiagramNode(id="a", label="Duplicate"),
            DiagramNode(id="b", label="  B  "),
            DiagramNode(id="c", label="   "),
        ],
        edges=[
            DiagramEdge(source="a", target="b"),
            DiagramEdge(source="a", target="b", label="again"),
            DiagramEdge(source="a", target="missing"),
            DiagramEdge(source="b", target="b"),
            DiagramEdge(source="b", target="a"),
        ],
    )
    cleaned = clean_diagram(raw)
    assert cleaned["title"] == "A title"
    assert [(n["id"], n["label"]) for n in cleaned["nodes"]] == [("a", "A"), ("b", "B")]
    assert [(e["source"], e["target"]) for e in cleaned["edges"]] == [("a", "b"), ("b", "a")]


def test_clean_caps_the_number_of_shapes():
    raw = Diagram(title="Big", nodes=[DiagramNode(id=f"n{i}", label=f"N{i}") for i in range(50)])
    assert len(clean_diagram(raw)["nodes"]) == diagram_service.MAX_NODES


def test_card_text_includes_canvas_labels():
    card = CardFactory(
        title="Whiteboard",
        kind="canvas",
        canvas={
            "version": 1,
            "nodes": [{"id": "1", "type": "rect", "position": {"x": 0, "y": 0}, "data": {"label": "Ingest", "sublabel": "Celery"}}],
            "edges": [{"id": "e", "source": "1", "target": "1", "data": {"label": "retry"}}],
        },
    )
    text = build_card_text(card)
    assert "Ingest" in text and "Celery" in text and "retry" in text
