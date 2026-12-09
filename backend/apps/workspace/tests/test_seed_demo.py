import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.workspace.models import Board, Card, Workspace

from .factories import BoardFactory, CardFactory

pytestmark = pytest.mark.django_db


def test_seed_is_repeatable_and_leaves_other_data_alone():
    mine = CardFactory(title="My own card")
    personal = BoardFactory(workspace=None, title="My personal board")

    call_command("seed_demo")
    counts = (Workspace.objects.count(), Board.objects.count(), Card.objects.count())
    call_command("seed_demo")
    assert (Workspace.objects.count(), Board.objects.count(), Card.objects.count()) == counts

    assert Card.objects.filter(id=mine.id).exists()
    assert Board.objects.filter(id=personal.id).exists()


def test_seed_fills_due_dates_pins_checklists_and_quiet_cards():
    call_command("seed_demo")
    launch = Card.objects.get(title="Write launch announcement")
    assert launch.pinned
    assert launch.due_date == timezone.localdate()
    assert (launch.checklist_done, launch.checklist_total) == (2, 4)
    assert launch.content_preview.startswith("The angle")

    quiet = Card.objects.get(title="Config file parser")
    assert (timezone.now() - quiet.updated_at).days >= 14


def test_clear_removes_only_the_demo_data():
    mine = CardFactory()
    call_command("seed_demo")
    call_command("seed_demo", "--clear")
    assert not Workspace.objects.filter(title="Studio").exists()
    assert list(Card.objects.values_list("id", flat=True)) == [mine.id]


def test_seed_has_a_canvas_card_linked_to_another_card():
    call_command("seed_demo")
    sketch = Card.objects.get(title="System architecture v2")
    assert sketch.kind == "canvas"
    assert sketch.column.title == "In progress"
    # Its note wins the preview over the canvas labels.
    assert sketch.content_preview.startswith("Why this sketch")
    assert (sketch.checklist_done, sketch.checklist_total) == (1, 3)

    release_notes = Card.objects.get(title="Release notes v2.0")
    linked = next(node for node in sketch.canvas["nodes"] if node["type"] == "card")
    assert linked["data"] == {"cardId": str(release_notes.id)}
    # Linked from the canvas and from the note: one link.
    assert list(sketch.links_out.values_list("target_id", flat=True)) == [release_notes.id]


def test_seed_adds_standalone_notes_linked_to_board_cards():
    mine = Card.objects.create(column=None, title="My own note")
    call_command("seed_demo")
    plan = Card.objects.get(title="Launch week plan")
    assert plan.column is None and plan.pinned
    announcement = Card.objects.get(title="Write launch announcement")
    assert announcement.id in plan.links_out.values_list("target_id", flat=True)

    call_command("seed_demo", "--clear")
    assert list(Card.objects.filter(column__isnull=True).values_list("id", flat=True)) == [mine.id]
