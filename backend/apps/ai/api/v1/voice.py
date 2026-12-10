"""Dictation endpoints (desktop app only; 404 elsewhere). See apps/ai/services/voice.py.

GET/PATCH  /ai/voice/                 Settings → Voice: the models and their state, the chosen one, extra words
POST       /ai/voice/models/<name>/   download a model (in the background; GET /ai/voice/ shows the progress)
DELETE     /ai/voice/models/<name>/   remove it
POST       /ai/voice/warm/            recording started: load the model meanwhile ({"ready"}: is it downloaded;
                                      {"live"}: the live model, so the app dictates over the WebSocket)
POST       /ai/voice/transcribe/      the recording as the raw body (webm/opus from MediaRecorder) → {"text"}
WebSocket  /ai/voice/live/            live dictation (apps/ai/voice_socket.py, outside Django)
"""
import json
import logging

from asgiref.sync import sync_to_async
from django.conf import settings
from django.core.exceptions import RequestDataTooBig
from django.core.handlers.asgi import ASGIRequest
from django.http import StreamingHttpResponse
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.ai.services import voice

logger = logging.getLogger(__name__)


class VoiceSettingsSerializer(serializers.Serializer):
    model = serializers.ChoiceField(choices=list(voice.MODELS), required=False)
    extra_terms = serializers.CharField(max_length=voice.EXTRA_TERMS_MAX, allow_blank=True, required=False)


def _require_voice():
    if not getattr(settings, "VOICE_ENABLED", False):
        raise NotFound("Dictation is part of the desktop app.")


def _require_model(name):
    if name not in voice.MODELS:
        raise NotFound("Unknown model.")


def _payload():
    chosen = voice.read_settings()
    return {
        **chosen,
        "models": [voice.model_status(name) for name in voice.MODELS],
        "loaded": voice.loaded_model(),
        "terms": voice.vocabulary(),
    }


def _error(message, code=status.HTTP_400_BAD_REQUEST):
    return Response({"detail": message}, status=code)


class VoiceView(APIView):
    def get(self, request):
        _require_voice()
        return Response(_payload())

    def patch(self, request):
        _require_voice()
        serializer = VoiceSettingsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data:
            voice.update_settings(**serializer.validated_data)
        return Response(_payload())


class VoiceModelView(APIView):
    def post(self, request, name):
        _require_voice()
        _require_model(name)
        voice.start_download(name)
        return Response(voice.model_status(name), status=status.HTTP_202_ACCEPTED)

    def delete(self, request, name):
        _require_voice()
        _require_model(name)
        try:
            voice.remove_model(name)
        except voice.VoiceError as exc:
            return _error(str(exc), status.HTTP_409_CONFLICT)
        return Response(status=status.HTTP_204_NO_CONTENT)


class VoiceWarmView(APIView):
    """Recording started: load the model meanwhile. {"ready": false} means it isn't downloaded, so the app
    stops the recording at once instead of after the user has spoken."""

    def post(self, request):
        _require_voice()
        name = voice.read_settings()["model"]
        ready = voice.local_model_path(name) is not None
        return Response(
            {"ready": ready, "model": name, "live": voice.is_live(name), "warming": ready and voice.warm(name)}
        )


def _transcription(samples, terms):
    try:
        result = {"text": voice.transcribe(samples, terms)}
    except voice.VoiceError as exc:
        result = {"error": str(exc)}
    except Exception:  # a broken model file, out of memory: logged, the user gets a sentence
        logger.exception("Dictation failed")
        result = {"error": "Dictation failed. Try again, or download the model again in Settings → Voice."}
    return json.dumps(result)


async def _transcription_async(samples, terms):
    """Whisper takes a second or a few. Under ASGI (the desktop app) every sync view shares one thread, so
    run it in a thread of its own: saves and the rest of the app don't wait behind it."""
    yield await sync_to_async(_transcription, thread_sensitive=False)(samples, terms)


class TranscribeView(APIView):
    """The recording is the raw body. Everything that can fail fast (no model, unreadable audio, silence, too
    long) answers with an error status; the transcription itself streams one JSON object, {"text"} or
    {"error"}, so the request thread is free while Whisper runs."""

    def post(self, request):
        _require_voice()
        name = voice.read_settings()["model"]
        if voice.is_live(name):
            return _error("The live model doesn't take recordings. Choose Accurate or Fast in Settings → Voice.")
        if not voice.local_model_path(name):
            label = voice.MODELS[name]["label"].lower()
            return Response(
                {"detail": f"The {label} voice model isn't downloaded yet. Get it in Settings → Voice.", "code": "model_missing"},
                status=status.HTTP_409_CONFLICT,
            )
        try:
            body = request.body
        except RequestDataTooBig:
            return _error("The recording is too long.", status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
        try:
            samples = voice.prepare(voice.decode(body))
        except voice.VoiceError as exc:
            return _error(str(exc))

        terms = voice.vocabulary()
        if isinstance(request._request, ASGIRequest):
            stream = _transcription_async(samples, terms)
        else:
            stream = iter([_transcription(samples, terms)])
        response = StreamingHttpResponse(stream, content_type="application/json")
        response["Cache-Control"] = "no-cache"
        return response
