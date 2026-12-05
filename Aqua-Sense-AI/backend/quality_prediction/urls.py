from rest_framework.routers import DefaultRouter

from quality_prediction.views import QualityPredictionViewSet

router = DefaultRouter()
router.register("", QualityPredictionViewSet, basename="quality-prediction")

urlpatterns = router.urls
