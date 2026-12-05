from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import IsAdministrator, IsOperationsOrReadOnly
from core.services import log_activity
from distribution.models import (
    DistributionRecord,
    DistributionZone,
    SupplyInterruption,
    SupplySchedule,
)
from distribution.serializers import (
    DistributionRecordSerializer,
    DistributionZoneSerializer,
    SupplyInterruptionSerializer,
    SupplyScheduleSerializer,
)
from notifications.services import notify


class DistributionZoneViewSet(viewsets.ModelViewSet):
    queryset = DistributionZone.objects.select_related("source").all()
    serializer_class = DistributionZoneSerializer
    search_fields = ("name", "code", "region")
    ordering_fields = ("name", "code", "population_served", "created_at")

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsOperationsOrReadOnly()]

    def perform_create(self, serializer):
        zone = serializer.save()
        log_activity(
            user=self.request.user, action="CREATE", entity_type="DistributionZone",
            entity_id=zone.id, request=self.request, description=f"Created zone {zone.code}.",
        )


class SupplyScheduleViewSet(viewsets.ModelViewSet):
    queryset = SupplySchedule.objects.select_related("zone").all()
    serializer_class = SupplyScheduleSerializer

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsOperationsOrReadOnly()]

    def get_queryset(self):
        queryset = super().get_queryset()
        zone = self.request.query_params.get("zone")
        if zone:
            queryset = queryset.filter(zone_id=zone)
        return queryset


class DistributionRecordViewSet(viewsets.ModelViewSet):
    queryset = DistributionRecord.objects.select_related("zone", "source").all()
    serializer_class = DistributionRecordSerializer
    ordering_fields = ("record_date", "supplied_m3", "allocated_m3")

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsOperationsOrReadOnly()]

    def get_queryset(self):
        queryset = super().get_queryset()
        zone = self.request.query_params.get("zone")
        source = self.request.query_params.get("source")
        if zone:
            queryset = queryset.filter(zone_id=zone)
        if source:
            queryset = queryset.filter(source_id=source)
        date_from = self.request.query_params.get("from")
        date_to = self.request.query_params.get("to")
        if date_from:
            queryset = queryset.filter(record_date__gte=date_from)
        if date_to:
            queryset = queryset.filter(record_date__lte=date_to)
        return queryset

    def perform_create(self, serializer):
        record = serializer.save(created_by=self.request.user)
        log_activity(
            user=self.request.user, action="CREATE", entity_type="DistributionRecord",
            entity_id=record.id, request=self.request,
            description=f"Distribution record for {record.zone.code}.",
        )


class SupplyInterruptionViewSet(viewsets.ModelViewSet):
    queryset = SupplyInterruption.objects.select_related("zone").all()
    serializer_class = SupplyInterruptionSerializer
    ordering_fields = ("start_time", "severity", "status")

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsOperationsOrReadOnly()]

    def get_queryset(self):
        queryset = super().get_queryset()
        zone = self.request.query_params.get("zone")
        status_value = self.request.query_params.get("status")
        if zone:
            queryset = queryset.filter(zone_id=zone)
        if status_value:
            queryset = queryset.filter(status=status_value)
        return queryset

    def perform_create(self, serializer):
        interruption = serializer.save()
        notify(
            title=f"Supply interruption: {interruption.zone.name}",
            message=(
                f"{interruption.zone.name} has a {interruption.severity.lower()} severity "
                f"supply interruption starting {interruption.start_time:%Y-%m-%d %H:%M}. "
                f"Reason: {interruption.reason}"
            ),
            notification_type="DISTRIBUTION",
            severity=interruption.severity,
            related_app="distribution",
            related_object_id=str(interruption.id),
            metadata={"zone_id": interruption.zone_id},
        )
        log_activity(
            user=self.request.user, action="CREATE", entity_type="SupplyInterruption",
            entity_id=interruption.id, request=self.request,
            description=f"Interruption recorded for {interruption.zone.code}.",
        )

    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        interruption = self.get_object()
        interruption.status = SupplyInterruption.Status.RESOLVED
        interruption.end_time = request.data.get("end_time") or timezone.now()
        interruption.notes = request.data.get("notes", interruption.notes)
        interruption.save()
        log_activity(
            user=request.user, action="UPDATE", entity_type="SupplyInterruption",
            entity_id=interruption.id, request=request,
            description=f"Interruption for {interruption.zone.code} resolved.",
        )
        return Response(self.get_serializer(interruption).data)
