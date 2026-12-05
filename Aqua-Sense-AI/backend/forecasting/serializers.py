from rest_framework import serializers

from forecasting.models import DemandForecast


class DemandForecastSerializer(serializers.ModelSerializer):
    source_name = serializers.CharField(source="source.name", read_only=True)
    zone_name = serializers.CharField(source="zone.name", read_only=True)
    model_name = serializers.CharField(source="model.name", read_only=True)

    class Meta:
        model = DemandForecast
        fields = (
            "id",
            "scope_type",
            "source",
            "source_name",
            "zone",
            "zone_name",
            "forecast_date",
            "predicted_m3",
            "lower_bound_m3",
            "upper_bound_m3",
            "actual_m3",
            "model",
            "model_name",
            "model_version",
            "generated_at",
            "is_synthetic_basis",
            "notes",
        )
        read_only_fields = fields


class ForecastRequestSerializer(serializers.Serializer):
    scope_type = serializers.ChoiceField(choices=["OVERALL", "SOURCE", "ZONE"], default="OVERALL")
    source_id = serializers.IntegerField(required=False)
    zone_id = serializers.IntegerField(required=False)
    horizon = serializers.IntegerField(min_value=1, max_value=60, default=14)

    def validate(self, attrs):
        scope = attrs["scope_type"]
        if scope == "SOURCE" and not attrs.get("source_id"):
            raise serializers.ValidationError({"source_id": "Required for SOURCE scope."})
        if scope == "ZONE" and not attrs.get("zone_id"):
            raise serializers.ValidationError({"zone_id": "Required for ZONE scope."})
        return attrs
