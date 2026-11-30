"""Everything the Home page shows, in one pass: open cards due soon, recently edited, gone quiet,
and every board with its progress."""
from datetime import timedelta

from django.db.models import F
from django.utils import timezone

from apps.workspace.constants import DONE_TITLE_REGEX, is_done_column
from apps.workspace.models import Board, Card
from apps.workspace.selectors.board_selectors import with_progress

WEEK_DAYS = 7
QUIET_AFTER = timedelta(days=14)
ACTIVE_WITHIN = timedelta(days=7)
THIS_WEEK_LIMIT = 30
RECENT_LIMIT = 6
QUIET_LIMIT = 5


def open_cards():
    """Cards that are not in a done column."""
    return (
        Card.objects.exclude(column__title__iregex=DONE_TITLE_REGEX)
        .select_related("column__board__workspace")
    )


def due_this_week(today):
    """Open cards due before a week from today, overdue ones included, earliest first."""
    return (
        open_cards()
        .filter(due_date__isnull=False, due_date__lt=today + timedelta(days=WEEK_DAYS))
        .order_by("due_date", "column__board__title", "column__position", "position")
    )


def get_home(now=None):
    now = now or timezone.now()
    today = timezone.localdate(now)
    cards = open_cards()

    this_week = list(due_this_week(today)[:THIS_WEEK_LIMIT])
    recent = list(cards.order_by("-updated_at")[:RECENT_LIMIT])
    quiet_cards = cards.filter(updated_at__lt=now - QUIET_AFTER)
    quiet = list(quiet_cards.order_by("updated_at")[:QUIET_LIMIT])

    boards = list(
        with_progress(Board.objects.select_related("workspace").prefetch_related("columns"))
        .order_by(F("last_activity_at").desc(nulls_last=True), "title")
    )

    summary = {
        "open_cards": cards.count(),
        "active_boards": cards.filter(updated_at__gte=now - ACTIVE_WITHIN)
        .values("column__board_id").distinct().count(),
        "due_today": cards.filter(due_date=today).count(),
        "overdue": cards.filter(due_date__lt=today).count(),
        "quiet": quiet_cards.count(),
    }
    return {
        "today": today,
        "summary": summary,
        "this_week": this_week,
        "recent": recent,
        "quiet": quiet,
        "boards": boards,
    }


def board_columns(board):
    return [
        {"id": column.id, "title": column.title, "is_done": is_done_column(column.title)}
        for column in board.columns.all()
    ]


__all__ = ["get_home", "open_cards", "board_columns"]
