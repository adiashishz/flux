from rest_framework.response import Response
from rest_framework.views import APIView

from apps.workspace.selectors.dashboard_selectors import get_dashboard
from apps.workspace.serializers.dashboard_serializers import DashboardSerializer


class DashboardView(APIView):
    def get(self, request):
        return Response(DashboardSerializer(get_dashboard()).data)
