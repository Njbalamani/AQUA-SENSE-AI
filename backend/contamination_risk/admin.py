from django.contrib import admin

from contamination_risk.models import ContaminationRiskPrediction


@admin.register(ContaminationRiskPrediction)
class ContaminationRiskPredictionAdmin(admin.ModelAdmin):
    list_display = ("source", "risk_level", "risk_score", "model_version", "predicted_at")
    list_filter = ("risk_level", "model_version", "predicted_at")
    search_fields = ("source__name", "source__code")
    date_hierarchy = "predicted_at"
