from apps.workspace.models import Card


def list_pinned_cards():
    """Pinned cards across every board, most recently pinned first."""
    return (
        Card.objects.filter(pinned_at__isnull=False)
        .select_related("column__board")
        .order_by("-pinned_at")
    )
