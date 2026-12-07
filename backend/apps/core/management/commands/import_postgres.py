"""Copy a Flux Postgres database (the Docker setup) into this one: how the desktop app takes in existing boards.

    make desktop-import
    uv run python desktop_main.py manage import_postgres --from postgres://flux:flux@localhost:5434/flux

Ids, positions and timestamps are kept. Embeddings aren't copied; they're rebuilt here afterwards.
"""
from contextlib import contextmanager
from urllib.parse import unquote, urlparse

from django.apps import apps
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.core.serializers import sort_dependencies
from django.db import connections, transaction

from apps.ai.models import CardEmbedding

APPS = ("workspace", "ai")
SKIP = {CardEmbedding}
SOURCE = "import_source"
BATCH = 500


def source_settings(url):
    parsed = urlparse(url)
    if parsed.scheme not in {"postgres", "postgresql"}:
        raise CommandError("--from must be a postgres:// URL, e.g. postgres://flux:flux@localhost:5434/flux")
    return {
        **connections["default"].settings_dict,
        "ENGINE": "django.db.backends.postgresql",
        "NAME": parsed.path.lstrip("/"),
        "USER": unquote(parsed.username or ""),
        "PASSWORD": unquote(parsed.password or ""),
        "HOST": parsed.hostname or "localhost",
        "PORT": str(parsed.port or 5432),
        "OPTIONS": {},
    }


def models_in_order():
    """Parents before children (workspaces, boards, columns, cards…), then the many-to-many tables."""
    app_list = [(apps.get_app_config(label), None) for label in APPS]
    ordered = [model for model in sort_dependencies(app_list) if model not in SKIP]
    through = [
        field.remote_field.through
        for model in ordered
        for field in model._meta.local_many_to_many
        if field.remote_field.through._meta.auto_created
    ]
    return ordered + through


@contextmanager
def keep_timestamps(models):
    """auto_now / auto_now_add would stamp every row with "now"; the import keeps the original times."""
    fields = [
        field
        for model in models
        for field in model._meta.concrete_fields
        if getattr(field, "auto_now", False) or getattr(field, "auto_now_add", False)
    ]
    saved = [(field, field.auto_now, field.auto_now_add) for field in fields]
    for field in fields:
        field.auto_now = field.auto_now_add = False
    try:
        yield
    finally:
        for field, auto_now, auto_now_add in saved:
            field.auto_now, field.auto_now_add = auto_now, auto_now_add


class Command(BaseCommand):
    help = "Copy boards, cards and the rest from a Flux Postgres database into this one."

    def add_arguments(self, parser):
        parser.add_argument("--from", dest="source", required=True, help="postgres://user:pass@host:port/name")
        parser.add_argument("--replace", action="store_true", help="Delete what's here first.")
        parser.add_argument("--no-embed", action="store_true", help="Skip rebuilding the search embeddings.")

    def handle(self, *args, source, replace, no_embed, **options):
        # A new desktop database may not have its tables yet.
        call_command("migrate", interactive=False, verbosity=0)
        Card = apps.get_model("workspace", "Card")
        if Card.objects.exists() and not replace:
            raise CommandError("This database already has cards. Use --replace to delete them and import.")

        connections.databases[SOURCE] = source_settings(source)
        try:
            connections[SOURCE].ensure_connection()
        except Exception as exc:
            raise CommandError(f"Can't reach the Postgres database: {exc}") from exc

        models = models_in_order()

        counts = {}
        with transaction.atomic(), keep_timestamps(models):
            if replace:
                for model in reversed(models):
                    model.objects.all().delete()
                CardEmbedding.objects.all().delete()
            for model in models:
                rows = model.objects.using(SOURCE).order_by("pk").iterator(chunk_size=BATCH)
                batch, total = [], 0
                for row in rows:
                    row._state.db = "default"
                    batch.append(row)
                    if len(batch) == BATCH:
                        model.objects.bulk_create(batch)
                        total += len(batch)
                        batch = []
                if batch:
                    model.objects.bulk_create(batch)
                    total += len(batch)
                counts[model._meta.label] = total
        connections[SOURCE].close()

        for label, total in counts.items():
            self.stdout.write(f"  {label}: {total}")
        self.stdout.write(self.style.SUCCESS(f"Imported {counts.get('workspace.Card', 0)} cards."))

        if not no_embed:
            self.stdout.write("Rebuilding search embeddings (the first run downloads the model)…")
            call_command("embed_cards", stdout=self.stdout)
