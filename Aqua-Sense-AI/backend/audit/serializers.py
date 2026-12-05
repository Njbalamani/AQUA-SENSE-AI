from rest_framework import serializers

from audit.models import ActivityLog


class ActivityLogSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    role = serializers.CharField(source="user.role", read_only=True)

    class Meta:
        model = ActivityLog
        fields = (
            "id",
            "user",
            "username",
            "role",
            "action",
            "entity_type",
            "entity_id",
            "description",
            "ip_address",
            "metadata",
            "created_at",
        )
        read_only_fields = fields
