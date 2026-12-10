import io
import json
import math
import struct
import wave

import numpy as np
import pytest
from rest_framework.test import APIClient

from apps.ai.services import voice
from apps.workspace.models import Tag
from apps.workspace.tests.factories import BoardFactory, CardFactory, WorkspaceFactory

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def data_dir(settings, tmp_path):
    settings.DATA_DIR = tmp_path
    settings.VOICE_MODELS_DIR = str(tmp_path / "models" / "whisper")
    settings.VOICE_ENABLED = True
    voice._downloads.clear()
    voice._loaded.update(name=None, model=None, used=0.0)
    yield
    voice._downloads.clear()
    voice._loaded.update(name=None, model=None, used=0.0)


def wav(seconds=1.0, amplitude=0.3, rate=16000):
    """A tone as WAV bytes (PyAV reads it like the browser's webm)."""
    frames = int(seconds * rate)
    samples = (int(amplitude * 32767 * math.sin(2 * math.pi * 440 * i / rate)) for i in range(frames))
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(b"".join(struct.pack("<h", sample) for sample in samples))
    return buffer.getvalue()


@pytest.fixture
def downloaded(monkeypatch, tmp_path):
    """Every model counts as downloaded; Whisper itself is replaced by a recorder."""
    folder = tmp_path / "model"
    monkeypatch.setattr(voice, "local_model_path", lambda name: str(folder))
    calls = []

    def fake_transcribe(samples, terms, name=None):
        calls.append({"samples": samples, "terms": terms})
        return "Ship the Flux release"

    monkeypatch.setattr(voice, "transcribe", fake_transcribe)
    return calls


# --- settings -------------------------------------------------------------------------------------------


def test_settings_default_to_the_accurate_model():
    assert voice.read_settings() == {"model": "small.en", "extra_terms": ""}


def test_settings_are_saved(tmp_path):
    voice.update_settings(model="base.en", extra_terms="Kubernetes, Grafana")
    assert voice.read_settings() == {"model": "base.en", "extra_terms": "Kubernetes, Grafana"}
    assert json.loads((tmp_path / "voice.json").read_text())["model"] == "base.en"


def test_a_broken_settings_file_falls_back(tmp_path):
    (tmp_path / "voice.json").write_text('{"model": "huge.v9", "extra_terms": 3}')
    assert voice.read_settings() == {"model": "small.en", "extra_terms": ""}
    (tmp_path / "voice.json").write_text("not json")
    assert voice.read_settings()["model"] == "small.en"


# --- vocabulary ----------------------------------------------------------------------------------------


def test_vocabulary_puts_extra_words_first_then_flux_names():
    voice.update_settings(extra_terms="Kubernetes,  Grafana\nTerraform")
    Tag.objects.create(name="Backend")
    workspace = WorkspaceFactory(title="Acme")
    board = BoardFactory(title="Launch Plan", workspace=workspace)
    CardFactory(title="Postgres upgrade", column__board=board)

    terms = voice.vocabulary()
    assert terms[:4] == ["Kubernetes", "Grafana", "Terraform", "Backend"]
    for name in ("Acme", "Launch Plan", "Postgres upgrade"):
        assert name in terms


def test_vocabulary_skips_repeats_and_untitled():
    voice.update_settings(extra_terms="flux")
    WorkspaceFactory(title="Flux")
    CardFactory(title="Untitled")
    CardFactory(title="  spaced   out  ")
    terms = voice.vocabulary()
    assert [term.lower() for term in terms].count("flux") == 1
    assert "Untitled" not in terms
    assert "spaced out" in terms


def test_vocabulary_fits_the_prompt():
    voice.update_settings(extra_terms=", ".join(f"Term{i}" for i in range(200)))
    terms = voice.vocabulary()
    assert sum(len(term) + 2 for term in terms) <= voice.PROMPT_CHARS
    assert terms[0] == "Term0"


def test_prompt():
    assert voice.prompt([]) is None
    assert voice.prompt(["Flux", "MCP"]) == "Notes in Flux. Terms: Flux, MCP."


# --- audio ---------------------------------------------------------------------------------------------


