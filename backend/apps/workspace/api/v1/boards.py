from django.http import Http404
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from apps.workspace.models import Board
from apps.workspace.serializers.board_serializers import (
    BoardDetailSerializer,
    BoardMoveSerializer,
    BoardSerializer,
    PinnedBoardSerializer,
)
from apps.workspace.selectors.board_selectors import get_board_detail, list_pinned_boards, with_progress
from apps.workspace.services.board_service import BoardService


class BoardListView(APIView):
    def get(self, request):
        boards = with_progress(Board.objects.filter(workspace__isnull=True))
        serializer = BoardSerializer(boards, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = BoardSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        board = BoardService.create_board(workspace=None, **_create_fields(serializer.validated_data))
        return Response(BoardSerializer(board).data, status=status.HTTP_201_CREATED)


def _create_fields(data):
    return {
        "title": data["title"],
        "description": data.get("description", ""),
        "template": data.get("template", "empty"),
    }


class PinnedBoardListView(APIView):
    def get(self, request):
        return Response(PinnedBoardSerializer(list_pinned_boards(), many=True).data)


class BoardDetailView(APIView):
    def _get_board(self, pk):
        try:
            return with_progress(Board.objects.all()).get(id=pk)
        except Board.DoesNotExist:
            raise Http404

    def get(self, request, pk):
        board = self._get_board(pk)
        serializer = BoardSerializer(board)
        return Response(serializer.data)

    def patch(self, request, pk):
        board = self._get_board(pk)
        serializer = BoardSerializer(board, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        fields = {k: v for k, v in serializer.validated_data.items() if k != "template"}
        BoardService.update_board(board.id, **fields)
        return Response(BoardSerializer(self._get_board(pk)).data)

    def delete(self, request, pk):
        board = self._get_board(pk)
        board.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class BoardNestedDetailView(APIView):
    def get(self, request, pk):
        try:
            board = get_board_detail(pk)
        except Board.DoesNotExist:
            raise Http404
        serializer = BoardDetailSerializer(board)
        return Response(serializer.data)


class BoardMoveView(APIView):
    def post(self, request, pk):
        try:
            board = Board.objects.get(id=pk)
        except Board.DoesNotExist:
            raise Http404

        serializer = BoardMoveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        board = BoardService.move_board(
            board_id=pk,
            dest_index=serializer.validated_data["destination_index"],
        )
        return Response(BoardSerializer(board).data)
