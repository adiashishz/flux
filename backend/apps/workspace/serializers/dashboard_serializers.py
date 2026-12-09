from rest_framework import serializers

from apps.workspace.models import Board
from .board_serializers import BoardSerializer
from .home_serializers import HomeCardSerializer


class DashboardBoardSerializer(BoardSerializer):
    workspace_title = serializers.CharField(source="workspace.title", read_only=True, allow_null=True, default=None)
    workspace_color = serializers.CharField(source="workspace.color", read_only=True, allow_null=True, default=None)
    todo_count = serializers.SerializerMethodField()
    in_progress_count = serializers.IntegerField(read_only=True)
    review_count = serializers.IntegerField(read_only=True)
    due_week_count = serializers.IntegerField(read_only=True)
    overdue_count = serializers.IntegerField(read_only=True)

    class Meta(BoardSerializer.Meta):
        model = Board
        fields = [
            *BoardSerializer.Meta.fields,
            "workspace_title", "workspace_color", "todo_count", "in_progress_count", "review_count", "due_week_count", "overdue_count",
        ]

    def get_todo_count(self, board):
        return board.status_counts["todo"]


class DashboardTotalsSerializer(serializers.Serializer):
    boards = serializers.IntegerField()
    workspaces = serializers.IntegerField()
    cards = serializers.IntegerField()
    open = serializers.IntegerField()
    todo = serializers.IntegerField()
    in_progress = serializers.IntegerField()
    review = serializers.IntegerField()
    done = serializers.IntegerField()
    due_week = serializers.IntegerField()
    overdue = serializers.IntegerField()


class DashboardGroupSerializer(serializers.Serializer):
    key = serializers.CharField()
    title = serializers.CharField()
    todo = serializers.IntegerField()
    in_progress = serializers.IntegerField()
    review = serializers.IntegerField()
    done = serializers.IntegerField()


class DashboardSummarySerializer(serializers.Serializer):
    open_cards = serializers.IntegerField()
    active_boards = serializers.IntegerField()
    due_today = serializers.IntegerField()
    overdue = serializers.IntegerField()
    quiet = serializers.IntegerField()


class DashboardSerializer(serializers.Serializer):
    today = serializers.DateField()
    summary = DashboardSummarySerializer()
    totals = DashboardTotalsSerializer()
    groups = DashboardGroupSerializer(many=True)
    boards = DashboardBoardSerializer(many=True)
    due = HomeCardSerializer(many=True)
    recent = HomeCardSerializer(many=True)
    quiet = HomeCardSerializer(many=True)
