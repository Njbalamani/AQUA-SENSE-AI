from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import IsAdministrator, IsFieldOrAbove
from core.services import log_activity
from water_samples.models import WaterSample
from water_samples.serializers import WaterSampleSerializer


class WaterSampleViewSet(viewsets.ModelViewSet):
    queryset = WaterSample.objects.select_related("source", "sampled_by").all()
    serializer_class = WaterSampleSerializer
    search_fields = ("sample_code", "source__name", "source__code", "laboratory_name", "lab_reference")
    ordering_fields = ("collected_at", "sample_code", "created_at", "status")

    def get_permissions(self):
        if self.action in {"list", "retrieve", "measurement"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsFieldOrAbove()]

    def get_queryset(self):
        queryset = super().get_queryset()
        source = self.request.query_params.get("source")
        status_value = self.request.query_params.get("status")
        origin = self.request.query_params.get("origin")
        if source:
            queryset = queryset.filter(source_id=source)
        if status_value:
            queryset = queryset.filter(status=status_value)
        if origin:
            queryset = queryset.filter(origin=origin)
        return queryset

    def perform_create(self, serializer):
        sample = serializer.save(sampled_by=self.request.user)
        log_activity(
            user=self.request.user, action="CREATE", entity_type="WaterSample",
            entity_id=sample.id, request=self.request,
            description=f"Registered sample {sample.sample_code}.",
        )

    def perform_update(self, serializer):
        sample = serializer.save()
        log_activity(
            user=self.request.user, action="UPDATE", entity_type="WaterSample",
            entity_id=sample.id, request=self.request,
            description=f"Updated sample {sample.sample_code}.",
        )

    @action(detail=True, methods=["get"])
    def measurement(self, request, pk=None):
        sample = self.get_object()
        measurement = getattr(sample, "measurement", None)
        if not measurement:
            return Response({"detail": "No measurement recorded for this sample."}, status=404)
        from quality_monitoring.serializers import QualityMeasurementSerializer

        return Response(QualityMeasurementSerializer(measurement).data)
