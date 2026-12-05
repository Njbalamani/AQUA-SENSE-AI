from rest_framework import serializers

from quality_monitoring.models import QualityMeasurement, QualityThreshold


class QualityMeasurementSerializer(serializers.ModelSerializer):
    sample_code = serializers.CharField(source="sample.sample_code", read_only=True)
    source_name = serializers.CharField(source="sample.source.name", read_only=True)
    source_id = serializers.IntegerField(source="sample.source.id", read_only=True)
    recorded_by_name = serializers.CharField(source="recorded_by.username", read_only=True)
    origin_display = serializers.CharField(source="get_origin_display", read_only=True)

    class Meta:
        model = QualityMeasurement
        fields = (
            "id",
            "sample",
            "sample_code",
            "source_id",
            "source_name",
            "ph",
            "turbidity_ntu",
            "dissolved_oxygen_mgl",
            "conductivity_us_cm",
            "temperature_c",
            "tds_mgl",
            "nitrate_mgl",
            "phosphate_mgl",
            "chloride_mgl",
            "hardness_mgl",
            "sulfate_mgl",
            "chloramines_mgl",
            "organic_carbon_mgl",
            "trihalomethanes_ugl",
            "extra_indicators",
            "origin",
            "origin_display",
            "measured_at",
            "recorded_by",
            "recorded_by_name",
            "lab_verified",
            "verification_notes",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "recorded_by", "created_at", "updated_at")

    def _range(self, value, low, high, label):
        if value is None:
            return value
        if not (low <= value <= high):
            raise serializers.ValidationError(f"{label} must be between {low} and {high}.")
        return value

    def validate_ph(self, value):
        return self._range(value, 0, 14, "pH")

    def validate_turbidity_ntu(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Turbidity cannot be negative.")
        return value

    def validate_dissolved_oxygen_mgl(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Dissolved oxygen cannot be negative.")
        return value

    def validate_conductivity_us_cm(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Conductivity cannot be negative.")
        return value

    def validate_temperature_c(self, value):
        return self._range(value, -5, 60, "Temperature")

    def validate_tds_mgl(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("TDS cannot be negative.")
        return value

    def validate_nitrate_mgl(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Nitrate cannot be negative.")
        return value


class QualityThresholdSerializer(serializers.ModelSerializer):
    class Meta:
        model = QualityThreshold
        fields = "__all__"
        read_only_fields = ("id", "created_at", "updated_at")
