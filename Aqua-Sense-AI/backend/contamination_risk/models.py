from django.conf import settings
from django.db import models

from core.models import TimeStampedModel


class ContaminationRiskPrediction(TimeStampedModel):
    class RiskLevel(models.TextChoices):
        LOW = "LOW", "Low"
        MEDIUM = "MEDIUM", "Medium"
        HIGH = "HIGH", "High"
        CRITICAL = "CRITICAL", "Critical"

    source = models.ForeignKey(
        "water_sources.WaterSource", on_delete=models.CASCADE, related_name="risk_predictions"
    )
    measurement = models.ForeignKey(
        "quality_monitoring.QualityMeasurement",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="risk_predictions",
    )
    sample = models.ForeignKey(
        "water_samples.WaterSample",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="risk_predictions",
    )
    risk_level = models.CharField(max_length=20, choices=RiskLevel.choices)
    risk_score = models.FloatField()
    probabilities = models.JSONField(default=dict, blank=True)
    contributing_factors = models.JSONField(default=list, blank=True)
    feature_values = models.JSONField(default=dict, blank=True)
    model = models.ForeignKey(
        "ml_models.MLModel",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="risk_predictions",
    )
    model_version = models.CharField(max_length=40, blank=True)
    predicted_at = models.DateTimeField()
    limitations = models.TextField(default=settings.RISK_LIMITATIONS)

    class Meta:
        ordering = ["-predicted_at"]
        indexes = [
            models.Index(fields=["source", "-predicted_at"]),
            models.Index(fields=["risk_level"]),
        ]

    def __str__(self):
        return f"{self.source.code}: {self.risk_level} ({self.risk_score:.2f})"
