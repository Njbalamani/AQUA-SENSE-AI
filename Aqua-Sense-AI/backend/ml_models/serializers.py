from rest_framework import serializers

from ml_models.models import MLModel


class MLModelSerializer(serializers.ModelSerializer):
    model_type_display = serializers.CharField(source="get_model_type_display", read_only=True)
    trained_by = serializers.CharField(source="created_by.username", read_only=True)
    prediction_counts = serializers.SerializerMethodField()

    class Meta:
        model = MLModel
        fields = (
            "id",
            "name",
            "model_type",
            "model_type_display",
            "version",
            "algorithm",
            "artifact_path",
            "preprocessing_path",
            "metrics",
            "params",
            "dataset_name",
            "dataset_source",
            "dataset_license",
            "training_rows",
            "test_rows",
            "feature_names",
            "class_labels",
            "is_active",
            "trained_at",
            "trained_by",
            "notes",
            "limitations",
            "prediction_counts",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_prediction_counts(self, obj):
        return {
            "quality_predictions": obj.quality_predictions.count(),
            "risk_predictions": obj.risk_predictions.count(),
            "demand_forecasts": obj.demand_forecasts.count(),
        }
