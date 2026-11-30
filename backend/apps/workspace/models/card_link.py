from django.db import models


class CardLink(models.Model):
    """One note linking to another card with [[ … ]]. Rebuilt from the note every time it is saved."""

    source = models.ForeignKey("workspace.Card", on_delete=models.CASCADE, related_name="links_out")
    target = models.ForeignKey("workspace.Card", on_delete=models.CASCADE, related_name="links_in")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["source", "target"], name="card_link_unique")]

    def __str__(self):
        return f"{self.source_id} → {self.target_id}"
