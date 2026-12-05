from django.conf import settings
from django.db import models

from core.models import TimeStampedModel


class ConsumptionAnomaly(TimeStampedModel):
    class Type(models.TextChoices):
        SPIKE = "SPIKE", "Consumption spike"
        DROP = "DROP", "Consumption drop"
        UNUSUAL = "UNUSUAL", "Unusual pattern"

    class Severity(models.TextChoices):
        LOW = "LOW", "Low"
        MEDIUM = "MEDIUM", "Medium"
        HIGH = "HIGH", "High"
        CRITICAL = "CRITICAL", "Critical"

    class InvestigationStatus(models.TextChoices):
        OPEN = "OPEN", "Open"
        INVESTIGATING = "INVESTIGATING", "Investigating"
        RESOLVED = "RESOLVED", "Resolved"
        DISMISSED = "DISMISSED", "Dismissed"

    consumer = models.ForeignKey(
        "consumption.Consumer", on_delete=models.CASCADE, related_name="anomalies"
    )
    consumption_record = models.ForeignKey(
        "consumption.ConsumptionRecord",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="anomalies",
    )
    detected_at = models.DateTimeField()
    anomaly_type = models.CharField(max_length=20, choices=Type.choices)
    severity = models.CharField(max_length=20, choices=Severity.choices)
    score = models.FloatField(help_text="Higher means more anomalous.")
    method = models.CharField(max_length=40, default="ISOLATION_FOREST")
    details = models.JSONField(default=dict, blank=True)
    investigation_status = models.CharField(
        max_length=20, choices=InvestigationStatus.choices, default=InvestigationStatus.OPEN
    )
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    resolved_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-detected_at"]
        indexes = [
            models.Index(fields=["consumer", "-detected_at"]),
            models.Index(fields=["severity", "investigation_status"]),
        ]

    def __str__(self):
        return f"{self.consumer.code}: {self.anomaly_type} ({self.severity})"
