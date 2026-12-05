from django.conf import settings
from django.db import models

from core.models import TimeStampedModel
from water_samples.models import DataOrigin


class QualityMeasurement(TimeStampedModel):
    """A set of water quality observations for a single sample.

    All parameter fields are nullable because laboratories report different
    panels. The AI pipeline imputes missing numeric values using medians learned
    only from the training split (no leakage).
    """

    sample = models.OneToOneField(
        "water_samples.WaterSample",
        on_delete=models.CASCADE,
        related_name="measurement",
    )
    ph = models.FloatField(null=True, blank=True)
    turbidity_ntu = models.FloatField(null=True, blank=True)
    dissolved_oxygen_mgl = models.FloatField(null=True, blank=True)
    conductivity_us_cm = models.FloatField(null=True, blank=True)
    temperature_c = models.FloatField(null=True, blank=True)
    tds_mgl = models.FloatField(null=True, blank=True)
    nitrate_mgl = models.FloatField(null=True, blank=True)
    phosphate_mgl = models.FloatField(null=True, blank=True)
    chloride_mgl = models.FloatField(null=True, blank=True)
    hardness_mgl = models.FloatField(null=True, blank=True)
    sulfate_mgl = models.FloatField(null=True, blank=True)
    chloramines_mgl = models.FloatField(null=True, blank=True)
    organic_carbon_mgl = models.FloatField(null=True, blank=True)
    trihalomethanes_ugl = models.FloatField(null=True, blank=True)
    extra_indicators = models.JSONField(default=dict, blank=True)
    origin = models.CharField(
        max_length=24, choices=DataOrigin.choices, default=DataOrigin.LABORATORY
    )
    measured_at = models.DateTimeField()
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="measurements",
    )
    lab_verified = models.BooleanField(default=False)
    verification_notes = models.TextField(blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-measured_at"]
        indexes = [
            models.Index(fields=["measured_at"]),
            models.Index(fields=["origin"]),
        ]

    def __str__(self):
        return f"Measurement for {self.sample.sample_code}"

    @property
    def feature_payload(self) -> dict:
        """Feature mapping used by the potability classifier.

        Names follow the public water-potability dataset so the same training
        pipeline can be reused at inference time.
        """
        return {
            "ph": self.ph,
            "Hardness": self.hardness_mgl,
            "Solids": self.tds_mgl,
            "Chloramines": self.chloramines_mgl,
            "Sulfate": self.sulfate_mgl,
            "Conductivity": self.conductivity_us_cm,
            "Organic_carbon": self.organic_carbon_mgl,
            "Trihalomethanes": self.trihalomethanes_ugl,
            "Turbidity": self.turbidity_ntu,
        }

    def contributing_measurements(self) -> dict:
        """Normalised measurement values for human-readable explanations."""
        return {
            "pH": self.ph,
            "Turbidity (NTU)": self.turbidity_ntu,
            "Dissolved Oxygen (mg/L)": self.dissolved_oxygen_mgl,
            "Electrical Conductivity (uS/cm)": self.conductivity_us_cm,
            "Temperature (C)": self.temperature_c,
            "Total Dissolved Solids (mg/L)": self.tds_mgl,
            "Nitrate (mg/L)": self.nitrate_mgl,
        }


class QualityThreshold(TimeStampedModel):
    """Reference thresholds for display only; not used as model labels."""

    parameter = models.CharField(max_length=80)
    unit = models.CharField(max_length=40, blank=True)
    min_value = models.FloatField(null=True, blank=True)
    max_value = models.FloatField(null=True, blank=True)
    reference = models.CharField(max_length=200, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["parameter"]
        constraints = [
            models.UniqueConstraint(
                fields=["parameter", "reference"], name="unique_parameter_reference"
            )
        ]

    def __str__(self):
        return f"{self.parameter} ({self.reference})"
