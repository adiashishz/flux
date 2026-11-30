from rest_framework.response import Response
from rest_framework.views import APIView

from apps.workspace.selectors.home_selectors import get_home
from apps.workspace.serializers.home_serializers import HomeSerializer


class HomeView(APIView):
    def get(self, request):
        return Response(HomeSerializer(get_home()).data)
