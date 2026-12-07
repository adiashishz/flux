"""Settings → AI → Test: one tiny model call to show that the provider, key and model work."""
import time

from apps.ai.services.providers import LLMError, build_provider, resolve_with
from apps.ai.services.providers.presets import PRESETS

CHECK_TIMEOUT = 20.0
SYSTEM = "You are a connection check. Reply with the single word OK."


def _missing(config):
    """What the form still needs, in the form's words (resolve() speaks in environment variables)."""
    preset = PRESETS[config.name]
    if preset.needs_key and not config.api_key:
        return "Enter an API key."
    if preset.kind == "openai" and not config.base_url:
        return "Enter the server URL."
    if not config.model:
        return "Enter a model."
    return config.problem


def check_provider(name, model="", base_url="", api_key=""):
    """Returns {ok, latency_ms, provider, model} or {ok: False, error}. Works with AI turned off,
    so the settings can be checked before switching it on. Never returns the key."""
    config = resolve_with(name, model, base_url, api_key)
    if config.name not in PRESETS:
        return {"ok": False, "error": config.problem}
    if config.problem:
        return {"ok": False, "provider": config.name, "model": config.model, "error": _missing(config)}

    provider = build_provider(config)
    provider.timeout = CHECK_TIMEOUT
    provider.max_retries = 0
    started = time.monotonic()
    try:
        # Drain the stream: the turn result only arrives after the last piece of text.
        for _ in provider.stream_turn(system=SYSTEM, messages=[{"role": "user", "content": "ping"}], tools=[]):
            pass
    except LLMError as error:
        return {"ok": False, "provider": config.name, "model": config.model, "error": str(error)}
    latency_ms = round((time.monotonic() - started) * 1000)
    return {"ok": True, "provider": config.name, "model": config.model, "latency_ms": latency_ms}
