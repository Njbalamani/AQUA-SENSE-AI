from django.conf import settings
from django.db import models

from core.models import TimeStampedModel


class MLModel(TimeStampedModel):
    class ModelType(models.TextChoices):
        QUALITY_CLASSIFIER = "QUALITY_CLASSIFIER", "Water Quality Classifier"
        CONTAMINATION_RISK = "CONTAMINATION_RISK", "Contamination Risk"
        DEMAND_FORECAST = "DEMAND_FORECAST", "Demand Forecasting"
        ANOMALY_DETECTOR = "ANOMALY_DETECTOR", "Anomaly Detector"

    name = models.CharField(max_length=120)
    model_type = models.CharField(max_length=32, choices=ModelType.choices)
    version = models.CharField(max_length=40)
    algorithm = models.CharField(max_length=120)
    artifact_path = models.CharField(max_length=500, blank=True)
    preprocessing_path = models.CharField(max_length=500, blank=True)
    metrics = models.JSONField(default=dict, blank=True)
    params = models.JSONField(default=dict, blank=True)
    dataset_name = models.CharField(max_length=200, blank=True)
    dataset_source = models.URLField(max_length=500, blank=True)
    dataset_license = models.CharField(max_length=200, blank=True)
    training_rows = models.PositiveIntegerField(default=0)
    test_rows = models.PositiveIntegerField(default=0)
    feature_names = models.JSONField(default=list, blank=True)
    class_labels = models.JSONField(default=list, blank=True)
    is_active = models.BooleanField(default=False, db_index=True)
    trained_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="trained_models",
    )
    notes = models.TextField(blank=True)
    limitations = models.TextField(blank=True)

    class Meta:
        ordering = ["-trained_at", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["name", "version"], name="unique_model_name_version"
            )
        ]

    def __str__(self):
        return f"{self.name} v{self.version} ({self.model_type})"

    def activate(self):
        MLModel.objects.filter(
            model_type=self.model_type, is_active=True
        ).exclude(pk=self.pk).update(is_active=False)
        self.is_active = True
        self.save(update_fields=["is_active", "updated_at"])
