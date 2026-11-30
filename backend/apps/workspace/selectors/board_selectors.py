from django.db.models import Count, Max, Q

from apps.workspace.constants import DONE_TITLE_REGEX
from apps.workspace.models import Board


def get_board_detail(board_id):
    return Board.objects.prefetch_related("columns__cards").get(id=board_id)


def list_boards():
    return Board.objects.select_related("workspace").order_by("workspace__title", "position")


def with_progress(queryset):
    """Adds card_count, done_count (cards in done columns) and last_activity_at (latest card edit)."""
    return queryset.annotate(
        card_count=Count("columns__cards"),
        done_count=Count("columns__cards", filter=Q(columns__title__iregex=DONE_TITLE_REGEX)),
        last_activity_at=Max("columns__cards__updated_at"),
    )
