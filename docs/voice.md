# Dictation (desktop app)

Talk into a note and the words appear at the cursor. Speech is turned into text on this computer, with one of
two engines:

- **Live**: NVIDIA's [Nemotron streaming model](https://huggingface.co/nvidia/nemotron-speech-streaming-en-0.6b)
  through [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). Words appear, dimmed, while you speak and
  settle into the note at each pause.
- **Accurate** and **Fast**: [faster-whisper](https://github.com/SYSTRAN/faster-whisper) (OpenAI's Whisper on
  CTranslate2, int8 on the CPU). The text comes when you stop.

Nothing is sent anywhere. English only. The web and Docker setups don't have it.

## Using it

- In a note (the panel, a note's page or a sticky): the **mic** at the right of the toolbar, `Ctrl+Shift+D`, or
  `/dictate`. Talk, then press it again (or ■) to stop; × cancels.
- `Ctrl+Shift+D` works two ways: **tap** to start and tap again to stop, or **hold** it while you talk and let
  go to stop (a press of 0.3 s or more is a hold). It works whenever the note is on screen, not only with the
  cursor in it (from the title too); the words go where the cursor last was in the note. It's ignored while
  you type in a field outside the note (Ask AI, a rename) or a dialog is open. A hold let go while dictation
  is still starting stops it as soon as it's ready. The text goes in at the cursor, with
  punctuation added by the model (saying "comma" types the word).
- With Live, the words not settled yet show dimmed at the cursor; after 0.8 s without new words they become
  note text. × with Live keeps what has settled and drops the dimmed words.
- A recording can be 5 minutes long; it stops by itself at 4:55.
- The first time, **Settings → Voice** downloads a model. Without one, the mic says so right away (before you
  talk) and offers to open Settings.

## Models

| | Model | Size | Word errors* | Text appears* | Memory |
|---|---|---|---|---|---|
| **Live** | Nemotron streaming 0.6B, 560 ms chunks, int8 | 662 MB | 6.6% | 0.5–1 s after each word | ~1 GB |
| **Accurate** (default) | `small.en` | 462 MB | 3.8% | ~2 s after you stop (a sentence) | ~1 GB |
| **Fast** | `base.en` | 141 MB | 5.7% | ~0.7 s after you stop | ~0.4 GB |

\*Six recordings of Flux-style notes on a laptop mic (i7-1355U), Whisper with the terms list below, Live
without it (it takes none). Without the terms, small.en made 6.6% too. Live uses 2 CPU threads: a 0.56 s chunk
takes about 0.15 s to decode (4 threads was no faster). Cutting at pauses to write while you talk made more mistakes (5.7% for small.en, 7.5% for base.en): Whisper
does worse on short pieces, and a pause mid-sentence splits it. That's why the text comes when you stop.
For comparison, the spike also tried Moonshine (10.4%), Parakeet 110M (7.6%), Parakeet 0.6B (4.7%) and
whisper.cpp base.en (5.7% with the terms).

Models come from Hugging Face (`Systran/faster-whisper-*`; the live model from
`csukuangfj2/sherpa-onnx-nemotron-speech-streaming-en-0.6b-560ms-int8-2026-04-25`, sherpa-onnx's export) into
`~/.local/share/flux/models/whisper/` (all of them, despite the name). One model is loaded at a time. It loads
when recording starts (`POST /ai/voice/warm/`), so it's usually ready by the time you stop, and is unloaded
after 10 minutes without dictation. Settings → Voice can remove a model to free the disk.

## Live dictation

One stream lasts the whole dictation, so the model keeps its context across pauses. Its text only ever grows
(greedy transducer search adds tokens, it never rewrites them), so there's nothing to correct afterwards:

1. The window opens a WebSocket to `/api/v1/ai/voice/live/` and captures the mic at 16 kHz with an AudioWorklet
   (`liveDictation.ts`). Pieces of 0.1 s go over as float32; pieces from before the socket opened wait for it,
   so nothing said while the model loads (2–4 s the first time) is lost.
2. The backend (`voice_socket.py`, an ASGI app in front of Django, which has no WebSockets) feeds each piece to
   the session (`services/voice_live.py`) in a worker thread and sends `partial` (the words since the last
   final) and `final` (settled after 0.8 s of audio without new words) events.
3. The editor draws the partial words as a ProseMirror widget (`extensions/DictationPreview.ts`): not saved,
   not in the undo history. Finals go in as text. After the first, each final starts with its own space or
   punctuation (`" board"`, `". Then"`), which `spacedDictation` keeps.
4. Stop sends `{"type": "stop"}`. The backend feeds 0.8 s of silence so the last word comes out, sends the
   rest as a final, then `done`, and closes (about 0.25 s).

Cutting the stream at pauses (sherpa-onnx's endpoint detection with a reset) lost words at the cuts, about one
in six. The single stream didn't (103 of 106 words). Quiet input is fine: the same recordings at 3% volume
gave the same text, so Live has no gain step.

Only the app's own window gets in: the handshake needs the launch's `X-Flux-Token` (the Electron shell adds it
for `ws://` too) and a same-host `Origin`. Other WebSocket paths are refused.

## Flux's words

Whisper takes a short text prompt, which steers it towards the words in it ("Postgres", not "post Chris"). Flux
builds it on every transcription (`voice.vocabulary()`): the extra words from Settings → Voice first, then tags,
workspace and board names, then the 40 most recently edited card titles, deduplicated and cut to 600
characters. Settings → Voice shows the list. Live doesn't use it: sherpa-onnx's hotwords need beam search and
a BPE vocabulary file this export doesn't ship.

## How it works

| Piece | Where |
|---|---|
| Recording (MediaRecorder, webm/opus at 32 kbps, echo cancellation and noise suppression on) | `frontend/src/features/editor/useDictation.ts` |
| Live: capture, socket, events | `features/editor/liveDictation.ts` (started by `useDictation` when warm says `live`) |
| Live: the dimmed words | `features/editor/extensions/DictationPreview.ts` |
| Mic, timer, Stop, Cancel | `features/editor/components/DictationControl.tsx` in `TipTapEditor` |
| `/dictate` | `extensions/SlashCommands.tsx` |
| `Ctrl+Shift+D` (tap or hold) | `features/editor/dictationKey.ts`, `useDictationKey` in `TipTapEditor.tsx` (a window listener, scoped to the note panel by `data-dictation-scope`) |
| The callbacks (EditorPanel and StickyPage pass them in) | `hooks/queries/useVoice.ts` → `services/voiceApi.ts` |
| Settings → Voice | `features/settings/components/VoiceTab.tsx` |
| Endpoints | `backend/apps/ai/api/v1/voice.py` |
| Engine, models, terms | `backend/apps/ai/services/voice.py` |
| Live session | `backend/apps/ai/services/voice_live.py` |
| Live socket (wrapped around Django in `desktop_main.py`) | `backend/apps/ai/voice_socket.py` |
| Microphone permission (audio only, Flux's own pages) | `desktop/src/main.ts` |

Endpoints (404 unless `VOICE_ENABLED`, which only `config.settings.desktop` sets):

- `GET/PATCH /api/v1/ai/voice/`: the models and their state, the chosen one, the extra words, the terms.
- `POST /api/v1/ai/voice/models/<id>/` downloads one in a background thread; `DELETE` removes it, with its
  file in the shared `blobs/` folder (huggingface_hub 1.x keeps large files there). Progress comes from
  huggingface_hub's byte counts: its Xet transfer writes `model.bin` only once it's complete.
- `POST /api/v1/ai/voice/warm/` → `{ready, model, live, warming}`. `live`: dictate over the socket.
- `POST /api/v1/ai/voice/transcribe/` with the recording as the raw body.
  Fast failures get a status (409 `code: model_missing`, 400 for unreadable audio or silence, 413 too big). The transcription itself streams one
  JSON object, `{"text"}` or `{"error"}`: under ASGI every sync view shares one thread, so Whisper runs in a
  thread of its own and saves don't wait behind it. With the live model chosen it answers 400.
- WebSocket `/api/v1/ai/voice/live/`: binary float32 pieces and `{"type": "stop"}` in; `ready`, `partial`,
  `final`, `error` (`message`), `done` out (see Live dictation).

On the backend the audio is decoded with PyAV (faster-whisper's own `decode_audio` passes an argument PyAV 17+
dropped), quiet recordings are raised (gain up to 40×, from the 99.9th percentile peak, as floating_ai does), and
Whisper runs with `beam_size=1`, the voice activity filter on (it drops non-speech, where Whisper makes words up)
and one transcription at a time.

The PyInstaller bundle collects `faster_whisper` (its VAD model is a data file), `ctranslate2` and `av`, about
210 MB, plus `sherpa_onnx` (about 50 MB, with its own onnxruntime next to fastembed's; both work in one
process) and `websockets` for uvicorn.
