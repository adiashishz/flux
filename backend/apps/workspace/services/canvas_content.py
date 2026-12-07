"""Reading canvas cards. A canvas is a whiteboard document stored in `Card.canvas`:

    {"version": 1, "nodes": [...], "edges": [...], "viewport": {"x", "y", "zoom"}}

Nodes are React Flow nodes ({id, type, position, width?, height?, parentId?, data}). Their text lives in
data.label / data.sublabel; a "card" node links to another card through data.cardId. Edges keep their
label in data.label. Any node can link to a card with data.cardId (a "card" node is only that link; a
shape linked to a card keeps its own label). The server only reads text and links from it; the layout
belongs to the frontend.
"""
import json

from rest_framework.exceptions import ValidationError

VERSION = 1
MAX_NODES = 2000
MAX_EDGES = 4000
MAX_BYTES = 1_000_000
CARD_NODE = "card"
TEXT_KEYS = ("label", "sublabel")


def empty_canvas():
    return {"version": VERSION, "nodes": [], "edges": []}


def validate_canvas(value):
    """The canvas if it has the right outline, else a ValidationError. Node contents are not checked
    beyond being objects: the frontend owns them, and text reads skip anything unexpected."""
    if not isinstance(value, dict):
        raise ValidationError("A canvas must be an object.")
    nodes, edges = value.get("nodes"), value.get("edges")
    if not isinstance(nodes, list) or not isinstance(edges, list):
        raise ValidationError("A canvas needs a nodes list and an edges list.")
    if not all(isinstance(item, dict) for item in [*nodes, *edges]):
        raise ValidationError("Every node and edge must be an object.")
    if len(nodes) > MAX_NODES or len(edges) > MAX_EDGES:
        raise ValidationError(f"A canvas can hold at most {MAX_NODES} shapes and {MAX_EDGES} arrows.")
    if len(json.dumps(value, separators=(",", ":"))) > MAX_BYTES:
        raise ValidationError("This canvas is too large to save.")
    return value


def _data(item):
    data = item.get("data") if isinstance(item, dict) else None
    return data if isinstance(data, dict) else {}


def _xy(node):
    position = node.get("position")
    if not isinstance(position, dict):
        return (0, 0)
    x, y = position.get("x"), position.get("y")
    numeric = (int, float)
    return (x if isinstance(x, numeric) else 0, y if isinstance(y, numeric) else 0)


def _reading_order(nodes):
    """Sort key: canvas position, top to bottom then left to right. A node in a frame stores its position
    relative to the frame, so the frame's position is added (frames themselves are never nested)."""
    by_id = {n.get("id"): n for n in nodes}

    def key(node):
        x, y = _xy(node)
        parent = by_id.get(node.get("parentId"))
        if parent is not None:
            px, py = _xy(parent)
            x, y = x + px, y + py
        return (y, x)

    return key


def _texts(item):
    data = _data(item)
    return [" ".join(data[key].split()) for key in TEXT_KEYS if isinstance(data.get(key), str) and data[key].strip()]


def canvas_to_text(canvas):
    """Every label on the canvas, top to bottom then left to right, then the arrow labels.
    Linked cards are left out: their titles belong to those cards."""
    if not isinstance(canvas, dict):
        return ""
    nodes = [n for n in canvas.get("nodes") or [] if isinstance(n, dict)]
    parts = []
    for node in sorted(nodes, key=_reading_order(nodes)):
        if node.get("type") == CARD_NODE:
            continue
        parts.extend(_texts(node))
    for edge in canvas.get("edges") or []:
        parts.extend(_texts(edge))
    return "\n".join(parts)


def canvas_card_ids(canvas):
    """Ids of the cards linked from the canvas (card nodes and linked shapes), in order, without duplicates."""
    if not isinstance(canvas, dict):
        return []
    ids = []
    for node in canvas.get("nodes") or []:
        card_id = _data(node).get("cardId")
        if isinstance(card_id, str) and card_id not in ids:
            ids.append(card_id)
    return ids
