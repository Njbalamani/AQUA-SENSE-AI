from rest_framework.routers import DefaultRouter

from consumption.views import ConsumerViewSet, ConsumptionRecordViewSet

router = DefaultRouter()
router.register("consumers", ConsumerViewSet, basename="consumer")
router.register("records", ConsumptionRecordViewSet, basename="consumption-record")

urlpatterns = router.urls
