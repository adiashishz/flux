from django.db import models
from django.db.models.functions import Lower

from apps.core.models import BaseModel


class Tag(BaseModel):
    """A label shared across every board. Names are unique ignoring case."""

    COLORS = ("blue", "purple", "green", "amber", "red", "gray")
    COLOR_CHOICES = [(c, c) for c in COLORS]

    name = models.CharField(max_length=40)
    color = models.CharField(max_length=10, choices=COLOR_CHOICES, default="blue")

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(Lower("name"), name="tag_name_unique_ci")]

    def __str__(self):
        return self.name