def test_decode_reads_a_recording_as_16khz_mono():
    samples = voice.decode(wav(seconds=1.0, rate=48000))
    assert samples.dtype == np.float32
    assert abs(len(samples) - 16000) < 400


@pytest.mark.parametrize("body, message", [(b"", "No audio"), (b"definitely not audio", "Couldn't read")])
def test_decode_refuses_bad_input(body, message):
    with pytest.raises(voice.VoiceError, match=message):
        voice.decode(body)


def test_decode_refuses_long_recordings(monkeypatch):
    monkeypatch.setattr(voice, "MAX_SECONDS", 1)
    with pytest.raises(voice.VoiceError, match="at most"):
        voice.decode(wav(seconds=3.0))


def test_prepare_refuses_silence():
    with pytest.raises(voice.VoiceError, match="silence"):
        voice.prepare(np.zeros(16000, dtype=np.float32))


def test_prepare_raises_a_quiet_recording_but_not_past_the_limit():
    quiet = np.full(16000, 0.05, dtype=np.float32)
    assert np.max(voice.prepare(quiet)) == pytest.approx(voice.TARGET_PEAK, rel=0.01)
    whisper = np.full(16000, 0.011, dtype=np.float32)
    assert np.max(voice.prepare(whisper)) == pytest.approx(min(0.011 * voice.MAX_GAIN, 1.0), rel=0.01)


def test_prepare_leaves_a_loud_recording_alone():
    loud = np.full(16000, 0.8, dtype=np.float32)
    assert np.array_equal(voice.prepare(loud), loud)


# --- models --------------------------------------------------------------------------------------------


def test_a_snapshot_without_model_bin_is_not_a_model(monkeypatch, tmp_path):
    folder = tmp_path / "snapshot"
    folder.mkdir()
    monkeypatch.setattr("huggingface_hub.snapshot_download", lambda *a, **k: str(folder))
    (folder / "config.json").write_text("{}")
    (folder / "tokenizer.json").write_text("{}")
    assert voice.local_model_path("base.en") is None
    (folder / "model.bin").write_bytes(b"weights")
    assert voice.local_model_path("base.en") == str(folder)


def test_a_model_that_isnt_downloaded(monkeypatch):
    def missing(*args, **kwargs):
        raise FileNotFoundError

    monkeypatch.setattr("huggingface_hub.snapshot_download", missing)
    status = voice.model_status("small.en")
    assert status == {
        "id": "small.en", "label": "Accurate", "live": False, "size_mb": 462,
        "ready": False, "downloading": False, "progress": 0.0, "error": None,
    }


def test_download_progress_is_the_size_on_disk(monkeypatch):
    monkeypatch.setattr(voice, "local_model_path", lambda name: None)
    voice._downloads["base.en"] = {"error": None}
    blobs = voice._repo_dir("base.en") / "blobs"
    blobs.mkdir(parents=True)
    (blobs / "part.incomplete").write_bytes(b"\0" * 1_410_000)  # 1% of 141 MB
    status = voice.model_status("base.en")
    assert status["downloading"] is True and status["ready"] is False
    assert status["progress"] == pytest.approx(0.01, abs=0.001)


def test_download_progress_comes_from_the_byte_counts(monkeypatch):
    """Xet writes model.bin only at the end, so progress can't come from the disk: it's the bars' bytes."""
    monkeypatch.setattr(voice, "local_model_path", lambda name: None)
    seen = []

    def fake_snapshot_download(repo, cache_dir, allow_patterns, tqdm_class):
        assert "model.bin" in allow_patterns
        written = tqdm_class(total=200_000_000, unit="B", desc="Reconstructing (incomplete total...)")
        transfer = tqdm_class(total=200_000_000, unit="B", desc="Downloading bytes")
        files = tqdm_class(total=5, desc="Fetching 5 files")
        transfer.update(50_000_000)
        files.update(1)
        seen.append(voice.model_status("base.en")["progress"])
        written.update(100_000_000)
        seen.append(voice.model_status("base.en")["progress"])
        for bar in (written, transfer, files):
            bar.close()

    monkeypatch.setattr("huggingface_hub.snapshot_download", fake_snapshot_download)
    voice._downloads["base.en"] = {"error": None, "transfer": 0, "written": 0, "total": 0}
    voice._download("base.en")
    assert seen == [0.25, 0.5]
    assert "base.en" not in voice._downloads


