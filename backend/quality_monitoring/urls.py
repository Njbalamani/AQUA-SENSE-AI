from django.urls import path
from rest_framework.routers import DefaultRouter

from quality_monitoring.views import (
    QualityMeasurementViewSet,
    QualityParametersView,
    QualityThresholdViewSet,
    QualityTrendView,
)

router = DefaultRouter()
router.register("measurements", QualityMeasurementViewSet, basename="quality-measurement")
router.register("thresholds", QualityThresholdViewSet, basename="quality-threshold")

urlpatterns = [
    path("parameters/", QualityParametersView.as_view(), name="quality-parameters"),
    path("trends/", QualityTrendView.as_view(), name="quality-trends"),
]
urlpatterns += router.urls
