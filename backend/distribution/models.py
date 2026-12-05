from django.conf import settings
from django.db import models

from core.models import TimeStampedModel
from water_samples.models import DataOrigin


class DistributionZone(TimeStampedModel):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        PARTIAL = "PARTIAL", "Partial service"
        SUSPENDED = "SUSPENDED", "Suspended"
        MAINTENANCE = "MAINTENANCE", "Maintenance"

    name = models.CharField(max_length=200)
    code = models.CharField(max_length=40, unique=True)
    region = models.CharField(max_length=120, blank=True)
    source = models.ForeignKey(
        "water_sources.WaterSource",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="distribution_zones",
    )
    population_served = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.code})"


class SupplySchedule(TimeStampedModel):
    zone = models.ForeignKey(
        DistributionZone, on_delete=models.CASCADE, related_name="schedules"
    )
    day_of_week = models.PositiveSmallIntegerField(
        help_text="0=Monday ... 6=Sunday"
    )
    start_time = models.TimeField()
    end_time = models.TimeField()
    allocated_m3 = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["zone", "day_of_week", "start_time"]
        constraints = [
            models.UniqueConstraint(
                fields=["zone", "day_of_week", "start_time"],
                name="unique_zone_schedule_slot",
            )
        ]

    def __str__(self):
        return f"{self.zone.code} D{self.day_of_week} {self.start_time}-{self.end_time}"


class DistributionRecord(TimeStampedModel):
    zone = models.ForeignKey(
        DistributionZone, on_delete=models.CASCADE, related_name="distribution_records"
    )
    source = models.ForeignKey(
        "water_sources.WaterSource",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="distribution_records",
    )
    record_date = models.DateField(db_index=True)
    allocated_m3 = models.DecimalField(max_digits=14, decimal_places=2)
    supplied_m3 = models.DecimalField(max_digits=14, decimal_places=2)
    origin = models.CharField(
        max_length=24, choices=DataOrigin.choices, default=DataOrigin.USER_ENTERED
    )
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )

    class Meta:
        ordering = ["-record_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["zone", "record_date"], name="unique_zone_daily_distribution"
            )
        ]
        indexes = [models.Index(fields=["-record_date"])]

    def __str__(self):
        return f"{self.zone.code} {self.record_date}: {self.supplied_m3} m3"


class SupplyInterruption(TimeStampedModel):
    class Status(models.TextChoices):
        PLANNED = "PLANNED", "Planned"
        ONGOING = "ONGOING", "Ongoing"
        RESOLVED = "RESOLVED", "Resolved"

    class Severity(models.TextChoices):
        LOW = "LOW", "Low"
        MEDIUM = "MEDIUM", "Medium"
        HIGH = "HIGH", "High"
        CRITICAL = "CRITICAL", "Critical"

    zone = models.ForeignKey(
        DistributionZone, on_delete=models.CASCADE, related_name="interruptions"
    )
    start_time = models.DateTimeField()
    end_time = models.DateTimeField(null=True, blank=True)
    reason = models.TextField()
    severity = models.CharField(max_length=20, choices=Severity.choices, default=Severity.MEDIUM)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ONGOING)
    estimated_affected_population = models.PositiveIntegerField(default=0)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-start_time"]

    def __str__(self):
        return f"{self.zone.code} interruption ({self.status})"
