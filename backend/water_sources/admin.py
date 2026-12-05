from django.contrib import admin

from water_sources.models import SourceStatusHistory, WaterSource


@admin.register(WaterSource)
class WaterSourceAdmin(admin.ModelAdmin):
    list_display = (
        "name", "code", "source_type", "status", "region", "capacity_m3", "created_at",
    )
    list_filter = ("source_type", "status", "region")
    search_fields = ("name", "code", "region", "address")


@admin.register(SourceStatusHistory)
class SourceStatusHistoryAdmin(admin.ModelAdmin):
    list_display = ("source", "status", "changed_by", "created_at")
    list_filter = ("status",)
