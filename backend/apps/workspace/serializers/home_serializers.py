from rest_framework import serializers

from apps.workspace.models import Board, Card
from apps.workspace.selectors.home_selectors import board_columns
from .board_serializers import BoardSerializer


class HomeCardSerializer(serializers.ModelSerializer):
    column_id = serializers.UUIDField(read_only=True)
    column_title = serializers.CharField(source="column.title", read_only=True)
    board_id = serializers.UUIDField(source="column.board_id", read_only=True)
    board_title = serializers.CharField(source="column.board.title", read_only=True)
    workspace_id = serializers.UUIDField(source="column.board.workspace_id", read_only=True, allow_null=True)
    pinned = serializers.BooleanField(read_only=True)

    class Meta:
        model = Card
        fields = [
            "id", "kind", "title", "due_date", "pinned", "checklist_done", "checklist_total", "updated_at",
            "column_id", "column_title", "board_id", "board_title", "workspace_id",
        ]
        read_only_fields = fields


class HomeBoardSerializer(BoardSerializer):
    workspace_title = serializers.CharField(source="workspace.title", read_only=True, allow_null=True, default=None)
    columns = serializers.SerializerMethodField()

    class Meta(BoardSerializer.Meta):
        model = Board
        fields = [*BoardSerializer.Meta.fields, "workspace_title", "columns"]

    def get_columns(self, board):
        return board_columns(board)


class HomeSummarySerializer(serializers.Serializer):
    open_cards = serializers.IntegerField()
    active_boards = serializers.IntegerField()
    due_today = serializers.IntegerField()
    overdue = serializers.IntegerField()
    quiet = serializers.IntegerField()


class HomeSerializer(serializers.Serializer):
    today = serializers.DateField()
    summary = HomeSummarySerializer()
    this_week = HomeCardSerializer(many=True)
    recent = HomeCardSerializer(many=True)
    quiet = HomeCardSerializer(many=True)
    boards = HomeBoardSerializer(many=True)
