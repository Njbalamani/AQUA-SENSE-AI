from rest_framework.routers import DefaultRouter

from water_sources.views import WaterSourceViewSet

router = DefaultRouter()
router.register("", WaterSourceViewSet, basename="water-source")

urlpatterns = router.urls
