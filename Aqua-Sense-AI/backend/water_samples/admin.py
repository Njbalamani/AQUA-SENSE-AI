from django.contrib import admin

from water_samples.models import WaterSample


@admin.register(WaterSample)
class WaterSampleAdmin(admin.ModelAdmin):
    list_display = ("sample_code", "source", "collected_at", "origin", "status", "sampled_by")
    list_filter = ("origin", "status", "collected_at")
    search_fields = ("sample_code", "source__name", "source__code", "lab_reference")
    date_hierarchy = "collected_at"
