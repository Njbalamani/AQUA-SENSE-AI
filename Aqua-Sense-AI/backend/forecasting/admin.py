from django.contrib import admin

from forecasting.models import DemandForecast


@admin.register(DemandForecast)
class DemandForecastAdmin(admin.ModelAdmin):
    list_display = (
        "scope_type", "source", "zone", "forecast_date", "predicted_m3",
        "actual_m3", "model_version", "is_synthetic_basis",
    )
    list_filter = ("scope_type", "is_synthetic_basis", "forecast_date")
    date_hierarchy = "forecast_date"
