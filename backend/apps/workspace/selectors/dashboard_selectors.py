"""The Dashboard: every board with cards per status, totals, a stacked bar per workspace, what's due this
week, recently edited and gone-quiet cards, and the one-sentence summary."""
from datetime import timedelta

from django.db.models import F
from django.utils import timezone

from apps.workspace.constants import DONE_TITLE_REGEX
from apps.workspace.models import Board, Card, Workspace
from apps.workspace.selectors.board_selectors import with_status_counts

STATUSES = ("todo", "in_progress", "review", "done")
PERSONAL = "personal"
WEEK_DAYS = 7
QUIET_AFTER = timedelta(days=14)
ACTIVE_WITHIN = timedelta(days=7)
THIS_WEEK_LIMIT = 30
RECENT_LIMIT = 6
QUIET_LIMIT = 5


def open_cards():
    """Cards on a board that are not in a done column (standalone notes have no status)."""
    return (
        Card.objects.filter(column__isnull=False)
        .exclude(column__title__iregex=DONE_TITLE_REGEX)
        .select_related("column__board__workspace")
    )


def due_this_week(today):
    """Open cards due before a week from today, overdue ones included, earliest first."""
    return (
        open_cards()
        .filter(due_date__isnull=False, due_date__lt=today + timedelta(days=WEEK_DAYS))
        .order_by("due_date", "column__board__title", "column__position", "position")
    )


def _bucket_counts(board):
    done = board.done_count
    in_progress = board.in_progress_count
    review = board.review_count
    return {
        "todo": board.card_count - done - in_progress - review,
        "in_progress": in_progress,
        "review": review,
        "done": done,
    }


def get_dashboard(now=None):
    now = now or timezone.now()
    today = timezone.localdate(now)

    boards = list(
        with_status_counts(Board.objects.select_related("workspace"), today).order_by(
            F("last_activity_at").desc(nulls_last=True), "title"
        )
    )
    for board in boards:
        board.status_counts = _bucket_counts(board)

    # One stacked bar per workspace (sidebar order: newest first), then Personal. Empty ones are skipped.
    groups = []
    for workspace in Workspace.objects.all():
        groups.append(_group(str(workspace.id), workspace.title, [b for b in boards if b.workspace_id == workspace.id]))
    groups.append(_group(PERSONAL, "Personal", [b for b in boards if b.workspace_id is None]))
    groups = [g for g in groups if sum(g[s] for s in STATUSES) > 0]

    totals = {status: sum(b.status_counts[status] for b in boards) for status in STATUSES}
    totals.update(
        boards=len(boards),
        workspaces=len({b.workspace_id for b in boards if b.workspace_id}),
        cards=sum(b.card_count for b in boards),
        open=sum(b.card_count - b.done_count for b in boards),
        due_week=sum(b.due_week_count for b in boards),
        overdue=sum(b.overdue_count for b in boards),
    )

    cards = open_cards()
    quiet_cards = cards.filter(updated_at__lt=now - QUIET_AFTER)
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
        "totals": totals,
        "groups": groups,
        "boards": boards,
        "due": list(due_this_week(today)[:THIS_WEEK_LIMIT]),
        "recent": list(cards.order_by("-updated_at")[:RECENT_LIMIT]),
        "quiet": list(quiet_cards.order_by("updated_at")[:QUIET_LIMIT]),
    }


def _group(key, title, boards):
    group = {"key": key, "title": title}
    for status in STATUSES:
        group[status] = sum(b.status_counts[status] for b in boards)
    return group
