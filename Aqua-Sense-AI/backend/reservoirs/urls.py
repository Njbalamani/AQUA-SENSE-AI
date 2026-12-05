from rest_framework.routers import DefaultRouter

from reservoirs.views import ReservoirLevelRecordViewSet, ReservoirViewSet

router = DefaultRouter()
router.register("levels", ReservoirLevelRecordViewSet, basename="reservoir-level")
router.register("", ReservoirViewSet, basename="reservoir")

urlpatterns = router.urls
