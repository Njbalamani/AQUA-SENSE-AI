from rest_framework import serializers

from accounts.serializers import AdminUserSerializer, UserSerializer
from users.models import Profile


class ProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = Profile
        fields = (
            "id",
            "user",
            "job_title",
            "department",
            "bio",
            "avatar_url",
            "timezone",
            "notify_email",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "user", "created_at", "updated_at")


__all__ = ["ProfileSerializer", "AdminUserSerializer", "UserSerializer"]
