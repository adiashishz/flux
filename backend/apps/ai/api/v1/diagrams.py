from django.http import Http404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.ai.services.diagram import card_context, generate_diagram
from apps.ai.services.llm import LLMError
from apps.ai.services.providers import is_ready
from apps.workspace.models import Card


class DiagramRequestSerializer(serializers.Serializer):
    prompt = serializers.CharField(max_length=1000)
    # When given, the card's title and note are sent along as background.
    card_id = serializers.UUIDField(required=False, allow_null=True)


class DiagramCreateView(APIView):
    """POST /ai/diagrams/ — one model call, answered in the response. Nothing is saved: the canvas
    inserts the diagram itself, so it can be undone and is saved with the rest of the canvas."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai"

    def post(self, request):
        if not is_ready():
            return Response({"detail": "The AI assistant is not enabled."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        serializer = DiagramRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        context = ""
        if data.get("card_id"):
            card = Card.objects.filter(id=data["card_id"]).first()
            if card is None:
                raise Http404
            context = card_context(card)

        try:
            diagram = generate_diagram(data["prompt"], context)
        except LLMError as error:
            return Response({"detail": str(error)}, status=status.HTTP_502_BAD_GATEWAY)
        if not diagram["nodes"]:
            return Response(
                {"detail": "The model didn't return any shapes. Try describing the diagram differently."},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        return Response(diagram)
