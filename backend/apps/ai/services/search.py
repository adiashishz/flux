from contextlib import contextmanager
from contextvars import ContextVar
from uuid import UUID

from django.conf import settings
from pgvector.django import CosineDistance

from apps.ai.models import CardEmbedding
from apps.ai.services import embeddings, vector_index
from apps.workspace.models import Card


_scope = ContextVar("semantic_search_scope", default=None)


@contextmanager
def scoped_search(card_ids):
    """Limit every semantic_search call inside the block to these cards (used by the evals)."""
    token = _scope.set(frozenset(str(card_id) for card_id in card_ids))
    try:
        yield
    finally:
        _scope.reset(token)


def semantic_search(query, limit=None, card_ids=None):
    query = query.strip()
    if not query:
        return []

    query_vector = embeddings.embed_query(query)
    limit = limit or settings.AI_SEARCH_LIMIT
    scope = _scope.get() if card_ids is None else frozenset(str(card_id) for card_id in card_ids)

    ranked = [(UUID(card_id), score) for card_id, score in _rank(query_vector, settings.AI_SEARCH_MIN_SCORE, limit, scope)]
    cards = Card.objects.select_related("column__board").in_bulk([card_id for card_id, _ in ranked])
    return [
        {
            "id": str(card.id),
            "kind": card.kind,
            "title": card.title,
            "content_preview": card.content_preview,
            "column_id": str(card.column_id),
            "column_title": card.column.title,
            "board_id": str(card.column.board_id),
            "board_title": card.column.board.title,
            "score": round(score, 4),
        }
        for card_id, score in ranked
        if (card := cards.get(card_id))
    ]


def _rank(query_vector, min_score, limit, scope):
    """[(card_id, score)] best first. pgvector ranks in Postgres; the desktop app's SQLite ranks in numpy."""
    if settings.VECTOR_BACKEND == "numpy":
        return vector_index.rank(query_vector, min_score=min_score, limit=limit, scope=scope)

    candidates = CardEmbedding.objects.all() if scope is None else CardEmbedding.objects.filter(card_id__in=scope)
    rows = (
        candidates.annotate(distance=CosineDistance("embedding", query_vector))
        .filter(distance__lte=1 - min_score)
        .order_by("distance")
        .values_list("card_id", "distance")[:limit]
    )
    return [(str(card_id), 1 - distance) for card_id, distance in rows]
