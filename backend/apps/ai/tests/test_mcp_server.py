import json

import pytest
from rest_framework.test import APIClient
from starlette.testclient import TestClient

from apps.ai import tools
from apps.ai.mcp_server import ConnectorApp, claude_code_command
from apps.ai.services import connector_state
from apps.ai.tools import CONNECTOR_TOOLS, run_tool
from apps.workspace.constants import CANVAS
from apps.workspace.models import Card
from apps.workspace.services.card_service import CardService
from apps.workspace.tests.factories import CardFactory

KEY = "flux_test-key"
ACCEPT = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}


@pytest.fixture(autouse=True)
def data_dir(settings, tmp_path):
    """connector.json goes in the desktop data folder; a fresh one per test."""
    settings.DATA_DIR = tmp_path
    return tmp_path


def note_json(*blocks):
    return json.dumps({"type": "doc", "content": list(blocks)})


def paragraph(*nodes):
    return {"type": "paragraph", "content": list(nodes)}


@pytest.mark.django_db
class TestConnectorTools:
    def test_connector_tools(self):
        by_name = {tool.name: tool for tool in CONNECTOR_TOOLS}
        assert {name for name, tool in by_name.items() if tool.read_only} == {
            "list_boards", "get_board", "search_cards", "list_notes", "read_card",
        }
        assert {name for name, tool in by_name.items() if not tool.read_only} == {
            "create_card", "update_card", "move_card", "create_note", "write_note",
        }
        assert {name for name, tool in by_name.items() if tool.destructive} == {"update_card", "move_card", "write_note"}

    def test_delete_is_unknown_to_the_connector(self):
        card = CardFactory()
        ok, data = run_tool("delete_card", {"card_id": str(card.id)}, tools.CONNECTOR_TOOLS_BY_NAME)
        assert not ok and "Unknown tool" in data["error"]

    def test_the_assistant_keeps_its_own_tool_list(self):
        assert "read_card" not in tools.TOOLS_BY_NAME
        assert "create_card" in tools.TOOLS_BY_NAME

    def test_list_notes_leaves_out_board_cards(self):
        CardFactory(title="On a board")
        note = CardService.create_note("Ideas")
        ok, data = run_tool("list_notes", {}, tools.CONNECTOR_TOOLS_BY_NAME)
        assert ok
        assert [item["card_id"] for item in data["notes"]] == [str(note.id)]

    def test_read_card_gives_the_note_as_markdown_with_live_link_titles(self):
        target = CardFactory(title="Renamed target")
        link = {"type": "noteLink", "attrs": {"cardId": str(target.id), "label": "Old label"}}
        card = CardFactory(
            title="Plan",
            content_markdown=note_json(
                {"type": "heading", "attrs": {"level": 2}, "content": [{"type": "text", "text": "Today"}]},
                paragraph({"type": "text", "text": "See "}, link),
            ),
        )
        ok, data = run_tool("read_card", {"card_id": str(card.id)}, tools.CONNECTOR_TOOLS_BY_NAME)
        assert ok
        assert data["note"] == "## Today\n\nSee [[Renamed target]]"
        assert data["board_title"] == card.column.board.title
        assert data["column_title"] == card.column.title
        assert data["note_truncated"] is False
        assert "canvas_text" not in data

    def test_read_card_on_a_standalone_note_has_no_place(self):
        note = CardService.create_note("Loose")
        ok, data = run_tool("read_card", {"card_id": str(note.id)}, tools.CONNECTOR_TOOLS_BY_NAME)
        assert ok and data["board_title"] is None and data["column_title"] is None

    def test_read_card_includes_canvas_text(self):
        canvas = {
            "version": 1,
            "nodes": [{"id": "n1", "type": "shape", "position": {"x": 0, "y": 0}, "data": {"label": "Big idea"}}],
            "edges": [],
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        }
        card = CardFactory(kind=CANVAS, canvas=canvas)
        ok, data = run_tool("read_card", {"card_id": str(card.id)}, tools.CONNECTOR_TOOLS_BY_NAME)
        assert ok and "Big idea" in data["canvas_text"]

    def test_long_notes_are_cut_and_flagged(self, monkeypatch):
        monkeypatch.setattr(tools, "NOTE_MAX_CHARS", 10)
        card = CardFactory(content_markdown=note_json(paragraph({"type": "text", "text": "x" * 50})))
        ok, data = run_tool("read_card", {"card_id": str(card.id)}, tools.CONNECTOR_TOOLS_BY_NAME)
        assert ok and len(data["note"]) == 10 and data["note_truncated"] is True


async def django_stub(scope, receive, send):
    await send({"type": "http.response.start", "status": 200, "headers": [(b"content-type", b"text/plain")]})
    await send({"type": "http.response.body", "body": b"django"})


@pytest.fixture
def client():
    with TestClient(ConnectorApp(django_stub, KEY)) as test_client:
        yield test_client


def rpc(client, method, params=None, key=KEY, request_id=1):
    headers = {**ACCEPT, "MCP-Protocol-Version": "2025-06-18"}
    if key:
        headers["Authorization"] = f"Bearer {key}"
    body = {"jsonrpc": "2.0", "id": request_id, "method": method, "params": params or {}}
    return client.post("/mcp", headers=headers, json=body)