def test_a_failed_download_is_reported(monkeypatch):
    def offline(*args, **kwargs):
        raise OSError("network unreachable")

    monkeypatch.setattr("huggingface_hub.snapshot_download", offline)
    voice._downloads["base.en"] = {"error": None}
    voice._download("base.en")
    status = voice.model_status("base.en")
    assert status["downloading"] is False and "network unreachable" in status["error"]


def test_start_download_does_nothing_for_a_downloaded_model(monkeypatch):
    monkeypatch.setattr(voice, "local_model_path", lambda name: "/somewhere")
    started = []
    monkeypatch.setattr(voice.threading, "Thread", lambda *a, **k: started.append(k))
    voice.start_download("base.en")
    assert started == []


def test_remove_model_deletes_its_folder_and_unloads_it():
    folder = voice._repo_dir("base.en")
    folder.mkdir(parents=True)
    (folder / "model.bin").write_bytes(b"weights")
    voice._loaded.update(name="base.en", model=object())
    voice.remove_model("base.en")
    assert not folder.exists()
    assert voice.loaded_model() is None


def test_remove_model_deletes_its_shared_files_but_not_the_other_models():
    shared = voice.models_dir() / "blobs" / "e6"
    shared.mkdir(parents=True)
    (shared / "small-weights").write_bytes(b"small")
    (shared / "common").write_bytes(b"both")
    for name, blobs in (("small.en", ["small-weights", "common"]), ("base.en", ["common"])):
        folder = voice._repo_dir(name) / "blobs"
        folder.mkdir(parents=True)
        for blob in blobs:
            (folder / blob).symlink_to(shared / blob)

    voice.remove_model("small.en")
    assert not voice._repo_dir("small.en").exists()
    assert not (shared / "small-weights").exists()
    assert (shared / "common").exists()

    voice.remove_model("base.en")
    assert not shared.exists()


def test_remove_waits_for_a_download():
    voice._downloads["base.en"] = {"error": None}
    with pytest.raises(voice.VoiceError, match="Wait"):
        voice.remove_model("base.en")


def test_transcribe_passes_the_terms_and_joins_segments(monkeypatch):
    class Segment:
        def __init__(self, text):
            self.text = text

    class FakeModel:
        def transcribe(self, samples, **options):
            self.options = options
            return iter([Segment(" Ship the "), Segment(" Flux release. ")]), None

    model = FakeModel()
    monkeypatch.setattr(voice, "_load", lambda name: model)
    monkeypatch.setattr(voice, "_schedule_unload", lambda: None)
    text = voice.transcribe(np.zeros(16000, dtype=np.float32), ["Flux"], "base.en")
    assert text == "Ship the Flux release."
    assert model.options["language"] == "en"
    assert model.options["initial_prompt"] == "Notes in Flux. Terms: Flux."


def test_load_explains_a_missing_model(monkeypatch):
    monkeypatch.setattr(voice, "local_model_path", lambda name: None)
    with pytest.raises(voice.VoiceError, match="Settings → Voice"):
        voice._load("small.en")


# --- API -----------------------------------------------------------------------------------------------


def api():
    return APIClient()


def transcribe_request(body, content_type="audio/webm"):
    return api().post("/api/v1/ai/voice/transcribe/", data=body, content_type=content_type)


def streamed(response):
    return json.loads(b"".join(response.streaming_content))


@pytest.mark.parametrize(
    "method, url",
    [
        ("get", "/api/v1/ai/voice/"),
        ("patch", "/api/v1/ai/voice/"),
        ("post", "/api/v1/ai/voice/models/base.en/"),
        ("post", "/api/v1/ai/voice/warm/"),
        ("post", "/api/v1/ai/voice/transcribe/"),
    ],
)
def test_voice_is_desktop_only(settings, method, url):
    settings.VOICE_ENABLED = False
    assert getattr(api(), method)(url).status_code == 404


