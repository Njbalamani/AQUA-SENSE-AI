from datetime import timedelta

from django.db.models import Avg, Max, Min
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import (
    IsAdministrator,
    IsInspectorOrAbove,
    user_has_role,
    ADMIN_ROLES,
    INSPECTOR_ROLES,
)
from core.services import log_activity
from quality_monitoring.models import QualityMeasurement, QualityThreshold
from quality_monitoring.serializers import (
    QualityMeasurementSerializer,
    QualityThresholdSerializer,
)
from water_samples.models import WaterSample

PARAMETER_FIELDS = {
    "ph": "pH",
    "turbidity_ntu": "Turbidity (NTU)",
    "dissolved_oxygen_mgl": "Dissolved Oxygen (mg/L)",
    "conductivity_us_cm": "Electrical Conductivity (uS/cm)",
    "temperature_c": "Temperature (C)",
    "tds_mgl": "Total Dissolved Solids (mg/L)",
    "nitrate_mgl": "Nitrate (mg/L)",
    "phosphate_mgl": "Phosphate (mg/L)",
    "chloride_mgl": "Chloride (mg/L)",
    "hardness_mgl": "Hardness (mg/L)",
    "sulfate_mgl": "Sulfate (mg/L)",
    "chloramines_mgl": "Chloramines (mg/L)",
    "organic_carbon_mgl": "Organic Carbon (mg/L)",
    "trihalomethanes_ugl": "Trihalomethanes (ug/L)",
}


class QualityMeasurementViewSet(viewsets.ModelViewSet):
    queryset = QualityMeasurement.objects.select_related(
        "sample", "sample__source", "recorded_by"
    ).all()
    serializer_class = QualityMeasurementSerializer
    search_fields = ("sample__sample_code", "sample__source__name", "notes")
    ordering_fields = ("measured_at", "ph", "turbidity_ntu", "tds_mgl", "created_at")

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsInspectorOrAbove()]

    def get_queryset(self):
        queryset = super().get_queryset()
        sample = self.request.query_params.get("sample")
        source = self.request.query_params.get("source")
        origin = self.request.query_params.get("origin")
        if sample:
            queryset = queryset.filter(sample_id=sample)
        if source:
            queryset = queryset.filter(sample__source_id=source)
        if origin:
            queryset = queryset.filter(origin=origin)
        return queryset

    def perform_create(self, serializer):
        measurement = serializer.save(recorded_by=self.request.user)
        sample = measurement.sample
        if sample.status == WaterSample.Status.PENDING:
            sample.status = WaterSample.Status.TESTED
            sample.save(update_fields=["status", "updated_at"])
        log_activity(
            user=self.request.user, action="CREATE", entity_type="QualityMeasurement",
            entity_id=measurement.id, request=self.request,
            description=f"Recorded measurement for {sample.sample_code}.",
        )

    def perform_update(self, serializer):
        measurement = serializer.save()
        log_activity(
            user=self.request.user, action="UPDATE", entity_type="QualityMeasurement",
            entity_id=measurement.id, request=self.request,
            description=f"Updated measurement {measurement.id}.",
        )

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        measurement = self.get_object()
        if not user_has_role(request.user, INSPECTOR_ROLES):
            return Response(
                {"detail": "Only quality inspectors or administrators can verify."},
                status=status.HTTP_403_FORBIDDEN,
            )
        measurement.lab_verified = True
        measurement.verification_notes = request.data.get("verification_notes", "")
        measurement.save(update_fields=["lab_verified", "verification_notes", "updated_at"])
        sample = measurement.sample
        sample.status = WaterSample.Status.VERIFIED
        sample.save(update_fields=["status", "updated_at"])
        log_activity(
            user=request.user, action="UPDATE", entity_type="QualityMeasurement",
            entity_id=measurement.id, request=request, description="Measurement verified.",
        )
        return Response(self.get_serializer(measurement).data)


class QualityThresholdViewSet(viewsets.ModelViewSet):
    queryset = QualityThreshold.objects.all()
    serializer_class = QualityThresholdSerializer

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        return [IsAdministrator()]


class QualityParametersView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        thresholds = QualityThreshold.objects.all()
        return Response(
            {
                "parameters": [
                    {"field": field, "label": label}
                    for field, label in PARAMETER_FIELDS.items()
                ],
                "thresholds": QualityThresholdSerializer(thresholds, many=True).data,
            }
        )


class QualityTrendView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        parameter = request.query_params.get("parameter", "ph")
        if parameter not in PARAMETER_FIELDS:
            return Response(
                {"parameter": f"Unsupported parameter. Choose from {list(PARAMETER_FIELDS)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            days = int(request.query_params.get("days", 90))
        except ValueError:
            return Response({"days": "Must be an integer."}, status=400)
        days = max(1, min(days, 3650))
        since = timezone.now() - timedelta(days=days)
        queryset = QualityMeasurement.objects.filter(
            measured_at__gte=since, **{f"{parameter}__isnull": False}
        ).select_related("sample", "sample__source")
        source = request.query_params.get("source")
        if source:
            queryset = queryset.filter(sample__source_id=source)
        rows = list(
            queryset.order_by("measured_at").values(
                "id", "measured_at", "sample__source__id", "sample__source__name", parameter
            )
        )
        points = [
            {
                "measurement_id": row["id"],
                "measured_at": row["measured_at"].isoformat(),
                "source_id": row["sample__source__id"],
                "source_name": row["sample__source__name"],
                "value": row[parameter],
            }
            for row in rows
        ]
        aggregate = queryset.aggregate(
            average=Avg(parameter), minimum=Min(parameter), maximum=Max(parameter)
        )
        if not rows:
            return Response(
                {
                    "parameter": parameter,
                    "label": PARAMETER_FIELDS[parameter],
                    "days": days,
                    "points": [],
                    "summary": {"average": None, "minimum": None, "maximum": None, "count": 0},
                    "detail": "No measurements available for this parameter and period.",
                }
            )
        return Response(
            {
                "parameter": parameter,
                "label": PARAMETER_FIELDS[parameter],
                "days": days,
                "points": points,
                "summary": {
                    "average": round(float(aggregate["average"]), 3) if aggregate["average"] is not None else None,
                    "minimum": aggregate["minimum"],
                    "maximum": aggregate["maximum"],
                    "count": len(points),
                },
            }
        )
