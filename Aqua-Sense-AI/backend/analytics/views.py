import csv
from datetime import timedelta

from django.db.models import Avg, Count, Sum
from django.db.models.functions import TruncDate, TruncMonth
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from anomaly_detection.models import ConsumptionAnomaly
from consumption.models import Consumer, ConsumptionRecord
from contamination_risk.models import ContaminationRiskPrediction
from core.permissions import IsAnalystOrAbove
from distribution.models import DistributionRecord, DistributionZone, SupplyInterruption
from forecasting.models import DemandForecast
from ml_models.models import MLModel
from notifications.models import Notification
from quality_monitoring.models import QualityMeasurement
from quality_prediction.models import QualityPrediction
from reservoirs.models import Reservoir
from water_samples.models import WaterSample
from water_sources.models import WaterSource


def _float(value):
    return float(value) if value is not None else None


class DashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        now = timezone.now()
        today = now.date()
        last_30 = today - timedelta(days=30)
        last_7 = now - timedelta(days=7)

        sources = WaterSource.objects.all()
        source_by_type = [
            {"source_type": row["source_type"], "count": row["count"]}
            for row in sources.values("source_type").annotate(count=Count("id")).order_by("source_type")
        ]
        source_by_status = [
            {"status": row["status"], "count": row["count"]}
            for row in sources.values("status").annotate(count=Count("id")).order_by("status")
        ]

        quality_distribution = [
            {"predicted_class": row["predicted_class"], "count": row["count"]}
            for row in QualityPrediction.objects.values("predicted_class")
            .annotate(count=Count("id"))
            .order_by("predicted_class")
        ]
        risk_distribution = [
            {"risk_level": row["risk_level"], "count": row["count"]}
            for row in ContaminationRiskPrediction.objects.values("risk_level")
            .annotate(count=Count("id"))
            .order_by("risk_level")
        ]

        consumption_rows = (
            ConsumptionRecord.objects.filter(record_date__gte=last_30)
            .values("record_date")
            .annotate(total_m3=Sum("consumption_m3"))
            .order_by("record_date")
        )
        consumption_series = [
            {"date": row["record_date"].isoformat(), "total_m3": _float(row["total_m3"])}
            for row in consumption_rows
        ]
        consumption_total = (
            ConsumptionRecord.objects.filter(record_date__gte=last_30).aggregate(
                total=Sum("consumption_m3")
            )["total"]
            or 0
        )

        anomaly_open = ConsumptionAnomaly.objects.exclude(
            investigation_status__in=["RESOLVED", "DISMISSED"]
        )
        anomaly_by_severity = [
            {"severity": row["severity"], "count": row["count"]}
            for row in anomaly_open.values("severity").annotate(count=Count("id"))
        ]

        reservoirs = []
        for reservoir in Reservoir.objects.select_related("source").all()[:20]:
            latest = reservoir.latest_record()
            reservoirs.append(
                {
                    "id": reservoir.id,
                    "name": reservoir.name,
                    "code": reservoir.code,
                    "status": reservoir.status,
                    "capacity_m3": _float(reservoir.capacity_m3),
                    "utilization_pct": reservoir.utilization_pct(),
                    "latest_record_at": latest.recorded_at.isoformat() if latest else None,
                    "is_simulated": latest.is_simulated if latest else None,
                }
            )

        forecasts = DemandForecast.objects.filter(
            forecast_date__gte=today
        ).order_by("forecast_date")[:30]
        forecast_series = [
            {
                "forecast_date": row.forecast_date.isoformat(),
                "predicted_m3": _float(row.predicted_m3),
                "lower_bound_m3": _float(row.lower_bound_m3),
                "upper_bound_m3": _float(row.upper_bound_m3),
                "is_synthetic_basis": row.is_synthetic_basis,
            }
            for row in forecasts
        ]

        notifications = Notification.objects.filter(user=request.user).order_by("-created_at")[:5]

        return Response(
            {
                "generated_at": now.isoformat(),
                "totals": {
                    "water_sources": sources.count(),
                    "active_sources": sources.filter(status="ACTIVE").count(),
                    "water_samples": WaterSample.objects.count(),
                    "samples_last_7_days": WaterSample.objects.filter(created_at__gte=last_7).count(),
                    "quality_measurements": QualityMeasurement.objects.count(),
                    "quality_predictions": QualityPrediction.objects.count(),
                    "risk_predictions": ContaminationRiskPrediction.objects.count(),
                    "consumers": Consumer.objects.filter(is_active=True).count(),
                    "open_anomalies": anomaly_open.count(),
                    "distribution_zones": DistributionZone.objects.count(),
                    "open_interruptions": SupplyInterruption.objects.filter(status="ONGOING").count(),
                    "active_models": MLModel.objects.filter(is_active=True).count(),
                    "unread_notifications": Notification.objects.filter(
                        user=request.user, is_read=False
                    ).count(),
                },
                "sources_by_type": source_by_type,
                "sources_by_status": source_by_status,
                "quality_distribution": quality_distribution,
                "risk_distribution": risk_distribution,
                "consumption_last_30_days": {
                    "total_m3": _float(consumption_total),
                    "series": consumption_series,
                },
                "anomalies_by_severity": anomaly_by_severity,
                "reservoirs": reservoirs,
                "demand_forecast": forecast_series,
                "recent_notifications": [
                    {
                        "id": item.id,
                        "title": item.title,
                        "severity": item.severity,
                        "notification_type": item.notification_type,
                        "created_at": item.created_at.isoformat(),
                    }
                    for item in notifications
                ],
                "disclaimer": (
                    "AI predictions are decision-support indicators only; they are not "
                    "regulatory certification or a substitute for laboratory testing."
                ),
            }
        )


