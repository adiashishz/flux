from rest_framework import serializers
from apps.workspace.models import Card, Tag


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name", "color"]
        read_only_fields = ["id"]

# Card details shared by the board (list) and note (detail) serializers.
CARD_DETAIL_FIELDS = ["due_date", "pinned", "checklist_done", "checklist_total", "tags", "tag_ids"]
CARD_DETAIL_READ_ONLY = ["checklist_done", "checklist_total"]


class CardSerializer(serializers.ModelSerializer):
    column_id = serializers.UUIDField(source="column.id", read_only=True)
    # Writes go to CardService, which turns pinned into pinned_at; reads use Card.pinned.
    pinned = serializers.BooleanField(required=False)
    tags = TagSerializer(many=True, read_only=True)
    tag_ids = serializers.PrimaryKeyRelatedField(many=True, queryset=Tag.objects.all(), required=False, write_only=True)

    class Meta:
        model = Card
        fields = ["id", "column_id", "title", "description", "content_preview", "position", *CARD_DETAIL_FIELDS, "created_at", "updated_at"]
        read_only_fields = ["id", "column_id", "content_preview", *CARD_DETAIL_READ_ONLY, "created_at", "updated_at"]


class CardDetailSerializer(serializers.ModelSerializer):
    column_id = serializers.UUIDField(source="column.id", read_only=True)
    column_title = serializers.CharField(source="column.title", read_only=True)
    pinned = serializers.BooleanField(required=False)
    tags = TagSerializer(many=True, read_only=True)
    tag_ids = serializers.PrimaryKeyRelatedField(many=True, queryset=Tag.objects.all(), required=False, write_only=True)

    class Meta:
        model = Card
        fields = ["id", "column_id", "column_title", "title", "description", "content_markdown", "content_preview", "position", *CARD_DETAIL_FIELDS, "created_at", "updated_at"]
        read_only_fields = ["id", "column_id", "column_title", "content_preview", *CARD_DETAIL_READ_ONLY, "created_at", "updated_at"]


class PinnedCardSerializer(serializers.ModelSerializer):
    column_title = serializers.CharField(source="column.title", read_only=True)
    board_id = serializers.UUIDField(source="column.board_id", read_only=True)
    board_title = serializers.CharField(source="column.board.title", read_only=True)
    workspace_id = serializers.UUIDField(source="column.board.workspace_id", read_only=True, allow_null=True)

    class Meta:
        model = Card
        fields = ["id", "title", "due_date", "column_title", "board_id", "board_title", "workspace_id", "pinned_at"]
        read_only_fields = fields


class CardMoveSerializer(serializers.Serializer):
    source_column_id = serializers.UUIDField()
    destination_column_id = serializers.UUIDField()
    destination_index = serializers.IntegerField(min_value=0)
