import uuid

from apps.workspace.models import Card


def list_pinned_cards():
    """Pinned cards across every board, most recently pinned first."""
    return (
        Card.objects.filter(pinned_at__isnull=False)
        .select_related("column__board")
        .order_by("-pinned_at")
    )


def list_notes():
    """Standalone notes (cards on no board), newest first."""
    return Card.objects.filter(column__isnull=True).order_by("-created_at")


def card_location(card):
    """Where a card lives, for payloads. All None for a standalone note."""
    column = card.column
    if column is None:
        return {"column_id": None, "column_title": None, "board_id": None, "board_title": None, "workspace_id": None}
    return {
        "column_id": str(column.id),
        "column_title": column.title,
        "board_id": str(column.board_id),
        "board_title": column.board.title,
        "workspace_id": str(column.board.workspace_id) if column.board.workspace_id else None,
    }


LOOKUP_LIMIT = 50


def lookup_cards(ids):
    """Cards by id (unknown and malformed ids are skipped), with their board for linking."""
    valid = []
    for value in ids[:LOOKUP_LIMIT]:
        try:
            valid.append(uuid.UUID(value))
        except (ValueError, TypeError):
            continue
    return Card.objects.filter(id__in=valid).select_related("column__board")


def backlinks(card):
    """Cards whose notes link to this card, most recently edited first."""
    return (
        Card.objects.filter(links_out__target=card)
        .select_related("column__board")
        .order_by("-updated_at")
    )
