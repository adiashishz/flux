from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.workspace.models import Tag

NAME_MAX = 40


def _clean_name(name):
    name = " ".join(str(name or "").split())
    if not name:
        raise ValidationError({"name": "A tag needs a name."})
    if len(name) > NAME_MAX:
        raise ValidationError({"name": f"Keep tag names under {NAME_MAX} characters."})
    return name


class TagService:
    @staticmethod
    def next_color():
        """Colours go round in a fixed order, so neighbouring new tags look different."""
        return Tag.COLORS[Tag.objects.count() % len(Tag.COLORS)]

    @staticmethod
    @transaction.atomic
    def create_tag(name, color=None):
        """Returns the existing tag when the name matches one, ignoring case."""
        name = _clean_name(name)
        existing = Tag.objects.filter(name__iexact=name).first()
        if existing:
            return existing
        if color is not None and color not in Tag.COLORS:
            raise ValidationError({"color": f"Choose one of: {', '.join(Tag.COLORS)}."})
        return Tag.objects.create(name=name, color=color or TagService.next_color())

    @staticmethod
    @transaction.atomic
    def update_tag(tag_id, name=None, color=None):
        try:
            tag = Tag.objects.select_for_update().get(id=tag_id)
        except Tag.DoesNotExist:
            raise ValidationError({"tag_id": "Tag not found."})
        if name is not None:
            name = _clean_name(name)
            if Tag.objects.filter(name__iexact=name).exclude(id=tag.id).exists():
                raise ValidationError({"name": "A tag with that name already exists."})
            tag.name = name
        if color is not None:
            if color not in Tag.COLORS:
                raise ValidationError({"color": f"Choose one of: {', '.join(Tag.COLORS)}."})
            tag.color = color
        tag.save()
        return tag

    @staticmethod
    def delete_tag(tag_id):
        deleted, _ = Tag.objects.filter(id=tag_id).delete()
        if not deleted:
            raise ValidationError({"tag_id": "Tag not found."})

    @staticmethod
    def get_or_create_by_names(names):
        """Tags for these names, creating any that don't exist yet (order kept, duplicates dropped)."""
        tags, seen = [], set()
        for name in names:
            tag = TagService.create_tag(name)
            if tag.id not in seen:
                seen.add(tag.id)
                tags.append(tag)
        return tags
