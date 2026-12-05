from datetime import timedelta

from django.db.models import Count
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from anomaly_detection.models import ConsumptionAnomaly
from anomaly_detection.serializers import ConsumptionAnomalySerializer
from consumption.models import Consumer
from core.permissions import (
    ADMIN_ROLES,
    ANALYST_ROLES,
    OPERATIONS_ROLES,
    user_has_role,
)
from core.services import log_activity
from ml.anomaly import AnomalyDetectionError, detect_all, detect_consumer


class ConsumptionAnomalyViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = ConsumptionAnomaly.objects.select_related(
        "consumer", "consumption_record", "resolved_by"
    ).all()
    serializer_class = ConsumptionAnomalySerializer
    ordering_fields = ("detected_at", "score", "severity")

    def get_permissions(self):
        return [IsAuthenticated()]

    def get_queryset(self):
        queryset = super().get_queryset()
        consumer = self.request.query_params.get("consumer")
        severity = self.request.query_params.get("severity")
        status_value = self.request.query_params.get("status")
        anomaly_type = self.request.query_params.get("anomaly_type")
        if consumer:
            queryset = queryset.filter(consumer_id=consumer)
        if severity:
            queryset = queryset.filter(severity=severity)
        if status_value:
            queryset = queryset.filter(investigation_status=status_value)
        if anomaly_type:
            queryset = queryset.filter(anomaly_type=anomaly_type)
        return queryset

    @action(detail=False, methods=["post"])
    def run(self, request):
        if not user_has_role(request.user, ANALYST_ROLES | OPERATIONS_ROLES):
            return Response(
                {"detail": "Only analysts, managers or administrators can run detection."},
                status=status.HTTP_403_FORBIDDEN,
            )
        consumer_id = request.data.get("consumer_id")
        notify_flag = bool(request.data.get("notify", True))
        if consumer_id:
            consumer = Consumer.objects.filter(pk=consumer_id).first()
            if not consumer:
                return Response({"detail": "Consumer not found."}, status=404)
            try:
                created = detect_consumer(consumer, notify=notify_flag)
            except AnomalyDetectionError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
            summary = {
                "consumers_checked": 1,
                "anomalies_created": len(created),
                "consumer": consumer.code,
            }
        else:
            summary = detect_all(notify=notify_flag)
        log_activity(
            user=request.user, action="PREDICT", entity_type="ConsumptionAnomaly",
            request=request, description="Consumption anomaly detection executed.",
            metadata=summary,
        )
        return Response(summary, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        if not user_has_role(request.user, ANALYST_ROLES | OPERATIONS_ROLES | ADMIN_ROLES):
            return Response(
                {"detail": "You do not have permission to update investigations."},
                status=status.HTTP_403_FORBIDDEN,
            )
        anomaly = self.get_object()
        new_status = request.data.get("investigation_status", "RESOLVED")
        valid = dict(ConsumptionAnomaly.InvestigationStatus.choices)
        if new_status not in valid:
            return Response(
                {"investigation_status": f"Choose from {list(valid)}."}, status=400
            )
        anomaly.investigation_status = new_status
        anomaly.notes = request.data.get("notes", anomaly.notes)
        if new_status in {"RESOLVED", "DISMISSED"}:
            anomaly.resolved_by = request.user
            anomaly.resolved_at = timezone.now()
        anomaly.save()
        log_activity(
            user=request.user, action="UPDATE", entity_type="ConsumptionAnomaly",
            entity_id=anomaly.id, request=request,
            description=f"Anomaly investigation set to {new_status}.",
        )
        return Response(self.get_serializer(anomaly).data)

    @action(detail=False, methods=["get"])
    def stats(self, request):
        since = timezone.now() - timedelta(days=30)
        recent = self.get_queryset().filter(detected_at__gte=since)
        by_severity = {
            row["severity"]: row["count"]
            for row in recent.values("severity").annotate(count=Count("id"))
        }
        by_status = {
            row["investigation_status"]: row["count"]
            for row in recent.values("investigation_status").annotate(count=Count("id"))
        }
        by_type = {
            row["anomaly_type"]: row["count"]
            for row in recent.values("anomaly_type").annotate(count=Count("id"))
        }
        return Response(
            {
                "window_days": 30,
                "total": recent.count(),
                "by_severity": by_severity,
                "by_status": by_status,
                "by_type": by_type,
            }
        )
