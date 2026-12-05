from django.conf import settings
from django.db import models

from core.models import TimeStampedModel


class WaterSource(TimeStampedModel):
    class SourceType(models.TextChoices):
        RESERVOIR = "RESERVOIR", "Reservoir"
        RIVER = "RIVER", "River"
        LAKE = "LAKE", "Lake"
        GROUNDWATER = "GROUNDWATER", "Groundwater"
        TREATMENT_FACILITY = "TREATMENT_FACILITY", "Treatment Facility"

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        INACTIVE = "INACTIVE", "Inactive"
        MAINTENANCE = "MAINTENANCE", "Under Maintenance"
        DECOMMISSIONED = "DECOMMISSIONED", "Decommissioned"

    name = models.CharField(max_length=200)
    code = models.CharField(max_length=40, unique=True)
    source_type = models.CharField(max_length=32, choices=SourceType.choices)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    region = models.CharField(max_length=120, blank=True)
    address = models.TextField(blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    capacity_m3 = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    daily_capacity_m3 = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    treatment_method = models.CharField(max_length=200, blank=True)
    established_date = models.DateField(null=True, blank=True)
    description = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_sources",
    )

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["source_type", "status"]),
            models.Index(fields=["region"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"


class SourceStatusHistory(TimeStampedModel):
    source = models.ForeignKey(
        WaterSource, on_delete=models.CASCADE, related_name="status_history"
    )
    status = models.CharField(max_length=20, choices=WaterSource.Status.choices)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "source status history"

    def __str__(self):
        return f"{self.source.code}: {self.status}"