class TestConnectorApp:
    def test_requires_the_key(self, client):
        assert rpc(client, "tools/list", key=None).status_code == 403
        assert rpc(client, "tools/list", key="wrong").status_code == 403

    def test_switched_off_refuses_even_the_right_key(self, client):
        connector_state.set_on(False)
        response = rpc(client, "tools/list")
        assert response.status_code == 403
        assert "switched off" in response.text
        connector_state.set_on(True)
        assert rpc(client, "tools/list").status_code == 200

    def test_the_wrong_key_does_not_learn_the_switch(self, client):
        connector_state.set_on(False)
        assert "wrong connector key" in rpc(client, "tools/list", key="wrong").text

    def test_listing_tools_is_not_a_use(self, client):
        rpc(client, "tools/list")
        assert connector_state.read()["last_used_at"] is None

    def test_everything_else_goes_to_django(self, client):
        response = client.get("/api/v1/health/", headers={"Authorization": f"Bearer {KEY}"})
        assert response.text == "django"
        assert client.get("/mcpx").text == "django"

    def test_initialize_and_list_tools(self, client):
        init = rpc(client, "initialize", {
            "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "0"},
        })
        assert init.status_code == 200
        assert init.json()["result"]["serverInfo"]["name"] == "flux"

        listed = {tool["name"]: tool for tool in rpc(client, "tools/list", request_id=2).json()["result"]["tools"]}
        assert set(listed) == {tool.name for tool in CONNECTOR_TOOLS}
        assert listed["read_card"]["annotations"]["readOnlyHint"] is True
        assert listed["create_note"]["annotations"] == {"readOnlyHint": False, "destructiveHint": False, "openWorldHint": False}
        assert listed["write_note"]["annotations"]["destructiveHint"] is True

    def test_refuses_an_empty_key(self):
        with pytest.raises(ValueError):
            ConnectorApp(django_stub, "")


@pytest.mark.django_db(transaction=True)
def test_call_tool_over_http(client):
    note = CardService.create_note("Reachable note")
    response = rpc(client, "tools/call", {"name": "read_card", "arguments": {"card_id": str(note.id)}})
    result = response.json()["result"]
    assert result["isError"] is False
    assert json.loads(result["content"][0]["text"])["title"] == "Reachable note"

    failed = rpc(client, "tools/call", {"name": "read_card", "arguments": {"card_id": "nope"}}, request_id=2)
    assert failed.json()["result"]["isError"] is True

    state = connector_state.read()
    assert state["last_tool"] == "read_card" and state["last_used_at"]
    assert state["last_write_at"] is None  # reading isn't writing


@pytest.mark.django_db(transaction=True)
def test_writes_are_recorded_for_the_app(client):
    note = CardService.create_note("Written")
    arguments = {"card_id": str(note.id), "markdown": "More"}
    result = rpc(client, "tools/call", {"name": "write_note", "arguments": arguments}).json()["result"]
    assert result["isError"] is False
    state = connector_state.read()
    assert state["last_write_at"] and state["recent_writes"][-1]["card_id"] == str(note.id)

    failed = {"name": "write_note", "arguments": {"card_id": str(note.id), "markdown": ""}}
    rpc(client, "tools/call", failed, request_id=2)
    assert len(connector_state.read()["recent_writes"]) == 1  # a failed write isn't one


def test_claude_code_command():
    command = claude_code_command(47800, KEY)
    assert command == (
        'claude mcp add --transport http --scope user flux http://127.0.0.1:47800/mcp '
        '--header "Authorization: Bearer flux_test-key"'
    )


@pytest.mark.django_db
class TestConnectorView:
    @pytest.fixture
    def desktop(self, settings):
        settings.MCP_KEY = KEY
        settings.DESKTOP_TOKEN = "launch-token"
        settings.DESKTOP_PORT = 47800

    def test_off_outside_the_desktop_app(self):
        data = APIClient().get("/api/v1/ai/connector/").json()
        assert data["enabled"] is False and data["command"] is None and data["tools"] == []
        assert APIClient().patch("/api/v1/ai/connector/", {"on": False}, format="json").status_code == 404

    def test_switch_and_last_use(self, desktop):
        data = APIClient().get("/api/v1/ai/connector/").json()
        assert data["on"] is True and data["last_used_at"] is None

        assert APIClient().patch("/api/v1/ai/connector/", {"on": False}, format="json").json()["on"] is False
        assert connector_state.read()["on"] is False

        connector_state.record_use("list_notes")
        data = APIClient().get("/api/v1/ai/connector/").json()
        assert data["last_tool"] == "list_notes" and data["last_used_at"]

    def test_switch_needs_a_boolean(self, desktop):
        assert APIClient().patch("/api/v1/ai/connector/", {}, format="json").status_code == 400

    def test_desktop_app_gets_the_command(self, desktop):
        data = APIClient().get("/api/v1/ai/connector/").json()
        assert data["enabled"] is True
        assert data["url"] == "http://127.0.0.1:47800/mcp"
        assert data["command"] == claude_code_command(47800, KEY)
        assert {tool["name"] for tool in data["tools"]} == {tool.name for tool in CONNECTOR_TOOLS}


