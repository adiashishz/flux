from rest_framework import serializers
from apps.workspace.models import Board
from .column_serializers import ColumnSerializer


class BoardMoveSerializer(serializers.Serializer):
    destination_index = serializers.IntegerField(min_value=0)


class BoardSerializer(serializers.ModelSerializer):
    pinned = serializers.BooleanField(required=False)
    # Create only: "simple" starts the board with To do / In progress / Done.
    template = serializers.ChoiceField(choices=["empty", "simple"], required=False, write_only=True)
    column_count = serializers.IntegerField(source="columns.count", read_only=True)
    workspace_id = serializers.UUIDField(source="workspace.id", read_only=True, allow_null=True)
    # Filled from board_selectors.with_progress; 0 / None when the board wasn't annotated (e.g. just created).
    card_count = serializers.SerializerMethodField()
    done_count = serializers.SerializerMethodField()
    last_activity_at = serializers.SerializerMethodField()

    class Meta:
        model = Board
        fields = [
            "id", "title", "description", "workspace_id", "position", "created_at", "updated_at",
            "column_count", "card_count", "done_count", "last_activity_at", "pinned", "template",
        ]
        read_only_fields = ["id", "workspace_id", "position", "created_at", "updated_at", "column_count"]

    def get_card_count(self, board):
        return getattr(board, "card_count", 0)

    def get_done_count(self, board):
        return getattr(board, "done_count", 0)

    def get_last_activity_at(self, board):
        value = getattr(board, "last_activity_at", None)
        return serializers.DateTimeField().to_representation(value) if value else None


class PinnedBoardSerializer(serializers.ModelSerializer):
    workspace_id = serializers.UUIDField(read_only=True, allow_null=True)
    workspace_title = serializers.CharField(source="workspace.title", read_only=True, default=None)
    workspace_color = serializers.CharField(source="workspace.color", read_only=True, default=None)

    class Meta:
        model = Board
        fields = ["id", "title", "workspace_id", "workspace_title", "workspace_color", "pinned_at"]
        read_only_fields = fields


class BoardDetailSerializer(serializers.ModelSerializer):
    column_count = serializers.IntegerField(source="columns.count", read_only=True)
    workspace_id = serializers.UUIDField(read_only=True, allow_null=True)
    columns = ColumnSerializer(many=True, read_only=True)

    pinned = serializers.BooleanField(read_only=True)

    class Meta:
        model = Board
        fields = [
            "id", "title", "description", "workspace_id", "created_at", "updated_at", "column_count", "pinned",
            "columns",
        ]
        read_only_fields = fields
