import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.ai.models import CardEmbedding
from apps.core.management.commands.import_postgres import keep_timestamps, models_in_order, source_settings
from apps.workspace.models import Board, Card, Column, Workspace
from apps.workspace.tests.factories import CardFactory


def test_parents_come_before_children_and_embeddings_are_left_out():
    order = models_in_order()
    position = {model: index for index, model in enumerate(order)}
    assert position[Workspace] < position[Board] < position[Column] < position[Card]
    assert CardEmbedding not in order
    assert order[-1] is Card.tags.through


def test_source_url():
    settings = source_settings("postgres://flux:p%40ss@localhost:5434/flux")
    assert (settings["NAME"], settings["USER"], settings["PASSWORD"], settings["PORT"]) == ("flux", "flux", "p@ss", "5434")
    with pytest.raises(CommandError):
        source_settings("mysql://x@y/z")


def test_timestamps_are_kept_while_importing_and_restored_after():
    field = Card._meta.get_field("updated_at")
    with keep_timestamps([Card]):
        assert not field.auto_now
    assert field.auto_now


@pytest.mark.django_db
def test_refuses_to_import_over_existing_cards():
    CardFactory()
    with pytest.raises(CommandError, match="already has cards"):
        call_command("import_postgres", "--from", "postgres://flux:flux@localhost:5434/flux")
