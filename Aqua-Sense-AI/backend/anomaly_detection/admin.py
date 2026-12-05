from django.contrib import admin

from anomaly_detection.models import ConsumptionAnomaly


@admin.register(ConsumptionAnomaly)
class ConsumptionAnomalyAdmin(admin.ModelAdmin):
    list_display = (
        "consumer", "anomaly_type", "severity", "score", "method",
        "investigation_status", "detected_at",
    )
    list_filter = ("severity", "anomaly_type", "method", "investigation_status")
    search_fields = ("consumer__name", "consumer__code")
    date_hierarchy = "detected_at"
