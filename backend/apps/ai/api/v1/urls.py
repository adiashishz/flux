from django.urls import path

from .chat import ChatView
from .check import ProviderCheckView
from .connector import ConnectorView
from .diagrams import DiagramCreateView
from .plans import PlanCreateView, RunDetailView
from .search import SemanticSearchView
from .status import StatusView

urlpatterns = [
    path("search/", SemanticSearchView.as_view(), name="ai-search"),
    path("status/", StatusView.as_view(), name="ai-status"),
    path("check/", ProviderCheckView.as_view(), name="ai-check"),
    path("chat/", ChatView.as_view(), name="ai-chat"),
    path("connector/", ConnectorView.as_view(), name="ai-connector"),
    path("plans/", PlanCreateView.as_view(), name="ai-plan-create"),
    path("diagrams/", DiagramCreateView.as_view(), name="ai-diagram-create"),
    path("runs/<uuid:pk>/", RunDetailView.as_view(), name="ai-run-detail"),
]
