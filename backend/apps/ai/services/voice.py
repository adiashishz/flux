"""Dictation (desktop app): speech to text on this computer, English only. Two kinds of model:

- Whisper (faster-whisper, "Accurate" and "Fast"): the recording is transcribed once the user stops.
- Live (NVIDIA's Nemotron streaming model through sherpa-onnx): words appear while the user speaks, over a
  WebSocket (services/voice_live.py, voice_socket.py).

- Models download on demand from Hugging Face into DATA_DIR/models/whisper (Settings → Voice), in the
  background; their progress comes from huggingface_hub's own byte counts.
- A model loads when recording starts (warm), so it's ready by the time the user stops talking; it stays
  loaded while in use and is dropped after IDLE_UNLOAD_SECONDS, which gives its memory (about 1 GB for
  small.en) back.
- One transcription runs at a time. Callers run it off Django's shared sync thread (see api/v1/voice.py).
- Flux's own words (the extra words from Settings, tags, workspace and board names, recent card titles) go in
  Whisper's prompt, which steers it towards them: "Docker" and "Postgres" instead of "doctor" and "post Chris".
  The live model takes no prompt.
- Quiet recordings are raised to a level Whisper handles well (as floating_ai does for laptop microphones).

The settings (which model, extra words) live in DATA_DIR/voice.json.
"""
import io
import json
import os
import shutil
import threading
import time
from pathlib import Path

from django.conf import settings

SAMPLE_RATE = 16000
MAX_SECONDS = 300
IDLE_UNLOAD_SECONDS = 600
PROMPT_CHARS = 600
EXTRA_TERMS_MAX = 1000
SILENCE = 0.01  # peak below this (of 1.0) is silence
TARGET_PEAK = 0.5
MAX_GAIN = 40.0
RECENT_TITLES = 40

# What each kind of model needs on disk, and what to fetch for it (faster_whisper.utils.download_model hides
# the progress, so we call huggingface_hub ourselves).
WHISPER_FILES = ("model.bin", "config.json", "tokenizer.json")
WHISPER_PATTERNS = ["config.json", "preprocessor_config.json", "model.bin", "tokenizer.json", "vocabulary.*"]
LIVE_FILES = ("encoder.int8.onnx", "decoder.int8.onnx", "joiner.int8.onnx", "tokens.txt")

MODELS = {
    "live": {
        "label": "Live",
        "engine": "live",
        "repo": "csukuangfj2/sherpa-onnx-nemotron-speech-streaming-en-0.6b-560ms-int8-2026-04-25",
        "size_mb": 662,
        "files": LIVE_FILES,
        "patterns": list(LIVE_FILES),
    },
    "small.en": {
        "label": "Accurate",
        "engine": "whisper",
        "repo": "Systran/faster-whisper-small.en",
        "size_mb": 462,
        "files": WHISPER_FILES,
        "patterns": WHISPER_PATTERNS,
    },
    "base.en": {
        "label": "Fast",
        "engine": "whisper",
        "repo": "Systran/faster-whisper-base.en",
        "size_mb": 141,
        "files": WHISPER_FILES,
        "patterns": WHISPER_PATTERNS,
    },
}
DEFAULT_MODEL = "small.en"
SETTINGS_FILE = "voice.json"


class VoiceError(Exception):
    """Something the user can act on; the message is shown as is."""


# --- settings ---------------------------------------------------------------------------------------------

_settings_lock = threading.Lock()


def _settings_path():
    return Path(settings.DATA_DIR) / SETTINGS_FILE


def read_settings():
    try:
        data = json.loads(_settings_path().read_text())
    except (OSError, ValueError):
        data = {}
    data = data if isinstance(data, dict) else {}
    model = data.get("model") if data.get("model") in MODELS else DEFAULT_MODEL
    extra = data.get("extra_terms") if isinstance(data.get("extra_terms"), str) else ""
    return {"model": model, "extra_terms": extra}


