from django.conf import settings
from django.http import Http404, HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

VERSION = "0.1.2"  # keep in step with desktop/package.json


class HealthView(APIView):
    """The desktop shell waits for this before it opens the window."""

    def get(self, request):
        return Response({"ok": True, "version": VERSION})


def spa_index(request, path=""):
    """Client side routes (/boards/…, /workspaces/…) all load the frontend's index.html."""
    index = settings.FRONTEND_DIR / "index.html" if settings.FRONTEND_DIR else None
    if index is None or not index.exists():
        raise Http404("The frontend isn't built.")
    response = HttpResponse(index.read_bytes(), content_type="text/html; charset=utf-8")
    response["Cache-Control"] = "no-cache"
    return response
