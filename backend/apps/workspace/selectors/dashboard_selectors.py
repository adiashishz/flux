"""The Dashboard: every board with cards per status, totals, a stacked bar per workspace, and what's due."""
from django.db.models import F
from django.utils import timezone

from apps.workspace.models import Board, Workspace
from apps.workspace.selectors.board_selectors import with_status_counts
from apps.workspace.selectors.home_selectors import THIS_WEEK_LIMIT, due_this_week

STATUSES = ("todo", "in_progress", "review", "done")
PERSONAL = "personal"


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
    return {
        "today": today,
        "totals": totals,
        "groups": groups,
        "boards": boards,
        "due": list(due_this_week(today)[:THIS_WEEK_LIMIT]),
    }


def _group(key, title, boards):
    group = {"key": key, "title": title}
    for status in STATUSES:
        group[status] = sum(b.status_counts[status] for b in boards)
    return group
