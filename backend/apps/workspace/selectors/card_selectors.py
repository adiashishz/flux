import uuid

from apps.workspace.models import Card


def list_pinned_cards():
    """Pinned cards across every board, most recently pinned first."""
    return (
        Card.objects.filter(pinned_at__isnull=False)
        .select_related("column__board")
        .order_by("-pinned_at")
    )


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