def test_get_voice(monkeypatch):
    monkeypatch.setattr(voice, "local_model_path", lambda name: "/m" if name == "base.en" else None)
    Tag.objects.create(name="Backend")
    body = api().get("/api/v1/ai/voice/").json()
    assert body["model"] == "small.en"
    assert [(model["id"], model["ready"]) for model in body["models"]] == [
        ("live", False), ("small.en", False), ("base.en", True)
    ]
    assert [model["live"] for model in body["models"]] == [True, False, False]
    assert body["terms"] == ["Backend"]
    assert body["loaded"] is None


def test_patch_voice():
    response = api().patch("/api/v1/ai/voice/", {"model": "base.en", "extra_terms": "Grafana"}, format="json")
    assert response.status_code == 200
    assert response.json()["model"] == "base.en"
    assert "Grafana" in response.json()["terms"]
    assert api().patch("/api/v1/ai/voice/", {"model": "large"}, format="json").status_code == 400


def test_download_a_model(monkeypatch):
    started = []
    monkeypatch.setattr(voice, "start_download", started.append)
    response = api().post("/api/v1/ai/voice/models/base.en/")
    assert response.status_code == 202 and started == ["base.en"]
    assert api().post("/api/v1/ai/voice/models/large/").status_code == 404


def test_remove_a_model(monkeypatch):
    removed = []
    monkeypatch.setattr(voice, "remove_model", removed.append)
    assert api().delete("/api/v1/ai/voice/models/small.en/").status_code == 204
    assert removed == ["small.en"]


def test_warm(monkeypatch, downloaded):
    warmed = []
    monkeypatch.setattr(voice, "warm", lambda name: warmed.append(name) or True)
    assert api().post("/api/v1/ai/voice/warm/").json() == {
        "ready": True, "model": "small.en", "live": False, "warming": True
    }
    assert warmed == ["small.en"]


def test_warm_without_the_model(monkeypatch):
    monkeypatch.setattr(voice, "local_model_path", lambda name: None)
    assert api().post("/api/v1/ai/voice/warm/").json() == {
        "ready": False, "model": "small.en", "live": False, "warming": False
    }


def test_transcribe(downloaded):
    WorkspaceFactory(title="Acme")
    response = transcribe_request(wav())
    assert response.status_code == 200
    assert streamed(response) == {"text": "Ship the Flux release"}
    assert "Acme" in downloaded[0]["terms"]
    assert len(downloaded[0]["samples"]) == pytest.approx(16000, abs=400)


def test_transcribe_refuses_the_live_model(downloaded):
    voice.update_settings(model="live")
    response = transcribe_request(wav())
    assert response.status_code == 400 and "live model" in response.json()["detail"]
    assert downloaded == []


def test_warm_says_the_live_model_is_live(monkeypatch, downloaded):
    monkeypatch.setattr(voice, "warm", lambda name: True)
    voice.update_settings(model="live")
    assert api().post("/api/v1/ai/voice/warm/").json()["live"] is True


def test_transcribe_without_the_model(monkeypatch):
    monkeypatch.setattr(voice, "local_model_path", lambda name: None)
    response = transcribe_request(wav())
    assert response.status_code == 409
    assert response.json()["code"] == "model_missing"


@pytest.mark.parametrize(
    "body, message",
    [(b"", "No audio"), (b"garbage", "Couldn't read"), (wav(amplitude=0.0), "silence")],
)
def test_transcribe_refuses_bad_recordings(downloaded, body, message):
    response = transcribe_request(body)
    assert response.status_code == 400
    assert message in response.json()["detail"]
    assert downloaded == []


def test_transcribe_failure_is_a_sentence(monkeypatch, downloaded):
    def broken(samples, terms, name=None):
        raise RuntimeError("CUDA? no")

    monkeypatch.setattr(voice, "transcribe", broken)
    body = streamed(transcribe_request(wav()))
    assert body == {"error": "Dictation failed. Try again, or download the model again in Settings → Voice."}
