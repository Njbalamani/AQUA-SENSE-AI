from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import (
    IsAdminAnalystOrReadOnly,
    IsAdministrator,
    user_has_role,
    ADMIN_ROLES,
    ANALYST_ROLES,
)
from core.services import log_activity
from water_sources.models import SourceStatusHistory, WaterSource
from water_sources.serializers import SourceStatusHistorySerializer, WaterSourceSerializer


class WaterSourceViewSet(viewsets.ModelViewSet):
    queryset = WaterSource.objects.select_related("created_by").all()
    serializer_class = WaterSourceSerializer
    search_fields = ("name", "code", "region", "address", "treatment_method")
    ordering_fields = ("name", "code", "created_at", "capacity_m3", "source_type")

    def get_permissions(self):
        if self.action in {"list", "retrieve", "status_history"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsAdminAnalystOrReadOnly()]

    def get_queryset(self):
        queryset = super().get_queryset()
        source_type = self.request.query_params.get("source_type")
        status_value = self.request.query_params.get("status")
        region = self.request.query_params.get("region")
        if source_type:
            queryset = queryset.filter(source_type=source_type)
        if status_value:
            queryset = queryset.filter(status=status_value)
        if region:
            queryset = queryset.filter(region__icontains=region)
        return queryset

    def perform_create(self, serializer):
        source = serializer.save(created_by=self.request.user)
        SourceStatusHistory.objects.create(
            source=source, status=source.status, changed_by=self.request.user,
            notes="Initial registration.",
        )
        log_activity(
            user=self.request.user, action="CREATE", entity_type="WaterSource",
            entity_id=source.id, request=self.request, description=f"Registered source {source.code}.",
        )

    def perform_update(self, serializer):
        old_status = serializer.instance.status
        source = serializer.save()
        if old_status != source.status:
            SourceStatusHistory.objects.create(
                source=source, status=source.status, changed_by=self.request.user,
                notes="Status updated via API.",
            )
        log_activity(
            user=self.request.user, action="UPDATE", entity_type="WaterSource",
            entity_id=source.id, request=self.request, description=f"Updated source {source.code}.",
        )

    def perform_destroy(self, instance):
        log_activity(
            user=self.request.user, action="DELETE", entity_type="WaterSource",
            entity_id=instance.id, request=self.request,
            description=f"Deleted source {instance.code}.",
        )
        instance.delete()

    @action(detail=True, methods=["get"])
    def status_history(self, request, pk=None):
        source = self.get_object()
        history = source.status_history.select_related("changed_by").all()
        return Response(SourceStatusHistorySerializer(history, many=True).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def set_status(self, request, pk=None):
        if not user_has_role(request.user, ADMIN_ROLES | ANALYST_ROLES):
            return Response(
                {"detail": "Only administrators and analysts can change source status."},
                status=status.HTTP_403_FORBIDDEN,
            )
        source = self.get_object()
        new_status = request.data.get("status")
        valid = dict(WaterSource.Status.choices)
        if new_status not in valid:
            return Response(
                {"status": f"Invalid status. Choose from {list(valid)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        source.status = new_status
        source.save(update_fields=["status", "updated_at"])
        entry = SourceStatusHistory.objects.create(
            source=source, status=new_status, changed_by=request.user,
            notes=request.data.get("notes", ""),
        )
        log_activity(
            user=request.user, action="UPDATE", entity_type="WaterSource",
            entity_id=source.id, request=request,
            description=f"Source status set to {new_status}.",
        )
        return Response(SourceStatusHistorySerializer(entry).data)
