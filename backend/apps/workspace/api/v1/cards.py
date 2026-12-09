from django.http import Http404
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from apps.workspace.models import Column, Card
from apps.workspace.selectors.card_selectors import backlinks, card_location, list_notes, list_pinned_cards, lookup_cards
from apps.workspace.serializers.card_serializers import (
    BacklinkSerializer,
    CardDetailSerializer,
    CardRefSerializer,
    CardMoveSerializer,
    CardSerializer,
    NoteSerializer,
    PinnedCardSerializer,
)
from apps.workspace.services.card_service import CardService


class ColumnCardCreateView(APIView):
    def post(self, request, pk):
        if not Column.objects.filter(id=pk).exists():
            raise Http404

        serializer = CardSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        card = CardService.create_card(
            column_id=pk,
            title=data["title"],
            description=data.get("description", ""),
            kind=data.get("kind", "note"),
        )
        return Response(CardSerializer(card).data, status=status.HTTP_201_CREATED)


class NoteListView(APIView):
    """GET: standalone notes, newest first. POST: create one (title optional)."""

    def get(self, request):
        return Response(NoteSerializer(list_notes(), many=True).data)

    def post(self, request):
        serializer = NoteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        card = CardService.create_note(serializer.validated_data["title"])
        return Response(NoteSerializer(card).data, status=status.HTTP_201_CREATED)


class CardDetailView(APIView):
    def _get_card(self, pk):
        try:
            return Card.objects.get(id=pk)
        except Card.DoesNotExist:
            raise Http404

    def get(self, request, pk):
        card = self._get_card(pk)
        serializer = CardDetailSerializer(card)
        return Response(serializer.data)

    def patch(self, request, pk):
        card = self._get_card(pk)
        serializer = CardDetailSerializer(card, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        card = CardService.update_card(card.id, **serializer.validated_data)
        return Response(CardDetailSerializer(card).data)

    def delete(self, request, pk):
        card = self._get_card(pk)
        CardService.delete_card(card.id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CardLookupView(APIView):
    """GET /cards/lookup/?ids=a,b — current titles for linked cards."""

    def get(self, request):
        ids = [value for value in request.query_params.get("ids", "").split(",") if value]
        return Response(CardRefSerializer(lookup_cards(ids), many=True).data)


class CardBacklinksView(APIView):
    def get(self, request, pk):
        try:
            card = Card.objects.get(id=pk)
        except Card.DoesNotExist:
            raise Http404
        return Response(BacklinkSerializer(backlinks(card), many=True, context={"target": card}).data)


class PinnedCardListView(APIView):
    def get(self, request):
        return Response(PinnedCardSerializer(list_pinned_cards(), many=True).data)


class CardMoveView(APIView):
    def post(self, request, pk):
        try:
            Card.objects.get(id=pk)
        except Card.DoesNotExist:
            raise Http404

        serializer = CardMoveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        card = CardService.move_card(
            card_id=pk,
            source_column_id=data["source_column_id"],
            dest_column_id=data["destination_column_id"],
            dest_index=data["destination_index"],
        )
        return Response(CardSerializer(card).data)


class SearchView(APIView):
    def get(self, request):
        q = request.query_params.get("q", "").strip()
        if not q:
            return Response([])

        cards = Card.objects.filter(title__icontains=q).select_related("column__board__workspace")[:25]
        results = [
            {
                "id": str(card.id),
                "kind": card.kind,
                "title": card.title,
                "content_preview": card.content_preview,
                **card_location(card),
            }
            for card in cards
        ]
        return Response(results)
