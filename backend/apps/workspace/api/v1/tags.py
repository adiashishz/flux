from django.http import Http404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.workspace.models import Tag
from apps.workspace.serializers.card_serializers import TagSerializer
from apps.workspace.services.tag_service import TagService


class TagListView(APIView):
    def get(self, request):
        return Response(TagSerializer(Tag.objects.all(), many=True).data)

    def post(self, request):
        serializer = TagSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        tag = TagService.create_tag(serializer.validated_data["name"], serializer.validated_data.get("color"))
        return Response(TagSerializer(tag).data, status=status.HTTP_201_CREATED)


class TagDetailView(APIView):
    def _exists(self, pk):
        if not Tag.objects.filter(id=pk).exists():
            raise Http404

    def patch(self, request, pk):
        self._exists(pk)
        serializer = TagSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        tag = TagService.update_tag(pk, **serializer.validated_data)
        return Response(TagSerializer(tag).data)

    def delete(self, request, pk):
        self._exists(pk)
        TagService.delete_tag(pk)
        return Response(status=status.HTTP_204_NO_CONTENT)
