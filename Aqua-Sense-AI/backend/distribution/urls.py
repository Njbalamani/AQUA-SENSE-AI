from rest_framework.routers import DefaultRouter

from distribution.views import (
    DistributionRecordViewSet,
    DistributionZoneViewSet,
    SupplyInterruptionViewSet,
    SupplyScheduleViewSet,
)

router = DefaultRouter()
router.register("zones", DistributionZoneViewSet, basename="distribution-zone")
router.register("schedules", SupplyScheduleViewSet, basename="supply-schedule")
router.register("records", DistributionRecordViewSet, basename="distribution-record")
router.register("interruptions", SupplyInterruptionViewSet, basename="supply-interruption")

urlpatterns = router.urls
