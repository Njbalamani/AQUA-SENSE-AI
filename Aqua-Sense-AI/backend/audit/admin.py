from django.contrib import admin

from audit.models import ActivityLog


@admin.register(ActivityLog)
class ActivityLogAdmin(admin.ModelAdmin):
    list_display = ("user", "action", "entity_type", "entity_id", "ip_address", "created_at")
    list_filter = ("action", "entity_type", "created_at")
    search_fields = ("user__username", "description", "entity_type", "entity_id")
    date_hierarchy = "created_at"
    readonly_fields = (
        "user", "action", "entity_type", "entity_id", "description", "ip_address",
        "metadata", "created_at", "updated_at",
    )
