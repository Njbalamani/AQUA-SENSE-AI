from rest_framework.routers import DefaultRouter

from ml_models.views import MLModelViewSet

router = DefaultRouter()
router.register("", MLModelViewSet, basename="ml-model")

urlpatterns = router.urls
