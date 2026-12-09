from rest_framework import serializers
from apps.workspace.constants import CARD_KIND_CHOICES
from apps.workspace.models import Card, Tag
from apps.workspace.services.canvas_content import validate_canvas
from apps.workspace.services.note_content import link_snippet


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name", "color"]
        read_only_fields = ["id"]

# Card details shared by the board (list) and note (detail) serializers.
CARD_DETAIL_FIELDS = ["due_date", "pinned", "checklist_done", "checklist_total", "tags", "tag_ids"]
CARD_DETAIL_READ_ONLY = ["checklist_done", "checklist_total"]


class CardSerializer(serializers.ModelSerializer):
    column_id = serializers.UUIDField(read_only=True, allow_null=True)
    # Writes go to CardService, which turns pinned into pinned_at; reads use Card.pinned.
    pinned = serializers.BooleanField(required=False)
    tags = TagSerializer(many=True, read_only=True)
    tag_ids = serializers.PrimaryKeyRelatedField(many=True, queryset=Tag.objects.all(), required=False, write_only=True)
    # Chosen when the card is created (ColumnCardCreateView); the canvas itself only comes with the card detail.
    kind = serializers.ChoiceField(choices=CARD_KIND_CHOICES, required=False)

    class Meta:
        model = Card
        fields = ["id", "column_id", "kind", "title", "description", "content_preview", "position", *CARD_DETAIL_FIELDS, "created_at", "updated_at"]
        read_only_fields = ["id", "column_id", "content_preview", *CARD_DETAIL_READ_ONLY, "created_at", "updated_at"]


class CardDetailSerializer(serializers.ModelSerializer):
    column_id = serializers.UUIDField(read_only=True, allow_null=True)
    column_title = serializers.CharField(source="column.title", read_only=True, allow_null=True, default=None)
    pinned = serializers.BooleanField(required=False)
    tags = TagSerializer(many=True, read_only=True)
    tag_ids = serializers.PrimaryKeyRelatedField(many=True, queryset=Tag.objects.all(), required=False, write_only=True)
    canvas = serializers.JSONField(required=False, allow_null=False, validators=[validate_canvas])

    class Meta:
        model = Card
        fields = ["id", "column_id", "column_title", "kind", "title", "description", "content_markdown", "canvas", "content_preview", "position", *CARD_DETAIL_FIELDS, "created_at", "updated_at"]
        read_only_fields = ["id", "column_id", "column_title", "kind", "content_preview", *CARD_DETAIL_READ_ONLY, "created_at", "updated_at"]


class PinnedCardSerializer(serializers.ModelSerializer):
    column_title = serializers.CharField(source="column.title", read_only=True, allow_null=True, default=None)
    board_id = serializers.UUIDField(source="column.board_id", read_only=True, allow_null=True, default=None)
    board_title = serializers.CharField(source="column.board.title", read_only=True, allow_null=True, default=None)
    workspace_id = serializers.UUIDField(source="column.board.workspace_id", read_only=True, allow_null=True, default=None)

    class Meta:
        model = Card
        fields = ["id", "kind", "title", "due_date", "column_title", "board_id", "board_title", "workspace_id", "pinned_at"]
        read_only_fields = fields


class NoteSerializer(serializers.ModelSerializer):
    """A standalone note in the sidebar's Notes list; POST takes an optional title."""

    title = serializers.CharField(max_length=500, required=False, default="Untitled")
    pinned = serializers.BooleanField(read_only=True)

    class Meta:
        model = Card
        fields = [
            "id", "kind", "title", "content_preview", "pinned", "checklist_done", "checklist_total", "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "kind", "content_preview", "pinned", "checklist_done", "checklist_total", "created_at", "updated_at",
        ]


class CardMoveSerializer(serializers.Serializer):
    source_column_id = serializers.UUIDField()
    destination_column_id = serializers.UUIDField()
    destination_index = serializers.IntegerField(min_value=0)


class CardRefSerializer(serializers.ModelSerializer):
    """Enough about a card to show it as a link and open it from anywhere."""

    column_title = serializers.CharField(source="column.title", read_only=True, allow_null=True, default=None)
    board_id = serializers.UUIDField(source="column.board_id", read_only=True, allow_null=True, default=None)
    board_title = serializers.CharField(source="column.board.title", read_only=True, allow_null=True, default=None)
    workspace_id = serializers.UUIDField(source="column.board.workspace_id", read_only=True, allow_null=True, default=None)

    class Meta:
        model = Card
        fields = ["id", "kind", "title", "column_title", "board_id", "board_title", "workspace_id"]
        read_only_fields = fields


class BacklinkSerializer(CardRefSerializer):
    snippet = serializers.SerializerMethodField()

    class Meta(CardRefSerializer.Meta):
        fields = [*CardRefSerializer.Meta.fields, "snippet"]
        read_only_fields = fields

    def get_snippet(self, source):
        target = self.context["target"]
        return link_snippet(source.content_markdown, str(target.id), target.title)
