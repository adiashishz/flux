from django.db import migrations

# Pure text helpers with no model imports, so they are safe to use from a migration.
from apps.workspace.services.note_content import checklist_counts, preview_text


def backfill(apps, schema_editor):
    """Older saves stored the editor JSON itself as the preview. Recompute previews and checklist counts.
    Uses .update() so updated_at and the embedding signal are left alone."""
    Card = apps.get_model("workspace", "Card")
    for card in Card.objects.exclude(content_markdown="").only("id", "content_markdown").iterator():
        done, total = checklist_counts(card.content_markdown)
        Card.objects.filter(id=card.id).update(
            content_preview=preview_text(card.content_markdown),
            checklist_done=done,
            checklist_total=total,
        )


class Migration(migrations.Migration):
    dependencies = [
        ("workspace", "0006_card_due_pins_checklist"),
    ]

    operations = [
        migrations.RunPython(backfill, migrations.RunPython.noop),
    ]
