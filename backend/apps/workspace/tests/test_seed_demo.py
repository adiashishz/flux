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
