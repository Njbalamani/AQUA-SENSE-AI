from django.contrib.auth import get_user_model
from rest_framework import generics, viewsets
from rest_framework.permissions import IsAuthenticated

from core.permissions import IsAdministrator
from users.models import Profile
from users.serializers import AdminUserSerializer, ProfileSerializer

User = get_user_model()


class UserDirectoryViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().order_by("username")
    serializer_class = AdminUserSerializer
    permission_classes = [IsAdministrator]
    search_fields = ("username", "email", "first_name", "last_name", "organization")
    ordering_fields = ("username", "date_joined", "role", "is_active")


class MyProfileView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ProfileSerializer

    def get_object(self):
        profile, _ = Profile.objects.get_or_create(user=self.request.user)
        return profile
