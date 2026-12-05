from rest_framework import serializers

from contamination_risk.models import ContaminationRiskPrediction


class ContaminationRiskPredictionSerializer(serializers.ModelSerializer):
    source_name = serializers.CharField(source="source.name", read_only=True)
    source_code = serializers.CharField(source="source.code", read_only=True)
    sample_code = serializers.CharField(source="sample.sample_code", read_only=True)
    measurement_id = serializers.SerializerMethodField()
    model_name = serializers.CharField(source="model.name", read_only=True)

    class Meta:
        model = ContaminationRiskPrediction
        fields = (
            "id",
            "source",
            "source_name",
            "source_code",
            "sample",
            "sample_code",
            "measurement_id",
            "risk_level",
            "risk_score",
            "probabilities",
            "contributing_factors",
            "feature_values",
            "model",
            "model_name",
            "model_version",
            "predicted_at",
            "limitations",
        )
        read_only_fields = fields

    def get_measurement_id(self, obj):
        return obj.measurement_id


class RiskPredictRequestSerializer(serializers.Serializer):
    source_id = serializers.IntegerField()
    measurement_id = serializers.IntegerField()


class RiskScoreSerializer(serializers.Serializer):
    source_id = serializers.IntegerField()
    features = serializers.DictField(child=serializers.FloatField(allow_null=True), required=False)
    ph = serializers.FloatField(required=False, allow_null=True)
    Hardness = serializers.FloatField(required=False, allow_null=True)
    Solids = serializers.FloatField(required=False, allow_null=True)
    Chloramines = serializers.FloatField(required=False, allow_null=True)
    Sulfate = serializers.FloatField(required=False, allow_null=True)
    Conductivity = serializers.FloatField(required=False, allow_null=True)
    Organic_carbon = serializers.FloatField(required=False, allow_null=True)
    Trihalomethanes = serializers.FloatField(required=False, allow_null=True)
    Turbidity = serializers.FloatField(required=False, allow_null=True)

    def to_features(self) -> dict:
        features = dict(self.validated_data.get("features") or {})
        for key in (
            "ph", "Hardness", "Solids", "Chloramines", "Sulfate",
            "Conductivity", "Organic_carbon", "Trihalomethanes", "Turbidity",
        ):
            if key in self.validated_data:
                features[key] = self.validated_data[key]
        return features
