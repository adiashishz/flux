from django.conf import settings
from rest_framework import serializers
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.ai.mcp_server import PATH, claude_code_command
from apps.ai.services import connector_state
from apps.ai.tools import CONNECTOR_TOOLS

OFF = {"enabled": False, "on": False, "url": None, "command": None, "tools": [], "last_used_at": None, "last_tool": None}


class ConnectorSwitchSerializer(serializers.Serializer):
    on = serializers.BooleanField()


def _desktop_key():
    key = getattr(settings, "MCP_KEY", "")
    return key if key and settings.DESKTOP_TOKEN else ""


def _payload(key):
    return {
        "enabled": True,
        **connector_state.read(),
        "url": f"http://127.0.0.1:{settings.DESKTOP_PORT}{PATH}",
        "command": claude_code_command(settings.DESKTOP_PORT, key),
        "tools": [
            {"name": tool.name, "description": tool.description, "read_only": tool.read_only} for tool in CONNECTOR_TOOLS
        ],
    }


class ConnectorView(APIView):
    """GET /ai/connector/ — Settings → Connectors: how to connect Claude Code to the MCP server, whether it's
    switched on and when it was last used. PATCH {"on": bool} switches it.

    Desktop app only, where every request carries the per-launch token, so only the app's own window
    can read the key. Elsewhere (Docker, dev) there's no connector and no key."""

    def get(self, request):
        key = _desktop_key()
        return Response(_payload(key) if key else OFF)

    def patch(self, request):
        key = _desktop_key()
        if not key:
            raise NotFound("The connector is part of the desktop app.")
        serializer = ConnectorSwitchSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        connector_state.set_on(serializer.validated_data["on"])
        return Response(_payload(key))
