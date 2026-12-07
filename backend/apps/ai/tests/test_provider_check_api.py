import pytest
from rest_framework.test import APIClient

from apps.ai.services import provider_check
from apps.ai.services.providers import LLMError

pytestmark = pytest.mark.django_db
URL = "/api/v1/ai/check/"


@pytest.fixture(autouse=True)
def configured(settings):
    settings.AI_ENABLED = False  # the check works before AI is switched on
    settings.AI_PROVIDER = "gemini"
    settings.AI_MODEL = "gem-model"
    settings.AI_API_KEY = "saved-key"
    settings.AI_BASE_URL = ""
    settings.AI_PROVIDER_KEYS = {}
    settings.DESKTOP_TOKEN = ""


class FakeProvider:
    def __init__(self, config, error=None):
        self.config = config
        self.error = error

    def stream_turn(self, *, system, messages, tools):
        if self.error:
            raise LLMError(self.error)
        yield ("text", "OK")
        yield ("turn", None)


@pytest.fixture
def built(monkeypatch):
    """Records the configs the check builds providers from; set .error to make the call fail."""
    state = {"configs": [], "error": None}

    def build(config):
        state["configs"].append(config)
        return FakeProvider(config, state["error"])

    monkeypatch.setattr(provider_check, "build_provider", build)
    return state


def check(body=None):
    return APIClient().post(URL, body or {}, format="json")


def test_a_working_provider_reports_its_latency(built):
    body = check().json()
    assert body["ok"] is True and body["provider"] == "gemini" and body["model"] == "gem-model"
    assert isinstance(body["latency_ms"], int)


def test_a_provider_error_is_reported_not_raised(built):
    built["error"] = "gemini rejected the API key."
    response = check()
    assert response.status_code == 200
    assert response.json() == {"ok": False, "provider": "gemini", "model": "gem-model", "error": "gemini rejected the API key."}


def test_the_key_is_never_returned(built):
    assert "saved-key" not in check().content.decode()


def test_without_the_desktop_token_the_body_is_ignored(built):
    check({"provider": "groq", "model": "x", "api_key": "k", "base_url": "http://evil.example/v1"})
    config = built["configs"][0]
    assert (config.name, config.model, config.api_key) == ("gemini", "gem-model", "saved-key")


def test_on_desktop_unsaved_settings_are_tested(built, settings):
    settings.DESKTOP_TOKEN = "t"
    body = check({"provider": "groq", "model": "llama", "api_key": "new-key"}).json()
    config = built["configs"][0]
    assert body["ok"] is True
    assert (config.name, config.model, config.api_key, config.base_url) == (
        "groq", "llama", "new-key", "https://api.groq.com/openai/v1"
    )


def test_on_desktop_the_saved_key_is_reused_only_for_the_saved_provider(built, settings):
    settings.DESKTOP_TOKEN = "t"
    assert check({"provider": "gemini"}).json()["ok"] is True
    assert built["configs"][0].api_key == "saved-key"

    body = check({"provider": "groq", "model": "llama"}).json()
    assert body == {"ok": False, "provider": "groq", "model": "llama", "error": "Enter an API key."}
    assert len(built["configs"]) == 1  # nothing was sent to groq


def test_on_desktop_a_missing_server_url_or_model_is_asked_for(built, settings):
    settings.DESKTOP_TOKEN = "t"
    assert check({"provider": "openai_compatible", "model": "m"}).json()["error"] == "Enter the server URL."
    assert check({"provider": "ollama"}).json()["error"] == "Enter a model."


def test_on_desktop_an_unknown_provider_is_a_bad_request(built, settings):
    settings.DESKTOP_TOKEN = "t"
    assert check({"provider": "nope"}).status_code == 400
