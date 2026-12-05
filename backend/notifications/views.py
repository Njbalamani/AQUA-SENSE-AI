from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import ADMIN_ROLES, user_has_role
from core.services import log_activity
from notifications.models import Notification
from notifications.serializers import BroadcastSerializer, NotificationSerializer
from notifications.services import notify


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    ordering_fields = ("created_at", "severity", "is_read")

    def get_queryset(self):
        user = self.request.user
        queryset = Notification.objects.filter(Q(user=user) | Q(user__isnull=True))
        type_filter = self.request.query_params.get("notification_type")
        severity = self.request.query_params.get("severity")
        is_read = self.request.query_params.get("is_read")
        if type_filter:
            queryset = queryset.filter(notification_type=type_filter)
        if severity:
            queryset = queryset.filter(severity=severity)
        if is_read is not None:
            queryset = queryset.filter(is_read=is_read.lower() == "true")
        return queryset

    @action(detail=True, methods=["post"])
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        notification.is_read = True
        notification.read_at = timezone.now()
        notification.save(update_fields=["is_read", "read_at", "updated_at"])
        return Response(self.get_serializer(notification).data)

    @action(detail=False, methods=["post"])
    def mark_all_read(self, request):
        updated = self.get_queryset().filter(is_read=False).update(
            is_read=True, read_at=timezone.now()
        )
        return Response({"updated": updated})

    @action(detail=False, methods=["get"])
    def unread_count(self, request):
        count = self.get_queryset().filter(is_read=False).count()
        return Response({"unread": count})

    @action(detail=False, methods=["post"])
    def broadcast(self, request):
        if not user_has_role(request.user, ADMIN_ROLES):
            return Response(
                {"detail": "Only administrators can broadcast notifications."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = BroadcastSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        notify(
            title=data["title"],
            message=data["message"],
            notification_type=data["notification_type"],
            severity=data["severity"],
            channel=data["channel"],
        )
        recipient_count = get_user_model().objects.filter(is_active=True).count()
        log_activity(
            user=request.user, action="ALERT", entity_type="Notification",
            request=request, description="Broadcast notification sent.",
            metadata={"title": data["title"]},
        )
        return Response(
            {"detail": "Broadcast sent.", "recipients": recipient_count},
            status=status.HTTP_201_CREATED,
        )
