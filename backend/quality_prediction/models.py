from django.db import models

from core.models import TimeStampedModel


class QualityPrediction(TimeStampedModel):
    measurement = models.ForeignKey(
        "quality_monitoring.QualityMeasurement",
        on_delete=models.CASCADE,
        related_name="quality_predictions",
    )
    sample = models.ForeignKey(
        "water_samples.WaterSample",
        on_delete=models.CASCADE,
        related_name="quality_predictions",
    )
    predicted_class = models.CharField(max_length=40)
    predicted_label = models.CharField(max_length=80)
    confidence = models.FloatField()
    probabilities = models.JSONField(default=dict, blank=True)
    contributing_features = models.JSONField(default=list, blank=True)
    feature_values = models.JSONField(default=dict, blank=True)
    model = models.ForeignKey(
        "ml_models.MLModel",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="quality_predictions",
    )
    model_version = models.CharField(max_length=40, blank=True)
    predicted_at = models.DateTimeField()

    class Meta:
        ordering = ["-predicted_at"]
        indexes = [models.Index(fields=["-predicted_at"]), models.Index(fields=["predicted_class"])]

    def __str__(self):
        return f"{self.predicted_label} ({self.confidence:.2f})"