def update_settings(**changes):
    with _settings_lock:
        data = {**read_settings(), **changes}
        path = _settings_path()
        temporary = path.with_suffix(".tmp")
        temporary.write_text(json.dumps(data))
        os.replace(temporary, path)
    return read_settings()


# --- models on disk ---------------------------------------------------------------------------------------

def models_dir():
    return Path(settings.VOICE_MODELS_DIR)


def _repo_dir(name):
    return models_dir() / ("models--" + MODELS[name]["repo"].replace("/", "--"))


def is_live(name):
    return MODELS[name]["engine"] == "live"


def local_model_path(name):
    """The downloaded model's folder, or None. A download cut short (the app closed) leaves a snapshot folder
    without its big file, which huggingface_hub moves in only once it's complete: that isn't a model."""
    import huggingface_hub

    info = MODELS[name]
    try:
        path = huggingface_hub.snapshot_download(
            info["repo"], cache_dir=str(models_dir()), local_files_only=True, allow_patterns=info["patterns"]
        )
    except Exception:  # not downloaded (huggingface_hub raises its own errors)
        return None
    return path if all((Path(path) / file).exists() for file in info["files"]) else None


def _size_on_disk(folder):
    if not folder.exists():
        return 0
    return sum(path.stat().st_size for path in folder.rglob("*") if path.is_file() and not path.is_symlink())


_downloads = {}  # name -> {"error": str | None, "done": bytes, "total": bytes}
_downloads_lock = threading.Lock()


def _progress_bar(name):
    """A tqdm class for snapshot_download that keeps its byte counts in _downloads[name]. Hugging Face's Xet
    transfer writes model.bin only when it's complete, so the size on disk says nothing until the end; the
    bars it updates do. Drawn to /dev/null."""
    from tqdm.auto import tqdm

    class Progress(tqdm):
        def __init__(self, *args, **kwargs):
            kwargs.update(disable=False, file=open(os.devnull, "w"), mininterval=0.5)
            kwargs.pop("name", None)
            super().__init__(*args, **kwargs)

        def update(self, n=1):
            result = super().update(n)
            if self.unit == "B":
                key = "transfer" if (self.desc or "").startswith("Downloading") else "written"
                with _downloads_lock:
                    entry = _downloads.get(name)
                    if entry is not None:
                        entry[key] = self.n
                        entry["total"] = max(entry.get("total", 0), self.total or 0)
            return result

        def close(self):
            super().close()
            if not self.fp.closed:
                self.fp.close()

    return Progress


def _download(name):
    import huggingface_hub

    try:
        huggingface_hub.snapshot_download(
            MODELS[name]["repo"],
            cache_dir=str(models_dir()),
            allow_patterns=MODELS[name]["patterns"],
            tqdm_class=_progress_bar(name),
        )
        error = None
    except Exception as exc:  # network, disk: shown in Settings
        error = f"The download failed: {exc}"
    with _downloads_lock:
        if error:
            _downloads[name] = {"error": error}
        else:
            _downloads.pop(name, None)


def _download_progress(name, download):
    """0–0.99 while downloading: bytes received (or written, for a plain HTTP download) of the files' total."""
    total = download.get("total") or MODELS[name]["size_mb"] * 1_000_000
    done = max(download.get("transfer", 0), download.get("written", 0), _size_on_disk(_repo_dir(name)))
    return min(done / total, 0.99)


def start_download(name):
    if name not in MODELS:
        raise VoiceError("Unknown model.")
    with _downloads_lock:
        running = name in _downloads and _downloads[name].get("error") is None
        if running or local_model_path(name):
            return
        _downloads[name] = {"error": None, "transfer": 0, "written": 0, "total": 0}
    threading.Thread(target=_download, args=(name,), name=f"voice-download-{name}", daemon=True).start()


def _shared_blobs(name):
    """Files of this model kept outside its folder: huggingface_hub 1.x stores large (Xet) files once, in
    models_dir()/blobs, and links to them from the model's folder."""
    shared = (models_dir() / "blobs").resolve()
    folder = _repo_dir(name)
    if not folder.exists():
        return set()
    return {
        target
        for path in folder.rglob("*")
        if path.is_symlink() and (target := path.resolve()).is_relative_to(shared) and target.exists()
    }


