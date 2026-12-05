from datetime import timedelta

from django.db.models import Avg, Count, Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import (
    IsAdministrator,
    IsOperationsOrReadOnly,
    user_has_role,
    OPERATIONS_ROLES,
    ANALYST_ROLES,
    ADMIN_ROLES,
)
from core.services import log_activity
from consumption.models import Consumer, ConsumptionRecord
from consumption.serializers import ConsumerSerializer, ConsumptionRecordSerializer


class ConsumerViewSet(viewsets.ModelViewSet):
    queryset = Consumer.objects.select_related("source").all()
    serializer_class = ConsumerSerializer
    search_fields = ("name", "code", "contact_person", "address")
    ordering_fields = ("name", "code", "consumer_type", "population_served", "created_at")

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsOperationsOrReadOnly()]

    def get_queryset(self):
        queryset = super().get_queryset()
        consumer_type = self.request.query_params.get("consumer_type")
        source = self.request.query_params.get("source")
        if consumer_type:
            queryset = queryset.filter(consumer_type=consumer_type)
        if source:
            queryset = queryset.filter(source_id=source)
        return queryset

    def perform_create(self, serializer):
        consumer = serializer.save(created_by=self.request.user)
        log_activity(
            user=self.request.user, action="CREATE", entity_type="Consumer",
            entity_id=consumer.id, request=self.request,
            description=f"Registered consumer {consumer.code}.",
        )


class ConsumptionRecordViewSet(viewsets.ModelViewSet):
    queryset = ConsumptionRecord.objects.select_related("consumer", "source").all()
    serializer_class = ConsumptionRecordSerializer
    search_fields = ("consumer__name", "consumer__code", "notes")
    ordering_fields = ("record_date", "consumption_m3", "created_at")

    def get_permissions(self):
        if self.action in {"list", "retrieve", "summary", "top_consumers"}:
            return [IsAuthenticated()]
        if self.action == "destroy":
            return [IsAdministrator()]
        return [IsOperationsOrReadOnly()]

    def get_queryset(self):
        queryset = super().get_queryset()
        consumer = self.request.query_params.get("consumer")
        source = self.request.query_params.get("source")
        if consumer:
            queryset = queryset.filter(consumer_id=consumer)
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
            user=self.request.user, action="CREATE", entity_type="ConsumptionRecord",
            entity_id=record.id, request=self.request,
            description=f"Recorded {record.consumption_m3} m3 for {record.consumer.code}.",
        )

    @action(detail=False, methods=["get"])
    def summary(self, request):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            return Response({"days": "Must be an integer."}, status=400)
        days = max(1, min(days, 3650))
        since = timezone.now().date() - timedelta(days=days)
        queryset = self.get_queryset().filter(record_date__gte=since)
        daily = list(
            queryset.values("record_date")
            .annotate(total_m3=Sum("consumption_m3"), records=Count("id"))
            .order_by("record_date")
        )
        monthly = list(
            queryset.annotate(month=TruncMonth("record_date"))
            .values("month")
            .annotate(total_m3=Sum("consumption_m3"))
            .order_by("month")
        )
        aggregate = queryset.aggregate(
            total_m3=Sum("consumption_m3"),
            average_m3=Avg("consumption_m3"),
            record_count=Count("id"),
        )
        total = float(aggregate["total_m3"] or 0)
        return Response(
            {
                "days": days,
                "total_m3": round(total, 3),
                "average_per_record_m3": round(float(aggregate["average_m3"] or 0), 3),
                "average_per_day_m3": round(total / days, 3),
                "record_count": aggregate["record_count"],
                "daily": [
                    {
                        "date": row["record_date"].isoformat(),
                        "total_m3": float(row["total_m3"] or 0),
                        "records": row["records"],
                    }
                    for row in daily
                ],
                "monthly": [
                    {
                        "month": row["month"].strftime("%Y-%m")
                        if hasattr(row["month"], "strftime")
                        else str(row["month"]),
                        "total_m3": float(row["total_m3"] or 0),
                    }
                    for row in monthly
                ],
            }
        )

    @action(detail=False, methods=["get"])
    def top_consumers(self, request):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            return Response({"days": "Must be an integer."}, status=400)
        since = timezone.now().date() - timedelta(days=max(1, min(days, 3650)))
        rows = (
            self.get_queryset()
            .filter(record_date__gte=since)
            .values("consumer__id", "consumer__name", "consumer__code", "consumer__consumer_type")
            .annotate(total_m3=Sum("consumption_m3"))
            .order_by("-total_m3")[:10]
        )
        return Response(
            [
                {
                    "consumer_id": row["consumer__id"],
                    "name": row["consumer__name"],
                    "code": row["consumer__code"],
                    "consumer_type": row["consumer__consumer_type"],
                    "total_m3": float(row["total_m3"] or 0),
                }
                for row in rows
            ]
        )
