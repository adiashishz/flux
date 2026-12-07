"""Semantic search ranking without pgvector, for the desktop app's SQLite.

A personal workspace holds thousands of cards, not millions: one matrix product over every embedding takes
milliseconds. The matrix is cached in memory and reloaded when an embedding is added, changed or removed.
"""
import threading

import numpy as np
from django.db.models import Count, Max

from apps.ai.models import CardEmbedding

_lock = threading.Lock()
_cache = {"key": None, "ids": [], "matrix": None}


def _snapshot_key():
    stats = CardEmbedding.objects.aggregate(count=Count("card_id"), latest=Max("updated_at"))
    return stats["count"], stats["latest"]


def _load():
    key = _snapshot_key()
    with _lock:
        if _cache["key"] != key:
            rows = list(CardEmbedding.objects.values_list("card_id", "embedding"))
            ids = [str(card_id) for card_id, _ in rows]
            matrix = np.array([vector for _, vector in rows], dtype=np.float32)
            if rows:
                norms = np.linalg.norm(matrix, axis=1, keepdims=True)
                matrix = matrix / np.where(norms == 0, 1, norms)
            _cache.update(key=key, ids=ids, matrix=matrix)
        return _cache["ids"], _cache["matrix"]


def rank(query_vector, *, min_score, limit, scope=None):
    """[(card_id, score)] best first, with cosine similarity of at least min_score, inside scope if given."""
    ids, matrix = _load()
    if not ids:
        return []
    query = np.asarray(query_vector, dtype=np.float32)
    norm = np.linalg.norm(query)
    scores = matrix @ (query / norm if norm else query)

    order = np.argsort(-scores, kind="stable")
    results = []
    for index in order:
        score = float(scores[index])
        if score < min_score:
            break
        if scope is not None and ids[index] not in scope:
            continue
        results.append((ids[index], score))
        if len(results) == limit:
            break
    return results
