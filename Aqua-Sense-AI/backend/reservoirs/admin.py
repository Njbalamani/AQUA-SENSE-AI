from django.contrib import admin

from reservoirs.models import Reservoir, ReservoirLevelRecord


@admin.register(Reservoir)
class ReservoirAdmin(admin.ModelAdmin):
    list_display = (
        "name", "code", "capacity_m3", "current_level_m", "low_level_threshold_pct",
        "status", "source",
    )
    list_filter = ("status",)
    search_fields = ("name", "code")


@admin.register(ReservoirLevelRecord)
class ReservoirLevelRecordAdmin(admin.ModelAdmin):
    list_display = (
        "reservoir", "recorded_at", "level_m", "storage_m3", "inflow_m3",
        "outflow_m3", "data_origin", "is_simulated",
    )
    list_filter = ("data_origin", "is_simulated", "recorded_at")
    search_fields = ("reservoir__name", "reservoir__code")
    date_hierarchy = "recorded_at"
