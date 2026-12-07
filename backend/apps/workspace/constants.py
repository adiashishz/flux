"""Shared workspace rules."""
import re

# Colour names shared by tags and workspaces. The frontend maps each to light/dark tokens (tag-*-bg / tag-*-ink).
COLORS = ("blue", "purple", "green", "amber", "red", "gray")
COLOR_CHOICES = [(c, c) for c in COLORS]

# A card is a note (TipTap document) or a canvas (whiteboard, Card.canvas). Fixed when the card is created.
NOTE, CANVAS = "note", "canvas"
CARD_KIND_CHOICES = [(NOTE, "Note"), (CANVAS, "Canvas")]

# Columns a board starts with when created with the "simple" template.
SIMPLE_BOARD_COLUMNS = ("To do", "In progress", "Done")

# A column with one of these titles (any case, surrounding spaces ignored) holds finished cards.
# Cards anywhere else are "open": they show on Home and are candidates for plan-my-week.
DONE_COLUMN_TITLES = frozenset({"done", "completed", "complete", "shipped", "finished", "archive", "archived"})

# The dashboard splits cards into four statuses by column title. Done wins, then Review, then
# In progress; any other column counts as To do.
REVIEW_COLUMN_TITLES = frozenset({"review", "in review", "reviewing", "qa", "testing", "approval", "pending review"})
IN_PROGRESS_COLUMN_TITLES = frozenset(
    {"in progress", "doing", "ongoing", "wip", "active", "started", "in flight", "interviewing"}
)

TODO, IN_PROGRESS, REVIEW, DONE = "todo", "in_progress", "review", "done"


def _title_regex(titles):
    """Case-insensitive database match for any of the titles, ignoring surrounding spaces."""
    return r"^\s*(" + "|".join(sorted(re.escape(t).replace(r"\ ", r"\s+") for t in titles)) + r")\s*$"


# For database filters: Column.title__iregex=DONE_TITLE_REGEX
DONE_TITLE_REGEX = _title_regex(DONE_COLUMN_TITLES)
REVIEW_TITLE_REGEX = _title_regex(REVIEW_COLUMN_TITLES)
IN_PROGRESS_TITLE_REGEX = _title_regex(IN_PROGRESS_COLUMN_TITLES)


def _normalise(title):
    return " ".join(title.lower().split())


def is_done_column(title):
    return _normalise(title) in DONE_COLUMN_TITLES


def column_status(title):
    name = _normalise(title)
    if name in DONE_COLUMN_TITLES:
        return DONE
    if name in REVIEW_COLUMN_TITLES:
        return REVIEW
    if name in IN_PROGRESS_COLUMN_TITLES:
        return IN_PROGRESS
    return TODO
