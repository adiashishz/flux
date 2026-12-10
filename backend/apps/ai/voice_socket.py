"""Live dictation's WebSocket (desktop app): /api/v1/ai/voice/live/. Django has no WebSockets, so this sits in
front of it in the ASGI stack (desktop_main.py), like the MCP connector.

The window connects, the server loads the live model (if warm hasn't) and says {"type": "ready"}. The window
sends the microphone as binary messages (16 kHz mono float32, little-endian, any length) and {"type": "stop"}
when the user stops. The server answers with the session's events (services/voice_live.py), then
{"type": "done"} after the stop, and closes. Anything that goes wrong is one {"type": "error", "message"}
before the close.

Only the app's own window gets in: the same per-launch token as every request (the Electron shell adds the
header to the handshake), from the same origin.
"""
import asyncio
import contextlib
import hmac
import json
import logging
from urllib.parse import urlsplit

import numpy as np
from django.conf import settings

from apps.ai.services import voice, voice_live

logger = logging.getLogger(__name__)

PATH = "/api/v1/ai/voice/live"
MAX_PIECE_BYTES = 256 * 1024  # 4 s of audio; the app sends 0.1 s at a time
FAILED = "Dictation failed. Try again, or download the live model again in Settings → Voice."


def _header(scope, name):
    for key, value in scope.get("headers") or []:
        if key == name:
            return value.decode("latin-1")
    return ""


def allowed(scope):
    """Voice on, the launch's token (when there is one, as DesktopTokenMiddleware), and no other site's page."""
    if not getattr(settings, "VOICE_ENABLED", False):
        return False
    token = getattr(settings, "DESKTOP_TOKEN", "")
    if token and not hmac.compare_digest(_header(scope, b"x-flux-token").encode(), token.encode()):
        return False
    origin = _header(scope, b"origin")
    return not origin or urlsplit(origin).netloc == _header(scope, b"host")


class LiveDictationApp:
    """ASGI: the live dictation socket, everything else to the app it wraps. Other WebSockets are refused
    (Django would fail on them)."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "websocket":
            await self.app(scope, receive, send)
        elif scope["path"].rstrip("/") == PATH and allowed(scope):
            await dictate(receive, send)
        else:
            await receive()  # websocket.connect
            await send({"type": "websocket.close", "code": 1008})


async def _send(send, event):
    await send({"type": "websocket.send", "text": json.dumps(event)})


async def _close(send, code=1000):
    await send({"type": "websocket.close", "code": code})


async def dictate(receive, send):
    message = await receive()
    if message["type"] != "websocket.connect":
        return
    await send({"type": "websocket.accept"})
    # The model and decoding run in a worker thread: the app's other requests don't wait behind them.
    try:
        session = await asyncio.to_thread(voice_live.start)
    except voice.VoiceError as exc:
        await _send(send, {"type": "error", "message": str(exc)})
        await _close(send)
        return
    except Exception:
        logger.exception("Live dictation couldn't start")
        await _send(send, {"type": "error", "message": FAILED})
        await _close(send)
        return
    await _send(send, {"type": "ready"})

    try:
        while True:
            message = await receive()
            if message["type"] == "websocket.disconnect":
                await asyncio.to_thread(session.finish)  # lets the model unload when idle
                return
            if message.get("bytes") is not None:
                piece = message["bytes"]
                if len(piece) > MAX_PIECE_BYTES or len(piece) % 4:
                    raise voice.VoiceError("The microphone sent audio Flux can't read.")
                events = await asyncio.to_thread(session.feed, np.frombuffer(piece, dtype="<f4"))
                for event in events:
                    await _send(send, event)
            elif _is_stop(message.get("text")):
                for event in await asyncio.to_thread(session.finish):
                    await _send(send, event)
                await _send(send, {"type": "done"})
                await _close(send)
                return
    except voice.VoiceError as exc:
        error = str(exc)
    except Exception:
        logger.exception("Live dictation failed")
        error = FAILED
    await asyncio.to_thread(session.finish)
    with contextlib.suppress(Exception):  # the window may be gone already
        await _send(send, {"type": "error", "message": error})
        await _close(send)


def _is_stop(text):
    try:
        return json.loads(text or "").get("type") == "stop"
    except (ValueError, AttributeError):
        return False


def with_live_dictation(app):
    return LiveDictationApp(app)
