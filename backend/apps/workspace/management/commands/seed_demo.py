import copy
import json
import uuid
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.workspace.constants import CANVAS
from apps.workspace.demo_data import NOTES, PERSONAL_BOARDS, TAGS, WORKSPACES
from apps.workspace.models import Board, Card, Tag, Workspace
from apps.workspace.services.card_service import CardService
from apps.workspace.services.column_service import ColumnService
from apps.workspace.services.tag_service import TagService

# Demo workspaces and personal boards get fixed ids, so a re-run (or --clear) finds and replaces
# exactly the demo data and never touches anything else.
NAMESPACE = uuid.UUID("6f1d3c3e-6a2b-4c8e-9f4e-0d2a7b1c5e90")


def demo_id(kind, title):
    return uuid.uuid5(NAMESPACE, f"{kind}:{title}")


def demo_workspace_ids():
    return [demo_id("workspace", ws["title"]) for ws in WORKSPACES]


def demo_board_ids():
    return [demo_id("board", board["title"]) for board in PERSONAL_BOARDS]


def demo_note_ids():
    return [demo_id("note", spec["title"]) for spec in NOTES]


class Command(BaseCommand):
    help = (
        "Load demo workspaces, boards, cards and standalone notes matching the redesign mockups. "
        "Re-running replaces the demo data; your own boards are never touched."
    )

    def add_arguments(self, parser):
        parser.add_argument("--clear", action="store_true", help="Remove the demo data and stop.")

    def handle(self, *args, clear=False, **options):
        removed = self.clear()
        if clear:
            self.stdout.write(self.style.SUCCESS(f"Removed {removed} demo cards."))
            return

        today = timezone.localdate()
        ages = {}  # card id -> how long ago it was last edited

        with transaction.atomic():
            tags = {name: TagService.create_tag(name, color) for name, color in TAGS.items()}
            # Workspaces list newest first, so create them in reverse to keep Studio on top.
            for ws in reversed(WORKSPACES):
                workspace = Workspace.objects.create(
                    id=demo_id("workspace", ws["title"]), title=ws["title"], color=ws["color"]
                )
                for position, board in enumerate(ws["boards"], start=1):
                    self.create_board(board, today, ages, tags, workspace=workspace, position=position * 1000)

            last = Board.objects.filter(workspace__isnull=True).order_by("position").last()
            start = (last.position if last else 0) + 1000
            for offset, board in enumerate(PERSONAL_BOARDS):
                self.create_board(
                    board, today, ages, tags, board_id=demo_id("board", board["title"]), position=start + offset * 1000
                )

            for spec in NOTES:
                self.create_note(spec, ages, tags)

            self.resolve_links(list(ages))

            # Backdate last-edited times last, after every save has stamped "now".
            now = timezone.now()
            for card_id, age in ages.items():
                Card.objects.filter(id=card_id).update(updated_at=now - age)

        boards = sum(len(ws["boards"]) for ws in WORKSPACES) + len(PERSONAL_BOARDS)
        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(WORKSPACES)} workspaces, {boards} boards, {len(ages) - len(NOTES)} cards "
                f"and {len(NOTES)} notes."
            )
        )

    @staticmethod
    def resolve_links(card_ids):
        """Demo notes and canvases link to other demo cards by title; now that they exist, point the links at their ids."""
        cards = Card.objects.filter(id__in=card_ids)
        by_title = {card.title: str(card.id) for card in cards}

        def walk(node):
            if node.get("type") == "noteLink" and "demoTitle" in node.get("attrs", {}):
                attrs = node["attrs"]
                attrs["cardId"] = by_title.get(attrs.pop("demoTitle"))
            for child in node.get("content") or []:
                walk(child)

        for card in cards.filter(content_markdown__contains='"demoTitle"'):
            note = json.loads(card.content_markdown)
            walk(note)
            CardService.update_card(card.id, content_markdown=json.dumps(note))

        for card in cards.filter(kind=CANVAS):
            canvas = card.canvas
            linked = [node["data"] for node in canvas["nodes"] if "demoTitle" in node.get("data", {})]
            for data in linked:
                data["cardId"] = by_title.get(data.pop("demoTitle"))
            if linked:
                CardService.update_card(card.id, canvas=canvas)

    @staticmethod
    def clear():
        cards = Card.objects.filter(column__board__workspace_id__in=demo_workspace_ids()).count()
        cards += Card.objects.filter(column__board_id__in=demo_board_ids()).count()
        notes = Card.objects.filter(id__in=demo_note_ids())
        cards += notes.count()
        notes.delete()
        Workspace.objects.filter(id__in=demo_workspace_ids()).delete()
        Board.objects.filter(id__in=demo_board_ids()).delete()
        # Demo tags go too, unless you've used them on your own cards.
        Tag.objects.filter(name__in=TAGS, cards__isnull=True).delete()
        return cards

    @staticmethod
    def create_note(spec, ages, tags):
        """A standalone note with a fixed id, so a re-run (or --clear) finds it."""
        note = Card.objects.create(
            id=demo_id("note", spec["title"]), column=None, title=spec["title"], description=spec["description"]
        )
        changes = {}
        if spec["note"]:
            changes["content_markdown"] = json.dumps(spec["note"])
        if spec["pinned"]:
            changes["pinned"] = True
        if spec["tags"]:
            changes["tag_ids"] = [tags[name].id for name in spec["tags"]]
        if changes:
            CardService.update_card(note.id, **changes)
        ages[note.id] = spec["age"]

    @staticmethod
    def create_board(spec, today, ages, tags, *, workspace=None, board_id=None, position):
        board = Board.objects.create(
            id=board_id or uuid.uuid4(),
            title=spec["title"],
            description=spec["description"],
            workspace=workspace,
            position=position,
        )
        for column_title, cards in spec["columns"]:
            column = ColumnService.create_column(board.id, column_title)
            for item in cards:
                card = CardService.create_card(
                    column.id, item["title"], description=item["description"], kind=item["kind"]
                )
                changes = {}
                if item["canvas"]:
                    changes["canvas"] = copy.deepcopy(item["canvas"])
                if item["note"]:
                    changes["content_markdown"] = json.dumps(item["note"])
                if item["due"] is not None:
                    changes["due_date"] = today + timedelta(days=item["due"])
                if item["pinned"]:
                    changes["pinned"] = True
                if item["tags"]:
                    changes["tag_ids"] = [tags[name].id for name in item["tags"]]
                if changes:
                    CardService.update_card(card.id, **changes)
                ages[card.id] = item["age"]
        return board
