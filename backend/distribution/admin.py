from django.contrib import admin

from distribution.models import (
    DistributionRecord,
    DistributionZone,
    SupplyInterruption,
    SupplySchedule,
)


@admin.register(DistributionZone)
class DistributionZoneAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "region", "source", "population_served", "status")
    list_filter = ("status", "region")
    search_fields = ("name", "code", "region")


@admin.register(SupplySchedule)
class SupplyScheduleAdmin(admin.ModelAdmin):
    list_display = ("zone", "day_of_week", "start_time", "end_time", "allocated_m3", "is_active")
    list_filter = ("day_of_week", "is_active")


@admin.register(DistributionRecord)
class DistributionRecordAdmin(admin.ModelAdmin):
    list_display = ("zone", "record_date", "allocated_m3", "supplied_m3", "source", "origin")
    list_filter = ("origin", "record_date")
    date_hierarchy = "record_date"


@admin.register(SupplyInterruption)
class SupplyInterruptionAdmin(admin.ModelAdmin):
    list_display = ("zone", "start_time", "end_time", "severity", "status")
    list_filter = ("status", "severity")
    date_hierarchy = "start_time"