def remove_model(name):
    """Delete a downloaded model (Settings → Voice), unloading it first. Its shared files go too, unless
    another model links to them."""
    if name not in MODELS:
        raise VoiceError("Unknown model.")
    with _downloads_lock:
        if name in _downloads and _downloads[name].get("error") is None:
            raise VoiceError("Wait for the download to finish.")
        _downloads.pop(name, None)
    with _engine_lock:
        if _loaded["name"] == name:
            _loaded.update(name=None, model=None)
        blobs = _shared_blobs(name) - set().union(*(_shared_blobs(other) for other in MODELS if other != name))
        shutil.rmtree(_repo_dir(name), ignore_errors=True)
        for blob in blobs:
            blob.unlink(missing_ok=True)
            if blob.parent.is_dir() and not any(blob.parent.iterdir()):
                blob.parent.rmdir()


def model_status(name):
    info = MODELS[name]
    with _downloads_lock:
        download = dict(_downloads[name]) if name in _downloads else None
    downloading = download is not None and download["error"] is None
    ready = not downloading and local_model_path(name) is not None
    progress = 1.0 if ready else _download_progress(name, download) if downloading else 0.0
    return {
        "id": name,
        "label": info["label"],
        "live": info["engine"] == "live",
        "size_mb": info["size_mb"],
        "ready": ready,
        "downloading": downloading,
        "progress": round(progress, 3),
        "error": download["error"] if download else None,
    }


# --- the loaded model -------------------------------------------------------------------------------------

_engine_lock = threading.Lock()  # one transcription (or load) at a time
_loaded = {"name": None, "model": None, "used": 0.0}
_unload_timer = None


def _load(name):
    """The model, loaded (one at a time: loading another drops the last). Call it under _engine_lock."""
    if _loaded["name"] == name:
        return _loaded["model"]
    path = local_model_path(name)
    if not path:
        raise VoiceError(f"The {MODELS[name]['label'].lower()} voice model isn't downloaded yet. Get it in Settings → Voice.")
    _loaded.update(name=None, model=None)  # drop the old one before loading the next
    if is_live(name):
        from apps.ai.services import voice_live

        model = voice_live.open_recognizer(path)
    else:
        from faster_whisper import WhisperModel

        model = WhisperModel(path, device="cpu", compute_type="int8", cpu_threads=min(8, os.cpu_count() or 4))
    _loaded.update(name=name, model=model)
    return model


def touch():
    """The loaded model was just used: it stays loaded for another IDLE_UNLOAD_SECONDS."""
    _loaded["used"] = time.monotonic()


def _schedule_unload():
    global _unload_timer
    if _unload_timer:
        _unload_timer.cancel()
    _unload_timer = threading.Timer(IDLE_UNLOAD_SECONDS, _unload_if_idle)
    _unload_timer.daemon = True
    _unload_timer.start()


def _unload_if_idle():
    with _engine_lock:
        if _loaded["model"] is not None and time.monotonic() - _loaded["used"] >= IDLE_UNLOAD_SECONDS - 1:
            _loaded.update(name=None, model=None)


def loaded_model():
    return _loaded["name"]


def _warm(name):
    try:
        with _engine_lock:
            _load(name)
            _loaded["used"] = time.monotonic()
    except Exception:  # not downloaded, or broken: the transcription that follows reports it
        return
    _schedule_unload()


def warm(name=None):
    """Load the model in the background (recording just started), so the transcription doesn't wait for it."""
    name = name or read_settings()["model"]
    if _loaded["name"] == name or not local_model_path(name):
        return False
    threading.Thread(target=_warm, args=(name,), name="voice-warm", daemon=True).start()
    return True


# --- audio ------------------------------------------------------------------------------------------------