def test_state_defaults_to_on_and_survives_a_broken_file(data_dir):
    assert connector_state.read() == {
        "on": True, "last_used_at": None, "last_tool": None, "last_write_at": None, "recent_writes": [],
    }
    (data_dir / connector_state.FILE).write_text("{not json")
    assert connector_state.read()["on"] is True
    connector_state.set_on(False)
    assert json.loads((data_dir / connector_state.FILE).read_text())["on"] is False



def test_recent_writes_keep_the_last_few(data_dir):
    for index in range(connector_state.RECENT_WRITES + 5):
        connector_state.record_write(f"card-{index}")
    writes = connector_state.read()["recent_writes"]
    assert len(writes) == connector_state.RECENT_WRITES
    assert writes[-1]["card_id"] == f"card-{connector_state.RECENT_WRITES + 4}"


def _note(card):
    card.refresh_from_db()
    return json.loads(card.content_markdown)


def _texts(document):
    return [node.get("text") for block in document["content"] for node in block.get("content") or []]


@pytest.mark.django_db
class TestWriteTools:
    def run(self, name, **arguments):
        return run_tool(name, arguments, tools.CONNECTOR_TOOLS_BY_NAME)

    def test_create_note_with_markdown_and_links(self):
        target = CardFactory(title="Launch plan")
        ok, data = self.run("create_note", title="Ideas", markdown="- [x] one\n- [ ] two\n\nSee [[launch plan]] and [[Nowhere]].")
        assert ok
        assert data["column_id"] is None and data["checklist"] == {"done": 1, "total": 2}
        assert data["unresolved_links"] == ["Nowhere"]
        paragraph = json.loads(Card.objects.get(id=data["card_id"]).content_markdown)["content"][1]
        link = next(node for node in paragraph["content"] if node["type"] == "noteLink")
        assert link["attrs"] == {"cardId": str(target.id), "label": "Launch plan"}

    def test_create_note_without_text(self):
        ok, data = self.run("create_note", title="Empty")
        assert ok and Card.objects.get(id=data["card_id"]).content_markdown == ""

    def test_append_keeps_the_note_and_drops_its_trailing_empty_line(self):
        card = CardFactory(content_markdown=note_json(paragraph({"type": "text", "text": "Old"}), {"type": "paragraph"}))
        ok, data = self.run("write_note", card_id=str(card.id), markdown="New")
        assert ok and data["mode"] == "append"
        assert _texts(_note(card)) == ["Old", "New"]

    def test_append_to_a_legacy_markdown_note(self):
        card = CardFactory(content_markdown="# Old note\n\nkept")
        ok, _ = self.run("write_note", card_id=str(card.id), markdown="added")
        document = _note(card)
        assert ok and document["content"][0]["type"] == "heading"
        assert _texts(document) == ["Old note", "kept", "added"]

    def test_replace(self):
        card = CardFactory(content_markdown=note_json(paragraph({"type": "text", "text": "Old"})))
        ok, _ = self.run("write_note", card_id=str(card.id), markdown="## Fresh", mode="replace")
        assert ok and _texts(_note(card)) == ["Fresh"]

    @pytest.mark.parametrize("title", ["New name", "Old name"])
    def test_replace_keeps_links_to_renamed_cards(self, title):
        target = CardFactory(title="New name")
        link = {"type": "noteLink", "attrs": {"cardId": str(target.id), "label": "Old name"}}
        card = CardFactory(content_markdown=note_json(paragraph(link)))
        # Claude read it as [[New name]] (the live title); an old copy might still say [[Old name]].
        ok, data = self.run("write_note", card_id=str(card.id), markdown=f"[[{title}]]", mode="replace")
        assert ok and data["unresolved_links"] == []
        assert _note(card)["content"][0]["content"][0]["attrs"]["cardId"] == str(target.id)

    def test_ambiguous_titles_stay_text(self):
        CardFactory(title="Twin")
        CardFactory(title="Twin")
        card = CardFactory()
        ok, data = self.run("write_note", card_id=str(card.id), markdown="[[Twin]]")
        assert ok and data["unresolved_links"] == ["Twin"]
        assert _texts(_note(card)) == ["[[Twin]]"]

    def test_rejects_bad_input(self, monkeypatch):
        card = CardFactory()
        assert not self.run("write_note", card_id=str(card.id), markdown="  ")[0]
        assert not self.run("write_note", card_id=str(card.id), markdown="x", mode="prepend")[0]
        monkeypatch.setattr(tools, "NOTE_WRITE_MAX", 5)
        ok, data = self.run("write_note", card_id=str(card.id), markdown="x" * 6)
        assert not ok and "too long" in data["error"]

    def test_writing_updates_preview_and_counts(self):
        card = CardFactory()
        ok, data = self.run("write_note", card_id=str(card.id), markdown="- [x] a\n- [ ] b")
        card.refresh_from_db()
        assert ok and card.checklist_total == 2 and card.content_preview == "a b"
