"""Runs the test suite on SQLite, the desktop app's database: uv run pytest --ds=config.settings.test_sqlite"""
from .development import *  # noqa: F403

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
        "OPTIONS": {"transaction_mode": "IMMEDIATE"},
    }
}
VECTOR_BACKEND = "numpy"
