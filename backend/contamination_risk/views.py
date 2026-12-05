from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from contamination_risk.models import ContaminationRiskPrediction
from contamination_risk.serializers import (
    ContaminationRiskPredictionSerializer,
    RiskPredictRequestSerializer,
    RiskScoreSerializer,
)
from contamination_risk.services import predict_for_measurement
from core.permissions import IsFieldOrAbove
from quality_monitoring.models import QualityMeasurement
from water_sources.models import WaterSource


class ContaminationRiskViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = ContaminationRiskPrediction.objects.select_related(
        "source", "sample", "measurement", "model"
    ).all()
    serializer_class = ContaminationRiskPredictionSerializer
    ordering_fields = ("predicted_at", "risk_score", "risk_level")

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        return [IsFieldOrAbove()]

    def get_queryset(self):
        queryset = super().get_queryset()
        source = self.request.query_params.get("source")
        risk_level = self.request.query_params.get("risk_level")
        if source:
            queryset = queryset.filter(source_id=source)
        if risk_level:
            queryset = queryset.filter(risk_level=risk_level)
        return queryset

    @action(detail=False, methods=["post"])
    def predict(self, request):
        serializer = RiskPredictRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        source = WaterSource.objects.filter(pk=serializer.validated_data["source_id"]).first()
        if not source:
            return Response({"detail": "Water source not found."}, status=404)
        measurement = (
            QualityMeasurement.objects.select_related("sample", "sample__source")
            .filter(pk=serializer.validated_data["measurement_id"])
            .first()
        )
        if not measurement:
            return Response({"detail": "Measurement not found."}, status=404)
        if measurement.sample.source_id != source.id:
            return Response(
                {"detail": "Measurement does not belong to the supplied water source."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        from ml.risk import RiskModelNotAvailable

        try:
            prediction, result = predict_for_measurement(
                source, measurement, user=request.user, request=request
            )
        except RiskModelNotAvailable as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        payload = self.get_serializer(prediction).data
        payload["result"] = result
        return Response(payload, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["post"])
    def score(self, request):
        serializer = RiskScoreSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        source = WaterSource.objects.filter(pk=serializer.validated_data["source_id"]).first()
        if not source:
            return Response({"detail": "Water source not found."}, status=404)
        from ml.risk import RiskModelNotAvailable, predict_risk

        try:
            result = predict_risk(serializer.to_features())
        except RiskModelNotAvailable as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(result)
