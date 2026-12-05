from django.contrib import admin

from quality_monitoring.models import QualityMeasurement, QualityThreshold


@admin.register(QualityMeasurement)
class QualityMeasurementAdmin(admin.ModelAdmin):
    list_display = (
        "sample", "ph", "turbidity_ntu", "dissolved_oxygen_mgl", "conductivity_us_cm",
        "temperature_c", "tds_mgl", "nitrate_mgl", "origin", "measured_at", "lab_verified",
    )
    list_filter = ("origin", "lab_verified", "measured_at")
    search_fields = ("sample__sample_code", "sample__source__name")
    date_hierarchy = "measured_at"


@admin.register(QualityThreshold)
class QualityThresholdAdmin(admin.ModelAdmin):
    list_display = ("parameter", "unit", "min_value", "max_value", "reference")
    list_filter = ("reference",)
    search_fields = ("parameter", "reference")
