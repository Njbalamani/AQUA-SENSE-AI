from django.contrib import admin

from quality_prediction.models import QualityPrediction


@admin.register(QualityPrediction)
class QualityPredictionAdmin(admin.ModelAdmin):
    list_display = (
        "sample", "predicted_class", "confidence", "model_version", "predicted_at",
    )
    list_filter = ("predicted_class", "model_version", "predicted_at")
    search_fields = ("sample__sample_code", "sample__source__name")
    date_hierarchy = "predicted_at"
