from rest_framework import serializers

from quality_prediction.models import QualityPrediction


class QualityPredictionSerializer(serializers.ModelSerializer):
    sample_code = serializers.CharField(source="sample.sample_code", read_only=True)
    source_name = serializers.CharField(source="sample.source.name", read_only=True)
    measurement_id = serializers.IntegerField(source="measurement.id", read_only=True)
    model_name = serializers.CharField(source="model.name", read_only=True)

    class Meta:
        model = QualityPrediction
        fields = (
            "id",
            "measurement_id",
            "sample",
            "sample_code",
            "source_name",
            "predicted_class",
            "predicted_label",
            "confidence",
            "probabilities",
            "contributing_features",
            "feature_values",
            "model",
            "model_name",
            "model_version",
            "predicted_at",
        )
        read_only_fields = fields


class PredictRequestSerializer(serializers.Serializer):
    measurement_id = serializers.IntegerField()


class FeatureScoreSerializer(serializers.Serializer):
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
