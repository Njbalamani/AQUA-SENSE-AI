from django.db import models

from core.models import TimeStampedModel


class DemandForecast(TimeStampedModel):
    class ScopeType(models.TextChoices):
        OVERALL = "OVERALL", "Overall network"
        SOURCE = "SOURCE", "Water source"
        ZONE = "ZONE", "Distribution zone"

    scope_type = models.CharField(max_length=20, choices=ScopeType.choices)
    source = models.ForeignKey(
        "water_sources.WaterSource",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="demand_forecasts",
    )
    zone = models.ForeignKey(
        "distribution.DistributionZone",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="demand_forecasts",
    )
    forecast_date = models.DateField(db_index=True)
    predicted_m3 = models.DecimalField(max_digits=14, decimal_places=3)
    lower_bound_m3 = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    upper_bound_m3 = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    actual_m3 = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    model = models.ForeignKey(
        "ml_models.MLModel",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="demand_forecasts",
    )
    model_version = models.CharField(max_length=40, blank=True)
    generated_at = models.DateTimeField()
    is_synthetic_basis = models.BooleanField(
        default=False,
        help_text="True if the forecasting model was trained on a documented synthetic dataset.",
    )
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["forecast_date"]
        indexes = [models.Index(fields=["scope_type", "forecast_date"])]
        constraints = [
            models.UniqueConstraint(
                fields=["scope_type", "source", "zone", "forecast_date"],
                name="unique_scope_forecast_date",
            )
        ]

    def __str__(self):
        return f"{self.scope_type} {self.forecast_date}: {self.predicted_m3} m3"
