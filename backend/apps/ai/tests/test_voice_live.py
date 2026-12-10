"""Live dictation: the session's events (services/voice_live.py) and the WebSocket (voice_socket.py), on a
fake recognizer that says scripted words as the audio's time passes."""
import asyncio
import json

import numpy as np
import pytest

from apps.ai import voice_socket
from apps.ai.services import voice, voice_live

RATE = voice.SAMPLE_RATE


class FakeStream:
    def __init__(self):
        self.samples = 0
        self.waiting = 0
        self.finished = False

    def accept_waveform(self, rate, samples):
        assert rate == RATE and samples.dtype == np.float32
        self.samples += len(samples)
        self.waiting += 1

    def input_finished(self):
        self.finished = True


class FakeRecognizer:
    """script: [(seconds of audio, all the text by then)]."""

    def __init__(self, script):
        self.script = script

    def create_stream(self):
        return FakeStream()

    def is_ready(self, stream):
        return stream.waiting > 0

    def decode_stream(self, stream):
        stream.waiting -= 1

    def get_result(self, stream):
        heard = stream.samples / RATE
        return next((text for at, text in reversed(self.script) if heard >= at), "")


SCRIPT = [(0.5, "Call"), (1.0, "Call Priya"), (3.0, "Call Priya. Then"), (3.5, "Call Priya. Then ship")]


def pieces(seconds, size=0.1):
    return [np.zeros(int(size * RATE), np.float32) for _ in range(round(seconds / size))]


@pytest.fixture(autouse=True)
def no_unload(monkeypatch, settings, tmp_path):
    settings.DATA_DIR = tmp_path
    settings.VOICE_ENABLED = True
    settings.DESKTOP_TOKEN = ""
    monkeypatch.setattr(voice, "_schedule_unload", lambda: None)


def session(script=SCRIPT):
    return voice_live.LiveSession(FakeRecognizer(script))


def feed_all(live, seconds):
    return [event for piece in pieces(seconds) for event in live.feed(piece)]


# --- the session ----------------------------------------------------------------------------------------


def test_words_show_as_they_come_and_settle_after_a_pause():
    live = session()
    assert feed_all(live, 2.0) == [
        {"type": "partial", "text": "Call"},
        {"type": "partial", "text": "Call Priya"},
        {"type": "final", "text": "Call Priya"},  # 0.8 s without new words
    ]
    # After a final, partials carry only the new words, with their leading punctuation and space.
    assert feed_all(live, 1.6) == [{"type": "partial", "text": ". Then"}, {"type": "partial", "text": ". Then ship"}]
    assert live.finish() == [{"type": "final", "text": ". Then ship"}]


def test_stopping_brings_out_the_last_words():
    live = session([(0.5, "Call"), (1.2, "Call Priya")])
    assert feed_all(live, 0.6) == [{"type": "partial", "text": "Call"}]
    # The 0.8 s of silence fed at the end lets the model finish the last word.
    assert live.finish() == [{"type": "final", "text": "Call Priya"}]


def test_nothing_said_sends_nothing():
    live = session([])
    assert feed_all(live, 2.0) == []
    assert live.finish() == []


def test_after_finishing_the_session_ignores_audio():
    live = session()
    live.finish()
    assert live.feed(np.zeros(RATE, np.float32)) == []
    assert live.finish() == []


def test_the_session_stops_at_the_limit(monkeypatch):
    monkeypatch.setattr(voice, "MAX_SECONDS", 1)
    live = session()
    feed_all(live, 1.0)
    with pytest.raises(voice.VoiceError, match="stops after"):
        live.feed(np.zeros(1600, np.float32))


def test_start_needs_the_live_model():
    with pytest.raises(voice.VoiceError, match="live model"):
        voice_live.start("small.en")


def test_start_loads_the_live_model(monkeypatch):
    recognizer = FakeRecognizer(SCRIPT)
    loaded = []
    monkeypatch.setattr(voice, "_load", lambda name: loaded.append(name) or recognizer)
    live = voice_live.start("live")
    assert loaded == ["live"] and live.recognizer is recognizer


def test_the_live_model_doesnt_transcribe_recordings():
    with pytest.raises(voice.VoiceError, match="live model"):
        voice.transcribe(np.zeros(RATE, np.float32), [], "live")


def test_the_live_model_needs_all_its_files(monkeypatch, tmp_path):
    folder = tmp_path / "snapshot"
    folder.mkdir()
    monkeypatch.setattr("huggingface_hub.snapshot_download", lambda *a, **k: str(folder))
    for name in ("decoder.int8.onnx", "joiner.int8.onnx", "tokens.txt"):
        (folder / name).write_bytes(b"x")
    assert voice.local_model_path("live") is None
    (folder / "encoder.int8.onnx").write_bytes(b"weights")
    assert voice.local_model_path("live") == str(folder)


