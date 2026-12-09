"""Settings for the desktop app: one user, SQLite, no Redis or Celery, served on 127.0.0.1 behind a token.

The Electron shell (desktop/) starts the backend with FLUX_DATA_DIR, FLUX_PORT, FLUX_DESKTOP_TOKEN and the
AI settings from its Settings screen. Only the process environment counts here: backend/.env is for the
Docker and dev setup, and must not leak keys into the app. See docs/desktop-app.md.
"""
import os
import secrets
import sys
from pathlib import Path

from .base import *  # noqa: F403
from .base import BASE_DIR, MIDDLEWARE


def _data_dir():
    explicit = os.environ.get("FLUX_DATA_DIR")
    if explicit:
        return Path(explicit)
    xdg = os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share"
    return Path(xdg) / "flux"


DATA_DIR = _data_dir()
for sub in ("", "models", "backups", "logs", "static"):
    (DATA_DIR / sub).mkdir(parents=True, exist_ok=True)


def _stored_secret(name, make):
    """Made once and kept with the data, so it survives updates."""
    path = DATA_DIR / name
    if not path.exists():
        path.write_text(make())
        path.chmod(0o600)
    return path.read_text().strip()


def _secret_key():
    return _stored_secret("secret_key", lambda: secrets.token_urlsafe(50))


def _env(name, default=""):
    return os.environ.get(name, default)


def _env_bool(name, default=False):
    value = os.environ.get(name)
    return default if value is None else value.strip().lower() in {"1", "true", "yes", "on"}


DEBUG = False
SECRET_KEY = _secret_key()
ALLOWED_HOSTS = ["127.0.0.1", "localhost"]
CORS_ALLOWED_ORIGINS = []

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": DATA_DIR / "flux.db",
        "OPTIONS": {
            # WAL lets reads carry on while the background thread writes an embedding; IMMEDIATE takes the
            # write lock at the start of a transaction, which is what select_for_update does on Postgres.
            "init_command": "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;",
            "transaction_mode": "IMMEDIATE",
            "timeout": 20,
        },
    }
}

DESKTOP_TOKEN = _env("FLUX_DESKTOP_TOKEN")
DESKTOP_PORT = int(_env("FLUX_PORT", "47800"))
MIDDLEWARE = ["apps.core.middleware.DesktopTokenMiddleware", *MIDDLEWARE]

# The MCP connector's key (apps/ai/mcp_server.py): unlike the per-launch token it stays the same, since
# Claude Code keeps it in its config. Delete the file to make a new one.
MCP_KEY = _stored_secret("mcp_key", lambda: "flux_" + secrets.token_urlsafe(32))

# The built frontend: next to the executable in the PyInstaller bundle, frontend/dist when run from the repo.
_bundle = Path(getattr(sys, "_MEIPASS", ""))
FRONTEND_DIR = Path(_env("FLUX_FRONTEND_DIR")) if _env("FLUX_FRONTEND_DIR") else (
    _bundle / "frontend" if getattr(sys, "frozen", False) else BASE_DIR.parent / "frontend" / "dist"
)
WHITENOISE_ROOT = FRONTEND_DIR
STATIC_ROOT = DATA_DIR / "static"
# The frontend's /assets/* names carry content hashes; everything else is revalidated.
WHITENOISE_MAX_AGE = 0
WHITENOISE_IMMUTABLE_FILE_TEST = r"^/assets/"

BACKGROUND_TASKS = "thread"
VECTOR_BACKEND = "numpy"

EMBEDDING_CACHE_DIR = str(DATA_DIR / "models")
AI_EMBEDDINGS_ENABLED = _env_bool("AI_EMBEDDINGS_ENABLED", True)

VOICE_ENABLED = True
VOICE_MODELS_DIR = str(DATA_DIR / "models" / "whisper")

# AI comes from the Settings screen only (see the module docstring).
AI_ENABLED = _env_bool("AI_ENABLED")
AI_PROVIDER = _env("AI_PROVIDER", "anthropic")
AI_MODEL = _env("AI_MODEL")
AI_API_KEY = _env("AI_API_KEY")
AI_BASE_URL = _env("AI_BASE_URL")
AI_STREAM_USAGE = False
AI_PROVIDER_KEYS = {}

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"plain": {"format": "%(asctime)s %(levelname)s %(name)s: %(message)s"}},
    "handlers": {
        "file": {
            "class": "logging.handlers.RotatingFileHandler",
            "filename": DATA_DIR / "logs" / "backend.log",
            "maxBytes": 2_000_000,
            "backupCount": 3,
            "formatter": "plain",
        },
        "console": {"class": "logging.StreamHandler", "formatter": "plain"},
    },
    "root": {"handlers": ["file", "console"], "level": "INFO"},
    "loggers": {"django": {"handlers": ["file", "console"], "level": "WARNING", "propagate": False}},
}
