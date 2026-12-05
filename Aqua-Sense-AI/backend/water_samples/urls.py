from rest_framework.routers import DefaultRouter

from water_samples.views import WaterSampleViewSet

router = DefaultRouter()
router.register("", WaterSampleViewSet, basename="water-sample")

urlpatterns = router.urls
