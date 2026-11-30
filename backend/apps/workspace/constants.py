"""Shared workspace rules."""
import re

# A column with one of these titles (any case, surrounding spaces ignored) holds finished cards.
# Cards anywhere else are "open": they show on Home and are candidates for plan-my-week.
DONE_COLUMN_TITLES = frozenset({"done", "completed", "complete", "shipped", "finished", "archive", "archived"})

# The same rule for database filters: Column.title__iregex=DONE_TITLE_REGEX
DONE_TITLE_REGEX = r"^\s*(" + "|".join(sorted(re.escape(t) for t in DONE_COLUMN_TITLES)) + r")\s*$"


def is_done_column(title):
    return title.strip().lower() in DONE_COLUMN_TITLES
