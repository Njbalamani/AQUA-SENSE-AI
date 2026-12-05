from django.db.models import Avg, Count
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import ANALYST_ROLES, OPERATIONS_ROLES, user_has_role
from core.services import log_activity
from distribution.models import DistributionZone
from forecasting.models import DemandForecast
from forecasting.serializers import DemandForecastSerializer, ForecastRequestSerializer
from ml.forecasting import (
    ForecastModelNotAvailable,
    InsufficientHistory,
    forecast_series,
)
from water_sources.models import WaterSource


class DemandForecastViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = DemandForecast.objects.select_related("source", "zone", "model").all()
    serializer_class = DemandForecastSerializer
    ordering_fields = ("forecast_date", "predicted_m3", "generated_at")

    def get_permissions(self):
        return [IsAuthenticated()]

    def get_queryset(self):
        queryset = super().get_queryset()
        scope_type = self.request.query_params.get("scope_type")
        source = self.request.query_params.get("source")
        zone = self.request.query_params.get("zone")
        if scope_type:
            queryset = queryset.filter(scope_type=scope_type)
        if source:
            queryset = queryset.filter(source_id=source)
        if zone:
            queryset = queryset.filter(zone_id=zone)
        date_from = self.request.query_params.get("from")
        date_to = self.request.query_params.get("to")
        if date_from:
            queryset = queryset.filter(forecast_date__gte=date_from)
        if date_to:
            queryset = queryset.filter(forecast_date__lte=date_to)
        return queryset

    @action(detail=False, methods=["post"])
    def run(self, request):
        if not user_has_role(request.user, ANALYST_ROLES | OPERATIONS_ROLES):
            return Response(
                {"detail": "Only analysts, managers or administrators can run forecasts."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = ForecastRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        source = None
        zone = None
        if data["scope_type"] == "SOURCE":
            source = WaterSource.objects.filter(pk=data["source_id"]).first()
            if not source:
                return Response({"detail": "Water source not found."}, status=404)
        elif data["scope_type"] == "ZONE":
            zone = DistributionZone.objects.filter(pk=data["zone_id"]).first()
            if not zone:
                return Response({"detail": "Distribution zone not found."}, status=404)
        try:
            result = forecast_series(
                data["scope_type"], source=source, zone=zone, horizon=data["horizon"]
            )
        except InsufficientHistory as exc:
            return Response(
                {"detail": str(exc), "requirements": exc.details},
                status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )
        except ForecastModelNotAvailable as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        log_activity(
            user=request.user, action="PREDICT", entity_type="DemandForecast",
            request=request, description=f"Demand forecast generated ({data['scope_type']}).",
            metadata={"horizon": data["horizon"], "scope_type": data["scope_type"]},
        )
        return Response(result, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"])
    def accuracy(self, request):
        completed = self.get_queryset().filter(actual_m3__isnull=False)
        aggregate = completed.aggregate(
            count=Count("id"), average_actual=Avg("actual_m3")
        )
        errors = []
        for forecast in completed:
            actual = float(forecast.actual_m3)
            prediction = float(forecast.predicted_m3)
            errors.append(
                {
                    "absolute_error": abs(prediction - actual),
                    "percentage_error": (
                        abs(prediction - actual) / actual * 100 if actual else None
                    ),
                }
            )
        absolute = [item["absolute_error"] for item in errors]
        percentage = [item["percentage_error"] for item in errors if item["percentage_error"] is not None]
        return Response(
            {
                "evaluated_forecasts": aggregate["count"],
                "mae": round(sum(absolute) / len(absolute), 3) if absolute else None,
                "mape_pct": round(sum(percentage) / len(percentage), 3) if percentage else None,
                "detail": (
                    "Actual values are backfilled after the forecast date passes."
                    if aggregate["count"] == 0
                    else "Computed from forecasts with recorded actuals."
                ),
            }
        )
