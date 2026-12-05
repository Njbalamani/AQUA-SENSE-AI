from rest_framework.routers import DefaultRouter

from contamination_risk.views import ContaminationRiskViewSet

router = DefaultRouter()
router.register("", ContaminationRiskViewSet, basename="contamination-risk")

urlpatterns = router.urls
