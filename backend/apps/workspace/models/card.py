from django.db import models
from apps.core.models import BaseModel


class Card(BaseModel):
    column = models.ForeignKey("workspace.Column", on_delete=models.CASCADE, related_name="cards")
    title = models.CharField(max_length=500)
    description = models.TextField(blank=True, default="")
    content_markdown = models.TextField(blank=True)
    content_preview = models.TextField(blank=True)
    position = models.IntegerField(default=1000)
    due_date = models.DateField(null=True, blank=True)
    # When the card was pinned; orders the sidebar's Pinned list. None means not pinned.
    pinned_at = models.DateTimeField(null=True, blank=True)
    # Counted from the note's checklist items on every content save (see CardService.update_card).
    checklist_done = models.PositiveIntegerField(default=0)
    checklist_total = models.PositiveIntegerField(default=0)
    tags = models.ManyToManyField("workspace.Tag", blank=True, related_name="cards")

    class Meta:
        ordering = ["position"]

    def __str__(self):
        return self.title

    @property
    def pinned(self):
        return self.pinned_at is not None
