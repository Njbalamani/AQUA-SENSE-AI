from django.conf import settings
from django.db import models

from core.models import TimeStampedModel
from water_samples.models import DataOrigin


class Consumer(TimeStampedModel):
    class ConsumerType(models.TextChoices):
        RESIDENTIAL = "RESIDENTIAL", "Residential"
        COMMERCIAL = "COMMERCIAL", "Commercial"
        INDUSTRIAL = "INDUSTRIAL", "Industrial"
        AGRICULTURAL = "AGRICULTURAL", "Agricultural"
        MUNICIPAL = "MUNICIPAL", "Municipal"

    name = models.CharField(max_length=200)
    code = models.CharField(max_length=60, unique=True)
    consumer_type = models.CharField(
        max_length=24, choices=ConsumerType.choices, default=ConsumerType.MUNICIPAL
    )
    source = models.ForeignKey(
        "water_sources.WaterSource",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="consumers",
    )
    population_served = models.PositiveIntegerField(default=0)
    contact_person = models.CharField(max_length=160, blank=True)
    phone = models.CharField(max_length=40, blank=True)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )

    class Meta:
        ordering = ["name"]
        indexes = [models.Index(fields=["consumer_type", "is_active"])]

    def __str__(self):
        return f"{self.name} ({self.code})"


class ConsumptionRecord(TimeStampedModel):
    consumer = models.ForeignKey(
        Consumer, on_delete=models.CASCADE, related_name="consumption_records"
    )
    source = models.ForeignKey(
        "water_sources.WaterSource",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="consumption_records",
    )
    record_date = models.DateField(db_index=True)
    consumption_m3 = models.DecimalField(max_digits=14, decimal_places=3)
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
                fields=["consumer", "record_date"], name="unique_consumer_daily_record"
            )
        ]
        indexes = [models.Index(fields=["-record_date"]), models.Index(fields=["source"])]

    def __str__(self):
        return f"{self.consumer.code} {self.record_date}: {self.consumption_m3} m3"
