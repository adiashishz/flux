import uuid

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from apps.workspace.constants import CANVAS, CARD_KIND_CHOICES, NOTE
from apps.workspace.models import Card, CardLink, Column, Tag
from apps.workspace.services.canvas_content import canvas_card_ids, canvas_to_text, empty_canvas, validate_canvas
from apps.workspace.services.note_content import PREVIEW_LENGTH, checklist_counts, linked_card_ids, preview_text


class CardService:
    POSITION_STEP = 1000
    REBALANCE_THRESHOLD = 10
    UPDATABLE_FIELDS = (
        "title", "description", "content_markdown", "canvas", "position", "due_date", "pinned", "tag_ids",
    )
    # Fields whose change rebuilds the preview and the links.
    CONTENT_FIELDS = {"content_markdown", "canvas"}

    @staticmethod
    @transaction.atomic
    def create_card(column_id, title, description="", kind=NOTE):
        if kind not in dict(CARD_KIND_CHOICES):
            raise ValidationError({"kind": "Unknown card kind."})
        try:
            column = Column.objects.select_for_update().get(id=column_id)
        except Column.DoesNotExist:
            raise ValidationError({"column_id": "Column not found."})

        last = Card.objects.filter(column=column).order_by("position").last()
        position = (last.position + CardService.POSITION_STEP) if last else CardService.POSITION_STEP

        return Card.objects.create(
            column=column,
            title=title,
            description=description,
            position=position,
            kind=kind,
            canvas=empty_canvas() if kind == CANVAS else None,
        )

    @staticmethod
    def create_note(title, description=""):
        """A standalone note: a note card on no board."""
        return Card.objects.create(column=None, title=title, description=description, kind=NOTE)

    @staticmethod
    @transaction.atomic
    def update_card(card_id, **fields):
        try:
            card = Card.objects.select_for_update().get(id=card_id)
        except Card.DoesNotExist:
            raise ValidationError({"card_id": "Card not found."})

        unknown = set(fields) - set(CardService.UPDATABLE_FIELDS)
        if unknown:
            raise ValidationError({field: "This field cannot be updated." for field in unknown})

        if "canvas" in fields:
            if card.kind != CANVAS:
                raise ValidationError({"canvas": "Only canvas cards have a canvas."})
            validate_canvas(fields["canvas"])

        update_fields = []
        if "tag_ids" in fields:
            tag_ids = [str(t.id) if hasattr(t, "id") else str(t) for t in fields.pop("tag_ids")]
            tags = list(Tag.objects.filter(id__in=tag_ids))
            if len(tags) != len(set(tag_ids)):
                raise ValidationError({"tag_ids": "One or more tags don't exist."})
            card.tags.set(tags)

        if "pinned" in fields:
            pinned = bool(fields.pop("pinned"))
            if pinned and card.pinned_at is None:
                card.pinned_at = timezone.now()
            elif not pinned:
                card.pinned_at = None
            update_fields.append("pinned_at")

        for name, value in fields.items():
            setattr(card, name, value)
        update_fields.extend(fields)

        if "content_markdown" in fields:
            # The note is TipTap JSON: its checklist feeds the card's n/m.
            card.checklist_done, card.checklist_total = checklist_counts(card.content_markdown)
            update_fields += ["checklist_done", "checklist_total"]

        content_changed = bool(CardService.CONTENT_FIELDS & set(fields))
        if content_changed:
            card.content_preview = CardService._preview(card)
            update_fields.append("content_preview")

        card.save(update_fields=[*update_fields, "updated_at"])
        if content_changed:
            CardService._sync_links(card)
        return card

    @staticmethod
    def _preview(card):
        """The note's words on one line; a canvas with an empty note shows its labels instead."""
        preview = preview_text(card.content_markdown)
        if not preview and card.kind == CANVAS:
            preview = " · ".join(canvas_to_text(card.canvas).splitlines())[:PREVIEW_LENGTH]
        return preview

    @staticmethod
    def _sync_links(card):
        """Make CardLink rows match the links in the note and on the canvas (unknown ids and self-links are ignored)."""
        wanted = set()
        for card_id in [*linked_card_ids(card.content_markdown), *canvas_card_ids(card.canvas)]:
            try:
                wanted.add(uuid.UUID(card_id))
            except ValueError:
                continue
        wanted.discard(card.id)
        wanted = set(Card.objects.filter(id__in=wanted).values_list("id", flat=True))
        current = set(CardLink.objects.filter(source=card).values_list("target_id", flat=True))
        CardLink.objects.filter(source=card, target_id__in=current - wanted).delete()
        CardLink.objects.bulk_create([CardLink(source=card, target_id=t) for t in wanted - current])

    @staticmethod
    @transaction.atomic
    def delete_card(card_id):
        try:
            card = Card.objects.select_for_update().get(id=card_id)
        except Card.DoesNotExist:
            raise ValidationError({"card_id": "Card not found."})
        card.delete()

    @staticmethod
    @transaction.atomic
    def move_card(card_id, source_column_id, dest_column_id, dest_index):
        try:
            card = Card.objects.select_for_update().get(id=card_id)
        except Card.DoesNotExist:
            raise ValidationError({"card_id": "Card not found."})

        if card.column_id is None:
            raise ValidationError({"card_id": "A standalone note can't be moved to a board."})
        if str(card.column_id) != str(source_column_id):
            raise ValidationError({"source_column_id": "Card does not belong to source column."})

        try:
            dest_column = Column.objects.get(id=dest_column_id)
        except Column.DoesNotExist:
            raise ValidationError({"destination_column_id": "Destination column not found."})

        dest_cards = list(
            Card.objects.filter(column=dest_column)
            .exclude(id=card_id)
            .order_by("position")
            .values_list("id", "position")
        )

        position = CardService._calculate_position(dest_cards, dest_index)

        card.column = dest_column
        card.position = position
        card.save(update_fields=["column", "position", "updated_at"])

        if CardService._needs_rebalance(dest_column.id, card.id):
            CardService.rebalance_column(dest_column.id)
            card.refresh_from_db()

        return card

    @staticmethod
    def _calculate_position(ordered_cards, dest_index):
        step = CardService.POSITION_STEP

        if not ordered_cards:
            return step

        if dest_index <= 0:
            first_pos = ordered_cards[0][1]
            new_pos = first_pos // 2
            return new_pos if new_pos > 0 else 1

        if dest_index >= len(ordered_cards):
            last_pos = ordered_cards[-1][1]
            return last_pos + step

        before_pos = ordered_cards[dest_index - 1][1]
        after_pos = ordered_cards[dest_index][1]
        return (before_pos + after_pos) // 2

    @staticmethod
    def _needs_rebalance(column_id, moved_card_id):
        cards = list(
            Card.objects.filter(column_id=column_id)
            .order_by("position")
            .values_list("position", flat=True)
        )
        for i in range(1, len(cards)):
            if cards[i] - cards[i - 1] < CardService.REBALANCE_THRESHOLD:
                return True
        return False

    @staticmethod
    @transaction.atomic
    def rebalance_column(column_id):
        cards = list(
            Card.objects.filter(column_id=column_id)
            .order_by("position")
            .only("id", "position")
        )
        for i, card in enumerate(cards):
            card.position = (i + 1) * CardService.POSITION_STEP

        Card.objects.bulk_update(cards, ["position"])
