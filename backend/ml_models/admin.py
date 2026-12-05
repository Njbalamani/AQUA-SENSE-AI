from django.contrib import admin

from ml_models.models import MLModel


@admin.register(MLModel)
class MLModelAdmin(admin.ModelAdmin):
    list_display = (
        "name", "model_type", "version", "algorithm", "is_active", "training_rows",
        "trained_at",
    )
    list_filter = ("model_type", "is_active", "algorithm")
    search_fields = ("name", "version", "dataset_name")
    date_hierarchy = "trained_at"