def _decode(audio_bytes):
    """PyAV straight (faster_whisper.decode_audio passes an argument PyAV 17+ dropped). Stops reading past
    MAX_SECONDS, so a huge file costs no more than the limit."""
    import av
    import numpy as np

    limit = (MAX_SECONDS + 1) * SAMPLE_RATE
    resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
    chunks, total = [], 0
    with av.open(io.BytesIO(audio_bytes), mode="r") as container:
        for frame in container.decode(audio=0):
            for out in resampler.resample(frame):
                chunk = out.to_ndarray().reshape(-1)
                chunks.append(chunk)
                total += len(chunk)
            if total > limit:
                break
        else:
            for out in resampler.resample(None):  # flush
                chunks.append(out.to_ndarray().reshape(-1))
    if not chunks:
        raise VoiceError("The recording is empty.")
    return np.concatenate(chunks).astype(np.float32) / 32768.0


def decode(audio_bytes):
    """Any format the browser records (webm/opus, ogg, wav) as 16 kHz mono float32."""
    if not audio_bytes:
        raise VoiceError("No audio was recorded.")
    try:
        samples = _decode(audio_bytes)
    except VoiceError:
        raise
    except Exception:
        raise VoiceError("Couldn't read the recording.")
    if len(samples) > MAX_SECONDS * SAMPLE_RATE:
        raise VoiceError(f"Recordings can be at most {MAX_SECONDS // 60} minutes.")
    return samples


def prepare(samples):
    """Refuse silence; raise quiet recordings to a level Whisper handles well (loud ones are left alone)."""
    import numpy as np

    if len(samples) == 0 or float(np.max(np.abs(samples))) < SILENCE:
        raise VoiceError("Only silence was recorded. Check the microphone and its volume.")
    # Ignore the loudest 0.1%, so a single click doesn't set the gain.
    peak = max(float(np.quantile(np.abs(samples), 0.999)), 1e-6)
    gain = min(max(TARGET_PEAK / peak, 1.0), MAX_GAIN)
    return np.clip(samples * gain, -1.0, 1.0).astype("float32") if gain > 1.0 else samples


# --- Flux's words -----------------------------------------------------------------------------------------

def vocabulary():
    """Words Whisper should prefer, most specific first: the user's extra words, tags, workspace and board
    names, then recently edited card and note titles. Deduplicated, cut to what fits Whisper's short prompt."""
    from apps.workspace.models import Board, Card, Tag, Workspace

    extra = [word.strip() for word in read_settings()["extra_terms"].replace("\n", ",").split(",")]
    sources = [
        extra,
        Tag.objects.order_by("name").values_list("name", flat=True),
        Workspace.objects.values_list("title", flat=True),
        Board.objects.values_list("title", flat=True),
        Card.objects.order_by("-updated_at").values_list("title", flat=True)[:RECENT_TITLES],
    ]
    terms, seen, length = [], set(), 0
    for source in sources:
        for term in source:
            term = " ".join(str(term).split())
            key = term.lower()
            if not term or key in seen or key == "untitled" or len(term) > 60:
                continue
            if length + len(term) + 2 > PROMPT_CHARS:
                return terms
            seen.add(key)
            terms.append(term)
            length += len(term) + 2
    return terms


def prompt(terms):
    return f"Notes in Flux. Terms: {', '.join(terms)}." if terms else None


# --- transcription ----------------------------------------------------------------------------------------

def transcribe(samples, terms, name=None):
    """Text for prepared samples (Whisper). Blocks for a second or a few: call it off the request thread."""
    name = name or read_settings()["model"]
    if is_live(name):
        raise VoiceError("The live model doesn't take recordings. Choose Accurate or Fast in Settings → Voice.")
    with _engine_lock:
        model = _load(name)
        segments, _ = model.transcribe(
            samples,
            language="en",
            beam_size=1,
            initial_prompt=prompt(terms),
            condition_on_previous_text=False,
            without_timestamps=True,
            # Skips the pauses and anything that isn't speech, where Whisper tends to make words up.
            vad_filter=True,
        )
        text = " ".join(segment.text.strip() for segment in segments).strip()
        _loaded["used"] = time.monotonic()
    _schedule_unload()
    return text
