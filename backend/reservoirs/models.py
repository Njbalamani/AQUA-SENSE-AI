from decimal import Decimal

from django.conf import settings
from django.db import models

from core.models import TimeStampedModel
from water_samples.models import DataOrigin


class Reservoir(TimeStampedModel):
    class Status(models.TextChoices):
        OPERATIONAL = "OPERATIONAL", "Operational"
        LOW = "LOW", "Low level"
        CRITICAL = "CRITICAL", "Critical level"
        MAINTENANCE = "MAINTENANCE", "Maintenance"
        OFFLINE = "OFFLINE", "Offline"

    name = models.CharField(max_length=200)
    code = models.CharField(max_length=40, unique=True)
    source = models.ForeignKey(
        "water_sources.WaterSource",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reservoirs",
    )
    capacity_m3 = models.DecimalField(max_digits=16, decimal_places=2)
    dead_storage_m3 = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    max_level_m = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    current_level_m = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    low_level_threshold_pct = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("20.00")
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPERATIONAL)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.code})"

    def latest_record(self):
        return self.level_records.order_by("-recorded_at").first()

    def utilization_pct(self):
        record = self.latest_record()
        if record and self.capacity_m3:
            return round(float(record.storage_m3) / float(self.capacity_m3) * 100, 2)
        if self.current_level_m and self.max_level_m:
            return round(float(self.current_level_m) / float(self.max_level_m) * 100, 2)
        return None


class ReservoirLevelRecord(TimeStampedModel):
    reservoir = models.ForeignKey(
        Reservoir, on_delete=models.CASCADE, related_name="level_records"
    )
    recorded_at = models.DateTimeField(db_index=True)
    level_m = models.DecimalField(max_digits=8, decimal_places=2)
    storage_m3 = models.DecimalField(max_digits=16, decimal_places=2)
    inflow_m3 = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    outflow_m3 = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    data_origin = models.CharField(
        max_length=24,
        choices=DataOrigin.choices,
        default=DataOrigin.SIMULATED_SENSOR,
        help_text="Simulated telemetry is explicitly labelled.",
    )
    is_simulated = models.BooleanField(default=True)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-recorded_at"]
        indexes = [models.Index(fields=["reservoir", "-recorded_at"])]

    def __str__(self):
        return f"{self.reservoir.code} {self.recorded_at:%Y-%m-%d} {self.storage_m3} m3"
