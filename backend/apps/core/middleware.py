import hmac

from django.conf import settings
from django.http import HttpResponseForbidden

HEADER = "HTTP_X_FLUX_TOKEN"


class DesktopTokenMiddleware:
    """Desktop app only: the backend listens on 127.0.0.1, where any local program or web page could reach it.
    The Electron shell adds the per-launch token to every request it makes; anything else is turned away."""

    def __init__(self, get_response):
        self.get_response = get_response
        self.token = settings.DESKTOP_TOKEN.encode()

    def __call__(self, request):
        if self.token and not hmac.compare_digest(request.META.get(HEADER, "").encode(), self.token):
            return HttpResponseForbidden("Flux only answers its own window.")
        return self.get_response(request)
