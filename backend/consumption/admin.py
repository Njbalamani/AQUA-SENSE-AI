from django.contrib import admin

from consumption.models import Consumer, ConsumptionRecord


@admin.register(Consumer)
class ConsumerAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "consumer_type", "source", "population_served", "is_active")
    list_filter = ("consumer_type", "is_active")
    search_fields = ("name", "code", "contact_person")


@admin.register(ConsumptionRecord)
class ConsumptionRecordAdmin(admin.ModelAdmin):
    list_display = ("consumer", "record_date", "consumption_m3", "origin", "source")
    list_filter = ("origin", "record_date", "source")
    search_fields = ("consumer__name", "consumer__code")
    date_hierarchy = "record_date"
