from datetime import timedelta

from django.db.models import Count, Max, Prefetch, Q

from apps.workspace.constants import DONE_TITLE_REGEX, IN_PROGRESS_TITLE_REGEX, REVIEW_TITLE_REGEX
from apps.workspace.models import Board, Card


def get_board_detail(board_id):
    # The board shows previews only: notes and canvases are loaded with the card itself.
    cards = Card.objects.defer("content_markdown", "canvas").prefetch_related("tags")
    return Board.objects.prefetch_related(Prefetch("columns__cards", queryset=cards)).get(id=board_id)


def list_boards():
    return Board.objects.select_related("workspace").order_by("workspace__title", "position")


def list_pinned_boards():
    return Board.objects.filter(pinned_at__isnull=False).select_related("workspace").order_by("-pinned_at")


def with_progress(queryset):
    """Adds card_count, done_count (cards in done columns) and last_activity_at (latest card edit).
    Ordered by position: Django drops Meta.ordering on aggregate (GROUP BY) queries. Callers may re-order."""
    return queryset.order_by("position").annotate(
        card_count=Count("columns__cards"),
        done_count=Count("columns__cards", filter=Q(columns__title__iregex=DONE_TITLE_REGEX)),
        last_activity_at=Max("columns__cards__updated_at"),
    )


def with_status_counts(queryset, today):
    """with_progress plus cards per status bucket and open cards due this week / overdue.
    To do is whatever is left: card_count - in_progress - review - done."""
    open_card = ~Q(columns__title__iregex=DONE_TITLE_REGEX) & Q(columns__cards__isnull=False)
    return with_progress(queryset).annotate(
        in_progress_count=Count("columns__cards", filter=Q(columns__title__iregex=IN_PROGRESS_TITLE_REGEX)),
        review_count=Count("columns__cards", filter=Q(columns__title__iregex=REVIEW_TITLE_REGEX)),
        due_week_count=Count(
            "columns__cards",
            filter=open_card
            & Q(columns__cards__due_date__gte=today, columns__cards__due_date__lt=today + timedelta(days=7)),
        ),
        overdue_count=Count("columns__cards", filter=open_card & Q(columns__cards__due_date__lt=today)),
    )