# --- the socket -----------------------------------------------------------------------------------------


def scope(path="/api/v1/ai/voice/live/", headers=()):
    return {
        "type": "websocket",
        "path": path,
        "headers": [(b"host", b"127.0.0.1:7000"), *headers],
    }


def run(app_scope, messages):
    """Drives the ASGI app: `messages` are what the window sends; returns what the server sent."""
    sent, passed = [], []

    async def inner(scope, receive, send):
        passed.append(scope["type"])

    async def go():
        incoming = asyncio.Queue()
        for message in messages:
            incoming.put_nowait(message)

        async def receive():
            return await incoming.get()

        async def send(message):
            sent.append(message)

        await voice_socket.with_live_dictation(inner)(app_scope, receive, send)

    asyncio.run(go())
    return sent, passed


def events(sent):
    return [json.loads(message["text"]) for message in sent if message["type"] == "websocket.send"]


CONNECT = {"type": "websocket.connect"}
STOP = {"type": "websocket.receive", "text": json.dumps({"type": "stop"})}


def audio(seconds):
    return {"type": "websocket.receive", "bytes": np.zeros(int(seconds * RATE), "<f4").tobytes()}


@pytest.fixture
def live_model(monkeypatch):
    monkeypatch.setattr(voice_live, "start", lambda: session())


def test_a_dictation_over_the_socket(live_model):
    # The app sends 0.1 s at a time.
    sent, _ = run(scope(), [CONNECT, *[audio(0.1) for _ in range(36)], STOP])
    assert sent[0] == {"type": "websocket.accept"}
    assert events(sent) == [
        {"type": "ready"},
        {"type": "partial", "text": "Call"},
        {"type": "partial", "text": "Call Priya"},
        {"type": "final", "text": "Call Priya"},
        {"type": "partial", "text": ". Then"},
        {"type": "partial", "text": ". Then ship"},
        {"type": "final", "text": ". Then ship"},
        {"type": "done"},
    ]
    assert sent[-1] == {"type": "websocket.close", "code": 1000}


def test_the_window_closing_ends_the_session(live_model):
    sent, _ = run(scope(), [CONNECT, audio(0.6), {"type": "websocket.disconnect", "code": 1001}])
    assert events(sent) == [{"type": "ready"}, {"type": "partial", "text": "Call"}]


def test_audio_it_cant_read_is_an_error(live_model):
    sent, _ = run(scope(), [CONNECT, {"type": "websocket.receive", "bytes": b"abc"}])
    assert events(sent)[-1] == {"type": "error", "message": "The microphone sent audio Flux can't read."}
    assert sent[-1]["type"] == "websocket.close"


def test_a_missing_model_is_an_error(monkeypatch):
    def missing():
        raise voice.VoiceError("The live voice model isn't downloaded yet. Get it in Settings → Voice.")

    monkeypatch.setattr(voice_live, "start", missing)
    sent, _ = run(scope(), [CONNECT])
    assert events(sent) == [{"type": "error", "message": "The live voice model isn't downloaded yet. Get it in Settings → Voice."}]
    assert sent[-1]["type"] == "websocket.close"


def test_a_crash_is_a_sentence(monkeypatch):
    class Broken:
        def feed(self, samples):
            raise RuntimeError("onnx")

        def finish(self):
            return []

    monkeypatch.setattr(voice_live, "start", lambda: Broken())
    sent, _ = run(scope(), [CONNECT, audio(0.1)])
    assert events(sent)[-1] == {"type": "error", "message": voice_socket.FAILED}


def test_other_websockets_are_refused():
    sent, passed = run(scope("/api/v1/other/"), [CONNECT])
    assert sent == [{"type": "websocket.close", "code": 1008}] and passed == []


def test_http_goes_to_the_app():
    _, passed = run({"type": "http", "path": "/api/v1/home/"}, [])
    assert passed == ["http"]


@pytest.mark.parametrize(
    "token, headers, ok",
    [
        ("", [], True),
        ("launch", [(b"x-flux-token", b"launch")], True),
        ("launch", [], False),
        ("launch", [(b"x-flux-token", b"other")], False),
        ("", [(b"origin", b"http://127.0.0.1:7000")], True),
        ("", [(b"origin", b"https://example.com")], False),
    ],
)
def test_only_the_apps_window_gets_in(settings, token, headers, ok):
    settings.DESKTOP_TOKEN = token
    assert voice_socket.allowed(scope(headers=headers)) is ok


def test_the_socket_is_desktop_only(settings):
    settings.VOICE_ENABLED = False
    assert voice_socket.allowed(scope()) is False
