from decimal import Decimal

from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import IsAdministrator, IsOperationsOrReadOnly
from core.services import log_activity
from notifications.services import notify
from reservoirs.models import Reservoir, ReservoirLevelRecord
from reservoirs.serializers import (
    ReservoirLevelRecordSerializer,
    ReservoirSerializer,
)


class ReservoirViewSet(viewsets.ModelViewSet):
    queryset = Reservoir.objects.select_related("source").all()
    serializer_class = ReservoirSerializer
    search_fields = ("name", "code", "source__name")
    ordering_fields = ("name", "capacity_m3", "current_level_m", "created_at")

    def get_permissions(self):
        if self.action in {"list", "retrieve", "levels"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsOperationsOrReadOnly()]

    def get_queryset(self):
        queryset = super().get_queryset()
        status_value = self.request.query_params.get("status")
        source = self.request.query_params.get("source")
        if status_value:
            queryset = queryset.filter(status=status_value)
        if source:
            queryset = queryset.filter(source_id=source)
        return queryset

    def perform_create(self, serializer):
        reservoir = serializer.save(created_by=self.request.user)
        log_activity(
            user=self.request.user, action="CREATE", entity_type="Reservoir",
            entity_id=reservoir.id, request=self.request,
            description=f"Registered reservoir {reservoir.code}.",
        )

    @action(detail=True, methods=["get"])
    def levels(self, request, pk=None):
        reservoir = self.get_object()
        queryset = reservoir.level_records.all()[:200]
        return Response(ReservoirLevelRecordSerializer(queryset, many=True).data)


class ReservoirLevelRecordViewSet(viewsets.ModelViewSet):
    queryset = ReservoirLevelRecord.objects.select_related("reservoir").all()
    serializer_class = ReservoirLevelRecordSerializer
    ordering_fields = ("recorded_at", "storage_m3", "level_m")

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsOperationsOrReadOnly()]

    def get_queryset(self):
        queryset = super().get_queryset()
        reservoir = self.request.query_params.get("reservoir")
        simulated = self.request.query_params.get("is_simulated")
        if reservoir:
            queryset = queryset.filter(reservoir_id=reservoir)
        if simulated is not None:
            queryset = queryset.filter(is_simulated=simulated.lower() == "true")
        return queryset

    def perform_create(self, serializer):
        record = serializer.save(recorded_by=self.request.user)
        reservoir = record.reservoir
        reservoir.current_level_m = record.level_m
        reservoir.save(update_fields=["current_level_m", "updated_at"])

        if reservoir.capacity_m3:
            utilization = Decimal(record.storage_m3) / Decimal(reservoir.capacity_m3) * Decimal(100)
            threshold = Decimal(reservoir.low_level_threshold_pct)
            if reservoir.status not in {Reservoir.Status.MAINTENANCE, Reservoir.Status.OFFLINE}:
                if utilization < threshold:
                    new_status = (
                        Reservoir.Status.CRITICAL
                        if utilization < threshold / 2
                        else Reservoir.Status.LOW
                    )
                    reservoir.status = new_status
                    reservoir.save(update_fields=["status", "updated_at"])
                    notify(
                        title=f"Reservoir level {new_status.lower()}: {reservoir.name}",
                        message=(
                            f"{reservoir.name} is at {float(utilization):.1f}% capacity "
                            f"(threshold {float(threshold):.1f}%). Latest reading: "
                            f"{record.storage_m3} m3 at {record.recorded_at:%Y-%m-%d %H:%M}."
                            + (" SIMULATED telemetry." if record.is_simulated else "")
                        ),
                        notification_type="RESERVOIR",
                        severity="CRITICAL" if new_status == Reservoir.Status.CRITICAL else "HIGH",
                        related_app="reservoirs",
                        related_object_id=str(reservoir.id),
                        metadata={
                            "reservoir_id": reservoir.id,
                            "utilization_pct": float(utilization),
                            "is_simulated": record.is_simulated,
                        },
                    )
        log_activity(
            user=self.request.user, action="CREATE", entity_type="ReservoirLevelRecord",
            entity_id=record.id, request=self.request,
            description=f"Level record for {reservoir.code}.",
        )
