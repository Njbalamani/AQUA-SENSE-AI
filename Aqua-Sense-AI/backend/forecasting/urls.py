from rest_framework.routers import DefaultRouter

from forecasting.views import DemandForecastViewSet

router = DefaultRouter()
router.register("", DemandForecastViewSet, basename="demand-forecast")

urlpatterns = router.urls
