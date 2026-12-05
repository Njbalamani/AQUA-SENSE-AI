from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import IsFieldOrAbove
from quality_monitoring.models import QualityMeasurement
from quality_prediction.models import QualityPrediction
from quality_prediction.serializers import (
    FeatureScoreSerializer,
    PredictRequestSerializer,
    QualityPredictionSerializer,
)
from quality_prediction.services import predict_for_measurement


class QualityPredictionViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = QualityPrediction.objects.select_related(
        "sample", "sample__source", "measurement", "model"
    ).all()
    serializer_class = QualityPredictionSerializer
    ordering_fields = ("predicted_at", "confidence", "predicted_class")

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        return [IsFieldOrAbove()]

    def get_queryset(self):
        queryset = super().get_queryset()
        sample = self.request.query_params.get("sample")
        source = self.request.query_params.get("source")
        predicted_class = self.request.query_params.get("predicted_class")
        if sample:
            queryset = queryset.filter(sample_id=sample)
        if source:
            queryset = queryset.filter(sample__source_id=source)
        if predicted_class:
            queryset = queryset.filter(predicted_class=predicted_class)
        return queryset

    @action(detail=False, methods=["post"])
    def predict(self, request):
        serializer = PredictRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        measurement = (
            QualityMeasurement.objects.select_related("sample", "sample__source")
            .filter(pk=serializer.validated_data["measurement_id"])
            .first()
        )
        if not measurement:
            return Response({"detail": "Measurement not found."}, status=404)
        from ml.quality import ModelNotAvailable

        try:
            prediction, result = predict_for_measurement(
                measurement, user=request.user, request=request
            )
        except ModelNotAvailable as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        payload = self.get_serializer(prediction).data
        payload["result"] = result
        return Response(payload, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["post"])
    def score(self, request):
        serializer = FeatureScoreSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        features = serializer.to_features()
        from ml.quality import ModelNotAvailable, predict_quality

        try:
            result = predict_quality(features)
        except ModelNotAvailable as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(result)
