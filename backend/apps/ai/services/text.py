from apps.workspace.services.canvas_content import canvas_to_text
from apps.workspace.services.note_content import tiptap_to_text

MAX_CHARS = 4000

__all__ = ["build_card_text", "tiptap_to_text"]


def build_card_text(card):
    sections = [card.title, card.description, tiptap_to_text(card.content_markdown), canvas_to_text(card.canvas)]
    return "\n".join(section for section in sections if section)[:MAX_CHARS]
