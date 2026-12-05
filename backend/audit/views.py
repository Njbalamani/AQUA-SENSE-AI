from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from audit.models import ActivityLog
from audit.serializers import ActivityLogSerializer
from core.permissions import ADMIN_ROLES, user_has_role


class ActivityLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ActivityLogSerializer
    permission_classes = [IsAuthenticated]
    ordering_fields = ("created_at", "action", "entity_type")

    def get_queryset(self):
        user = self.request.user
        queryset = ActivityLog.objects.select_related("user").all()
        if not user_has_role(user, ADMIN_ROLES):
            queryset = queryset.filter(user=user)
        else:
            user_id = self.request.query_params.get("user")
            if user_id:
                queryset = queryset.filter(user_id=user_id)
        action_filter = self.request.query_params.get("action")
        entity_type = self.request.query_params.get("entity_type")
        date_from = self.request.query_params.get("from")
        date_to = self.request.query_params.get("to")
        if action_filter:
            queryset = queryset.filter(action=action_filter)
        if entity_type:
            queryset = queryset.filter(entity_type=entity_type)
        if date_from:
            queryset = queryset.filter(created_at__date__gte=date_from)
        if date_to:
            queryset = queryset.filter(created_at__date__lte=date_to)
        return queryset

    @action(detail=False, methods=["get"])
    def me(self, request):
        queryset = ActivityLog.objects.filter(user=request.user).select_related("user")[:200]
        return Response(self.get_serializer(queryset, many=True).data)
