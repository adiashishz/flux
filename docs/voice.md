# Dictation (desktop app)

Talk into a note and the words appear at the cursor. Speech is turned into text on this computer with
[faster-whisper](https://github.com/SYSTRAN/faster-whisper) (OpenAI's Whisper on CTranslate2, int8 on the CPU).
Nothing is sent anywhere. English only. The web and Docker setups don't have it.

## Using it

- In a note (the panel, a note's page or a sticky): the **mic** at the right of the toolbar, `Ctrl+Shift+M`, or
  `/dictate`. Talk, then press it again (or ■) to stop; × cancels. The text goes in at the cursor, with
  punctuation added by Whisper (saying "comma" types the word).
- A recording can be 5 minutes long; it stops by itself at 4:55.
- The first time, **Settings → Voice** downloads a model. Without one, the mic says so right away (before you
  talk) and offers to open Settings.

## Models

| | Model | Size | Word errors* | Per sentence* | Memory |
|---|---|---|---|---|---|
| **Accurate** (default) | `small.en` | 462 MB | 3.8% | ~2 s | ~1 GB |
| **Fast** | `base.en` | 141 MB | 5.7% | ~0.7 s | ~0.4 GB |

\*Six recordings of Flux-style notes on a laptop mic, with the terms list below, Without the terms, small.en made
6.6%. Cutting at pauses to write while you talk made more mistakes (5.7% for small.en, 7.5% for base.en): Whisper
does worse on short pieces, and a pause mid-sentence splits it. That's why the text comes when you stop.
For comparison, the spike also tried Moonshine (10.4%), Parakeet 110M (7.6%), Parakeet 0.6B (4.7%) and
whisper.cpp base.en (5.7% with the terms).

Models come from Hugging Face (`Systran/faster-whisper-*`) into `~/.local/share/flux/models/whisper/`. A model
loads when recording starts (`POST /ai/voice/warm/`), so it's usually ready by the time you stop, and is unloaded
after 10 minutes without dictation. Settings → Voice can remove a model to free the disk.

## Flux's words

Whisper takes a short text prompt, which steers it towards the words in it ("Postgres", not "post Chris"). Flux
builds it on every transcription (`voice.vocabulary()`): the extra words from Settings → Voice first, then tags,
workspace and board names, then the 40 most recently edited card titles, deduplicated and cut to 600
characters. Settings → Voice shows the list.

## How it works

| Piece | Where |
|---|---|
| Recording (MediaRecorder, webm/opus at 32 kbps, echo cancellation and noise suppression on) | `frontend/src/features/editor/useDictation.ts` |
| Mic, timer, Stop, Cancel | `features/editor/components/DictationControl.tsx` in `TipTapEditor` |
| `/dictate`, `Ctrl+Shift+M` | `extensions/SlashCommands.tsx`, `DictationShortcut` in `TipTapEditor.tsx` |
| The callbacks (EditorPanel and StickyPage pass them in) | `hooks/queries/useVoice.ts` → `services/voiceApi.ts` |
| Settings → Voice | `features/settings/components/VoiceTab.tsx` |
| Endpoints | `backend/apps/ai/api/v1/voice.py` |
| Engine, models, terms | `backend/apps/ai/services/voice.py` |
| Microphone permission (audio only, Flux's own pages) | `desktop/src/main.ts` |

Endpoints (404 unless `VOICE_ENABLED`, which only `config.settings.desktop` sets):

- `GET/PATCH /api/v1/ai/voice/`: the models and their state, the chosen one, the extra words, the terms.
- `POST /api/v1/ai/voice/models/<id>/` downloads one in a background thread; `DELETE` removes it, with its
  file in the shared `blobs/` folder (huggingface_hub 1.x keeps large files there). Progress comes from
  huggingface_hub's byte counts: its Xet transfer writes `model.bin` only once it's complete.
- `POST /api/v1/ai/voice/warm/` → `{ready, model, warming}`.
- `POST /api/v1/ai/voice/transcribe/` with the recording as the raw body.
  Fast failures get a status (409 `code: model_missing`, 400 for unreadable audio or silence, 413 too big). The transcription itself streams one
  JSON object, `{"text"}` or `{"error"}`: under ASGI every sync view shares one thread, so Whisper runs in a
  thread of its own and saves don't wait behind it.

On the backend the audio is decoded with PyAV (faster-whisper's own `decode_audio` passes an argument PyAV 17+
dropped), quiet recordings are raised (gain up to 40×, from the 99.9th percentile peak, as floating_ai does), and
Whisper runs with `beam_size=1`, the voice activity filter on (it drops non-speech, where Whisper makes words up)
and one transcription at a time.

The PyInstaller bundle collects `faster_whisper` (its VAD model is a data file), `ctranslate2` and `av`, about
210 MB.
