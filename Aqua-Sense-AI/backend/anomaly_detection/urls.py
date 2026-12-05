from rest_framework.routers import DefaultRouter

from anomaly_detection.views import ConsumptionAnomalyViewSet

router = DefaultRouter()
router.register("", ConsumptionAnomalyViewSet, basename="consumption-anomaly")

urlpatterns = router.urls
