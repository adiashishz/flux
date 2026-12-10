"""The desktop app's backend: what the Electron shell starts, and what PyInstaller bundles as flux-backend.

    flux-backend                    back up the database if migrations are pending, migrate, serve on 127.0.0.1
    flux-backend manage <command>   any manage.py command with the desktop settings (import_postgres, embed_cards,
                                    mcp_command…)

From the repo: uv run python desktop_main.py [manage …]. See docs/desktop-app.md.
"""
import os
import sys
from datetime import datetime

os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings.desktop"

KEEP_BACKUPS = 5


def backup_before_migrating():
    """A copy of the database before any migration touches it; the last few are kept."""
    from django.conf import settings
    from django.db import connection
    from django.db.migrations.executor import MigrationExecutor

    database = settings.DATABASES["default"]["NAME"]
    if not os.path.exists(database):
        return None
    executor = MigrationExecutor(connection)
    if not executor.migration_plan(executor.loader.graph.leaf_nodes()):
        return None

    backups = settings.DATA_DIR / "backups"
    target = backups / f"flux-{datetime.now():%Y%m%d-%H%M%S}.db"
    # sqlite3's backup API copies a consistent snapshot, WAL included.
    import sqlite3

    with sqlite3.connect(database) as source, sqlite3.connect(target) as copy:
        source.backup(copy)
    for old in sorted(backups.glob("flux-*.db"))[:-KEEP_BACKUPS]:
        old.unlink()
    return target


def serve():
    import uvicorn
    from django.conf import settings
    from django.core.management import call_command

    target = backup_before_migrating()
    if target:
        print(f"Backed up the database to {target}", flush=True)
    call_command("migrate", interactive=False, verbosity=1)

    from apps.ai.mcp_server import with_connector
    from apps.ai.voice_socket import with_live_dictation
    from config.asgi import application

    print(f"Flux backend on http://127.0.0.1:{settings.DESKTOP_PORT} (MCP connector at /mcp)", flush=True)
    uvicorn.run(
        with_connector(with_live_dictation(application), settings.MCP_KEY),
        host="127.0.0.1",
        port=settings.DESKTOP_PORT,
        access_log=False,
        log_level="warning",
        lifespan="on",
    )


def main(argv):
    import django

    django.setup()
    if argv[:1] == ["manage"]:
        from django.core.management import execute_from_command_line

        execute_from_command_line(["flux-backend", *argv[1:]])
    elif not argv:
        serve()
    else:
        sys.exit(f"Unknown arguments: {' '.join(argv)}. Use no arguments to serve, or: manage <command>")


if __name__ == "__main__":
    main(sys.argv[1:])
