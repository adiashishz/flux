from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.ai.mcp_server import claude_code_command


class Command(BaseCommand):
    help = "Print the command that connects Claude Code to the desktop app's MCP server (desktop app only)."

    def handle(self, *args, **options):
        key = getattr(settings, "MCP_KEY", "")
        if not key:
            raise CommandError("The MCP connector is part of the desktop app: run this through desktop_main.py manage.")
        self.stdout.write(claude_code_command(settings.DESKTOP_PORT, key))
