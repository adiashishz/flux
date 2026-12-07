from django.conf import settings
from django.urls import include, path, re_path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.core.views import HealthView, spa_index

urlpatterns = [
    path("api/v1/health/", HealthView.as_view(), name="health"),
    path("api/v1/ai/", include("apps.ai.api.v1.urls")),
    path("api/v1/", include("apps.workspace.api.v1.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
]

if settings.FRONTEND_DIR:
    # The desktop app serves the frontend itself; whitenoise has already answered for real files.
    urlpatterns.append(re_path(r"^(?!api/)(?P<path>.*)$", spa_index, name="spa"))
