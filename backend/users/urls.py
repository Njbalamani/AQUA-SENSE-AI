from django.urls import path
from rest_framework.routers import DefaultRouter

from users.views import MyProfileView, UserDirectoryViewSet

router = DefaultRouter()
router.register("directory", UserDirectoryViewSet, basename="user-directory")

urlpatterns = [
    path("profile/", MyProfileView.as_view(), name="my-profile"),
]
urlpatterns += router.urls
