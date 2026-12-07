"""Background work in one place: Celery in Docker and dev, a small thread pool in the desktop app."""
import logging
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.db import close_old_connections

logger = logging.getLogger(__name__)

_executor = None


def _pool():
    global _executor
    if _executor is None:
        _executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="flux-task")
    return _executor


def _run(task, args):
    close_old_connections()
    try:
        task.run(*args)
    except Exception:
        logger.exception("Background task %s%s failed", task.name, args)
    finally:
        close_old_connections()


def enqueue(task, *args):
    """Run a Celery task in the background. Raises if the queue can't take it (callers already handle that)."""
    if settings.BACKGROUND_TASKS == "thread":
        return _pool().submit(_run, task, args)
    return task.delay(*args)
