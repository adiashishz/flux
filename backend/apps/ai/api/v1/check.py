from django.conf import settings
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.ai.services.provider_check import check_provider
from apps.ai.services.providers.presets import PRESETS


class ProviderCheckSerializer(serializers.Serializer):
    provider = serializers.ChoiceField(choices=list(PRESETS))
    model = serializers.CharField(required=False, allow_blank=True, max_length=200)
    base_url = serializers.URLField(required=False, allow_blank=True, max_length=500)
    api_key = serializers.CharField(required=False, allow_blank=True, max_length=500, trim_whitespace=True)


class ProviderCheckView(APIView):
    """POST /ai/check/ — Settings → AI → Test. Sends one short prompt and reports the latency.

    Only the desktop app (which has a per-launch token on every request) may test settings that
    are not saved yet. Elsewhere the body is ignored and the configured provider is tested, so an
    open server can't be made to send keys or requests to arbitrary URLs."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai"

    def post(self, request):
        if not settings.DESKTOP_TOKEN:
            return Response(check_provider(settings.AI_PROVIDER))
        serializer = ProviderCheckSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(
            check_provider(data["provider"], data.get("model", ""), data.get("base_url", ""), data.get("api_key", ""))
        )
