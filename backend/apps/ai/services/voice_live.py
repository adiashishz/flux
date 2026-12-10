"""Live dictation (desktop app): words appear while the user speaks.

NVIDIA's Nemotron streaming model (0.6B, int8, 560 ms chunks) runs through sherpa-onnx on the CPU. The app
sends the microphone as 16 kHz float32 pieces over a WebSocket (voice_socket.py); each piece goes into one
stream that lasts the whole dictation, so the model keeps its context across pauses.

The model's text only ever grows (greedy transducer search adds tokens, it never rewrites them), so the
session sends two kinds of event:

- {"type": "partial", "text"}: the words since the last final, shown dimmed at the cursor.
- {"type": "final", "text"}: those words are settled (after COMMIT_AFTER seconds of audio with no new words,
  and when the user stops): the app puts them in the note. A final's text keeps its leading space or
  punctuation, so finals join up as the model wrote them.

The recognizer is the loaded model in voice.py (one model loaded at a time, dropped when idle). Decoding a
piece takes about 0.15 s of CPU for 0.56 s of audio on a laptop.
"""
from pathlib import Path

import numpy as np

from apps.ai.services import voice
from apps.ai.services.voice import VoiceError

THREADS = 2  # as fast as 4 on a laptop, and leaves the rest of the CPU alone
FEATURE_DIM = 128
COMMIT_AFTER = 0.8  # seconds of audio without new words: the words so far are final
TAIL_SECONDS = 0.8  # silence fed after the last piece, so the last words come out


def open_recognizer(path):
    import sherpa_onnx

    folder = Path(path)
    return sherpa_onnx.OnlineRecognizer.from_transducer(
        tokens=str(folder / "tokens.txt"),
        encoder=str(folder / "encoder.int8.onnx"),
        decoder=str(folder / "decoder.int8.onnx"),
        joiner=str(folder / "joiner.int8.onnx"),
        num_threads=THREADS,
        sample_rate=voice.SAMPLE_RATE,
        feature_dim=FEATURE_DIM,
        decoding_method="greedy_search",
    )


def start(name=None):
    """A session on the chosen model, loading it first if it isn't (a few seconds; warm does it when the
    microphone starts). Blocking: call it off the event loop. Raises VoiceError."""
    name = name or voice.read_settings()["model"]
    if not voice.is_live(name):
        raise VoiceError("Live dictation needs the live model. Choose it in Settings → Voice.")
    with voice._engine_lock:
        recognizer = voice._load(name)
        voice.touch()
    return LiveSession(recognizer)



class LiveSession:
    """One dictation. feed() and finish() block for the decoding (call them off the event loop, one at a
    time) and return the events to send."""

    def __init__(self, recognizer):
        self.recognizer = recognizer
        self.stream = recognizer.create_stream()
        self.heard = 0.0  # seconds of audio received
        self.text = ""  # everything recognised so far
        self.committed = ""  # the part already sent as finals
        self.changed_at = 0.0  # self.heard when the text last grew
        self.finished = False

    def feed(self, samples):
        if self.finished:
            return []
        samples = np.asarray(samples, dtype=np.float32)
        if self.heard + len(samples) / voice.SAMPLE_RATE > voice.MAX_SECONDS:
            raise VoiceError(f"Dictation stops after {voice.MAX_SECONDS // 60} minutes. Start again to go on.")
        self.stream.accept_waveform(voice.SAMPLE_RATE, samples)
        self.heard += len(samples) / voice.SAMPLE_RATE
        self._decode()
        return self._events()

    def finish(self):
        """The user stopped: the rest of the words, as a final."""
        if self.finished:
            return []
        self.finished = True
        self.stream.accept_waveform(voice.SAMPLE_RATE, np.zeros(int(TAIL_SECONDS * voice.SAMPLE_RATE), np.float32))
        self.stream.input_finished()
        self._decode()
        voice._schedule_unload()
        return self._events(final=True)

    def _decode(self):
        with voice._engine_lock:
            while self.recognizer.is_ready(self.stream):
                self.recognizer.decode_stream(self.stream)
            voice.touch()

    def _events(self, final=False):
        text = self.recognizer.get_result(self.stream)
        events = []
        if text != self.text:
            self.text = text
            self.changed_at = self.heard
            if not final:
                events.append({"type": "partial", "text": self._pending()})
        settled = final or self.heard - self.changed_at >= COMMIT_AFTER
        if settled and len(self.text) > len(self.committed):
            events.append({"type": "final", "text": self._pending()})
            self.committed = self.text
        return events

    def _pending(self):
        return self.text[len(self.committed):]
