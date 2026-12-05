from django.conf import settings
from django.db import models

from core.models import TimeStampedModel


class DataOrigin(models.TextChoices):
    USER_ENTERED = "USER_ENTERED", "User-entered field record"
    LABORATORY = "LABORATORY", "Laboratory result"
    SIMULATED_SENSOR = "SIMULATED_SENSOR", "Simulated sensor telemetry"


class WaterSample(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending analysis"
        TESTED = "TESTED", "Tested"
        VERIFIED = "VERIFIED", "Verified"
        REJECTED = "REJECTED", "Rejected"

    sample_code = models.CharField(max_length=60, unique=True)
    source = models.ForeignKey(
        "water_sources.WaterSource", on_delete=models.PROTECT, related_name="samples"
    )
    collected_at = models.DateTimeField()
    sampling_location = models.CharField(max_length=240, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    laboratory_name = models.CharField(max_length=200, blank=True)
    lab_reference = models.CharField(max_length=120, blank=True)
    origin = models.CharField(
        max_length=24, choices=DataOrigin.choices, default=DataOrigin.USER_ENTERED
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    sampled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="samples",
    )
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-collected_at"]
        indexes = [
            models.Index(fields=["source", "-collected_at"]),
            models.Index(fields=["origin"]),
            models.Index(fields=["status"]),
        ]

    def __str__(self):
        return f"{self.sample_code} @ {self.source.name}"
