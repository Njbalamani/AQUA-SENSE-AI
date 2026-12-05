from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)


def health(_request):
    return JsonResponse({"status": "ok", "service": "aquasense-ai", "version": "1.0.0"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health, name="health"),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    path("api/auth/", include("accounts.urls")),
    path("api/users/", include("users.urls")),
    path("api/sources/", include("water_sources.urls")),
    path("api/samples/", include("water_samples.urls")),
    path("api/quality/", include("quality_monitoring.urls")),
    path("api/quality-predictions/", include("quality_prediction.urls")),
    path("api/risk/", include("contamination_risk.urls")),
    path("api/consumption/", include("consumption.urls")),
    path("api/anomalies/", include("anomaly_detection.urls")),
    path("api/reservoirs/", include("reservoirs.urls")),
    path("api/distribution/", include("distribution.urls")),
    path("api/forecasting/", include("forecasting.urls")),
    path("api/notifications/", include("notifications.urls")),
    path("api/analytics/", include("analytics.urls")),
    path("api/ml-models/", include("ml_models.urls")),
    path("api/audit/", include("audit.urls")),
]