class ConsumptionTrendView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            return Response({"days": "Must be an integer."}, status=400)
        days = max(1, min(days, 3650))
        since = timezone.now().date() - timedelta(days=days)
        queryset = ConsumptionRecord.objects.filter(record_date__gte=since)
        source = request.query_params.get("source")
        consumer = request.query_params.get("consumer")
        if source:
            queryset = queryset.filter(source_id=source)
        if consumer:
            queryset = queryset.filter(consumer_id=consumer)
        rows = (
            queryset.values("record_date")
            .annotate(total_m3=Sum("consumption_m3"), records=Count("id"))
            .order_by("record_date")
        )
        total = queryset.aggregate(total=Sum("consumption_m3"))["total"] or 0
        return Response(
            {
                "days": days,
                "total_m3": _float(total),
                "series": [
                    {
                        "date": row["record_date"].isoformat(),
                        "total_m3": _float(row["total_m3"]),
                        "records": row["records"],
                    }
                    for row in rows
                ],
            }
        )


class RiskTrendView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            days = int(request.query_params.get("days", 90))
        except ValueError:
            return Response({"days": "Must be an integer."}, status=400)
        days = max(1, min(days, 3650))
        since = timezone.now() - timedelta(days=days)
        queryset = ContaminationRiskPrediction.objects.filter(predicted_at__gte=since)
        source = request.query_params.get("source")
        if source:
            queryset = queryset.filter(source_id=source)
        rows = (
            queryset.annotate(day=TruncDate("predicted_at"))
            .values("day", "risk_level")
            .annotate(count=Count("id"))
            .order_by("day")
        )
        series = {}
        for row in rows:
            key = row["day"].isoformat()
            series.setdefault(key, {"date": key, "LOW": 0, "MEDIUM": 0, "HIGH": 0, "CRITICAL": 0})
            series[key][row["risk_level"]] = row["count"]
        aggregate = queryset.aggregate(average_score=Avg("risk_score"))
        return Response(
            {
                "days": days,
                "average_risk_score": _float(aggregate["average_score"]),
                "series": list(series.values()),
                "distribution": [
                    {"risk_level": row["risk_level"], "count": row["count"]}
                    for row in queryset.values("risk_level").annotate(count=Count("id"))
                ],
            }
        )


class ReservoirUtilizationView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        rows = []
        for reservoir in Reservoir.objects.select_related("source").all():
            latest = reservoir.latest_record()
            rows.append(
                {
                    "id": reservoir.id,
                    "name": reservoir.name,
                    "code": reservoir.code,
                    "status": reservoir.status,
                    "capacity_m3": _float(reservoir.capacity_m3),
                    "utilization_pct": reservoir.utilization_pct(),
                    "low_level_threshold_pct": _float(reservoir.low_level_threshold_pct),
                    "latest_record_at": latest.recorded_at.isoformat() if latest else None,
                    "is_simulated": latest.is_simulated if latest else None,
                    "data_origin": latest.data_origin if latest else None,
                }
            )
        return Response({"reservoirs": rows})


class DistributionAnalyticsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            return Response({"days": "Must be an integer."}, status=400)
        days = max(1, min(days, 3650))
        since = timezone.now().date() - timedelta(days=days)
        records = DistributionRecord.objects.filter(record_date__gte=since)
        totals = records.aggregate(
            allocated=Sum("allocated_m3"), supplied=Sum("supplied_m3"), count=Count("id")
        )
        by_zone = (
            records.values("zone__id", "zone__name", "zone__code")
            .annotate(
                allocated=Sum("allocated_m3"), supplied=Sum("supplied_m3"), count=Count("id")
            )
            .order_by("-supplied")
        )
        return Response(
            {
                "days": days,
                "zones": DistributionZone.objects.count(),
                "open_interruptions": SupplyInterruption.objects.filter(status="ONGOING").count(),
                "total_allocated_m3": _float(totals["allocated"]),
                "total_supplied_m3": _float(totals["supplied"]),
                "records": totals["count"],
                "by_zone": [
                    {
                        "zone_id": row["zone__id"],
                        "name": row["zone__name"],
                        "code": row["zone__code"],
                        "allocated_m3": _float(row["allocated"]),
                        "supplied_m3": _float(row["supplied"]),
                        "records": row["count"],
                    }
                    for row in by_zone
                ],
            }
        )


class ReportsSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        now = timezone.now()
        monthly_consumption = (
            ConsumptionRecord.objects.annotate(month=TruncMonth("record_date"))
            .values("month")
            .annotate(total_m3=Sum("consumption_m3"))
            .order_by("month")[:24]
        )
        monthly_anomalies = (
            ConsumptionAnomaly.objects.annotate(month=TruncMonth("detected_at"))
            .values("month")
            .annotate(count=Count("id"))
            .order_by("month")[:24]
        )
        return Response(
            {
                "generated_at": now.isoformat(),
                "quality": {
                    "measurements": QualityMeasurement.objects.count(),
                    "samples": WaterSample.objects.count(),
                    "classifications": [
                        {"label": row["predicted_class"], "count": row["count"]}
                        for row in QualityPrediction.objects.values("predicted_class").annotate(
                            count=Count("id")
                        )
                    ],
                },
                "risk": [
                    {"level": row["risk_level"], "count": row["count"]}
                    for row in ContaminationRiskPrediction.objects.values("risk_level").annotate(
                        count=Count("id")
                    )
                ],
                "consumption_monthly": [
                    {
                        "month": row["month"].strftime("%Y-%m") if row["month"] else None,
                        "total_m3": _float(row["total_m3"]),
                    }
                    for row in monthly_consumption
                ],
                "anomalies_monthly": [
                    {
                        "month": row["month"].strftime("%Y-%m") if row["month"] else None,
                        "count": row["count"],
                    }
                    for row in monthly_anomalies
                ],
                "reservoir_snapshot": [
                    {
                        "name": reservoir.name,
                        "capacity_m3": _float(reservoir.capacity_m3),
                        "utilization_pct": reservoir.utilization_pct(),
                        "status": reservoir.status,
                    }
                    for reservoir in Reservoir.objects.all()
                ],
            }
        )


class ReportsExportView(APIView):
    permission_classes = [IsAnalystOrAbove]

    def get(self, request):
        report_type = request.query_params.get("type", "quality")
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="aquasense_{report_type}_report.csv"'
        writer = csv.writer(response)

        if report_type == "quality":
            writer.writerow(
                ["sample_code", "source", "collected_at", "ph", "turbidity_ntu",
                 "dissolved_oxygen_mgl", "conductivity_us_cm", "temperature_c",
                 "tds_mgl", "nitrate_mgl", "origin", "lab_verified"]
            )
            for measurement in QualityMeasurement.objects.select_related(
                "sample", "sample__source"
            ).order_by("-measured_at"):
                writer.writerow(
                    [
                        measurement.sample.sample_code,
                        measurement.sample.source.name,
                        measurement.sample.collected_at.isoformat(),
                        measurement.ph,
                        measurement.turbidity_ntu,
                        measurement.dissolved_oxygen_mgl,
                        measurement.conductivity_us_cm,
                        measurement.temperature_c,
                        measurement.tds_mgl,
                        measurement.nitrate_mgl,
                        measurement.origin,
                        measurement.lab_verified,
                    ]
                )
        elif report_type == "consumption":
            writer.writerow(["consumer_code", "consumer_name", "record_date", "consumption_m3", "origin"])
            for record in ConsumptionRecord.objects.select_related("consumer").order_by("-record_date"):
                writer.writerow(
                    [
                        record.consumer.code,
                        record.consumer.name,
                        record.record_date.isoformat(),
                        record.consumption_m3,
                        record.origin,
                    ]
                )
        elif report_type == "risk":
            writer.writerow(
                ["source_code", "source_name", "risk_level", "risk_score", "model_version", "predicted_at"]
            )
            for prediction in ContaminationRiskPrediction.objects.select_related("source").order_by(
                "-predicted_at"
            ):
                writer.writerow(
                    [
                        prediction.source.code,
                        prediction.source.name,
                        prediction.risk_level,
                        prediction.risk_score,
                        prediction.model_version,
                        prediction.predicted_at.isoformat(),
                    ]
                )
        elif report_type == "anomaly":
            writer.writerow(
                ["consumer_code", "consumer_name", "anomaly_type", "severity", "score",
                 "method", "investigation_status", "detected_at"]
            )
            for anomaly in ConsumptionAnomaly.objects.select_related("consumer").order_by(
                "-detected_at"
            ):
                writer.writerow(
                    [
                        anomaly.consumer.code,
                        anomaly.consumer.name,
                        anomaly.anomaly_type,
                        anomaly.severity,
                        anomaly.score,
                        anomaly.method,
                        anomaly.investigation_status,
                        anomaly.detected_at.isoformat(),
                    ]
                )
        else:
            return Response(
                {"type": "Choose one of quality, consumption, risk, anomaly."}, status=400
            )
        return response
