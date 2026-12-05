from django.db.models import Count
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import IsAdministrator
from core.services import log_activity
from ml_models.models import MLModel
from ml_models.serializers import MLModelSerializer


class MLModelViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = MLModel.objects.select_related("created_by").all()
    serializer_class = MLModelSerializer
    ordering_fields = ("trained_at", "created_at", "version", "model_type")

    def get_permissions(self):
        if self.action in {"list", "retrieve", "performance"}:
            return [IsAuthenticated()]
        return [IsAdministrator()]

    def get_queryset(self):
        queryset = super().get_queryset()
        model_type = self.request.query_params.get("model_type")
        is_active = self.request.query_params.get("is_active")
        if model_type:
            queryset = queryset.filter(model_type=model_type)
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() == "true")
        return queryset

    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        model = self.get_object()
        model.activate()
        log_activity(
            user=request.user, action="UPDATE", entity_type="MLModel",
            entity_id=model.id, request=request,
            description=f"Activated model {model.name} v{model.version}.",
        )
        return Response(self.get_serializer(model).data)

    @action(detail=False, methods=["post"])
    def train(self, request):
        model_type = request.data.get("model_type")
        mapping = {
            "QUALITY_CLASSIFIER": ("ml_models.tasks", "train_quality_task"),
            "CONTAMINATION_RISK": ("ml_models.tasks", "train_risk_task"),
            "DEMAND_FORECAST": ("ml_models.tasks", "train_forecast_task"),
            "ANOMALY_DETECTOR": ("ml_models.tasks", "register_anomaly_task"),
        }
        if model_type not in mapping:
            return Response(
                {"model_type": f"Choose from {list(mapping)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        module_name, task_name = mapping[model_type]
        try:
            import importlib

            module = importlib.import_module(module_name)
            task = getattr(module, task_name)
            if model_type == "ANOMALY_DETECTOR":
                async_result = task.delay()
            else:
                async_result = task.delay(request.user.id)
        except Exception as exc:  # noqa: BLE001
            return Response(
                {"detail": f"Could not start training task: {exc}"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        log_activity(
            user=request.user, action="TRAIN", entity_type="MLModel",
            request=request, description=f"Training requested for {model_type}.",
            metadata={"task_id": str(async_result.id)},
        )
        payload = {
            "detail": "Training task started.",
            "task_id": str(async_result.id),
            "model_type": model_type,
        }
        from django.conf import settings

        if settings.CELERY_TASK_ALWAYS_EAGER and async_result.result is not None:
            payload["result"] = async_result.result
        return Response(payload, status=status.HTTP_202_ACCEPTED)

    @action(detail=False, methods=["get"])
    def performance(self, request):
        from datetime import timedelta

        from contamination_risk.models import ContaminationRiskPrediction
        from quality_prediction.models import QualityPrediction

        since = timezone.now() - timedelta(days=30)

        quality_rows = (
            QualityPrediction.objects.filter(predicted_at__gte=since)
            .annotate(day=TruncDate("predicted_at"))
            .values("day")
            .annotate(count=Count("id"))
            .order_by("day")
        )
        risk_rows = (
            ContaminationRiskPrediction.objects.filter(predicted_at__gte=since)
            .annotate(day=TruncDate("predicted_at"))
            .values("day")
            .annotate(count=Count("id"))
            .order_by("day")
        )
        active = {
            row.model_type: {
                "id": row.id,
                "name": row.name,
                "version": row.version,
                "trained_at": row.trained_at.isoformat() if row.trained_at else None,
                "metrics": row.metrics,
            }
            for row in MLModel.objects.filter(is_active=True)
        }
        return Response(
            {
                "window_days": 30,
                "active_models": active,
                "quality_predictions_by_day": [
                    {"date": row["day"].isoformat(), "count": row["count"]} for row in quality_rows
                ],
                "risk_predictions_by_day": [
                    {"date": row["day"].isoformat(), "count": row["count"]} for row in risk_rows
                ],
            }
        )
