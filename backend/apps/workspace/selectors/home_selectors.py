"""What the Home page shows: every board with its progress, most recently active first, and the
standalone notes, most recently edited first."""
from django.db.models import F
from django.utils import timezone

from apps.workspace.constants import is_done_column
from apps.workspace.models import Board
from apps.workspace.selectors.card_selectors import list_notes
from apps.workspace.selectors.board_selectors import with_progress


def get_home(now=None):
    now = now or timezone.now()
    boards = list(
        with_progress(Board.objects.select_related("workspace").prefetch_related("columns"))
        .order_by(F("last_activity_at").desc(nulls_last=True), "title")
    )
    notes = list(list_notes().order_by("-updated_at"))
    return {"today": timezone.localdate(now), "boards": boards, "notes": notes}


def board_columns(board):
    return [
        {"id": column.id, "title": column.title, "is_done": is_done_column(column.title)}
        for column in board.columns.all()
    ]


__all__ = ["get_home", "board_columns"]
