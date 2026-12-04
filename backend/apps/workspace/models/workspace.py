from django.db import models
from apps.core.models import BaseModel
from apps.workspace.constants import COLOR_CHOICES


class Workspace(BaseModel):
    title = models.CharField(max_length=255)
    # Tile colour in the sidebar and dialogs; same palette as tags.
    color = models.CharField(max_length=10, choices=COLOR_CHOICES, default="blue")

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title
