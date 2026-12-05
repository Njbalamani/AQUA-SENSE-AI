from rest_framework import serializers

from notifications.models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = (
            "id",
            "notification_type",
            "title",
            "message",
            "severity",
            "channel",
            "is_read",
            "related_app",
            "related_object_id",
            "metadata",
            "email_sent",
            "read_at",
            "created_at",
        )
        read_only_fields = fields


class BroadcastSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    message = serializers.CharField()
    notification_type = serializers.ChoiceField(choices=Notification.Type.choices)
    severity = serializers.ChoiceField(
        choices=Notification.Severity.choices, default=Notification.Severity.INFO
    )
    channel = serializers.ChoiceField(
        choices=Notification.Channel.choices, default=Notification.Channel.IN_APP
    )
