from rest_framework import serializers

from water_sources.models import SourceStatusHistory, WaterSource


class SourceStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source="changed_by.username", read_only=True)

    class Meta:
        model = SourceStatusHistory
        fields = ("id", "status", "changed_by", "changed_by_name", "notes", "created_at")
        read_only_fields = ("id", "changed_by", "created_at")


class WaterSourceSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.username", read_only=True)
    sample_count = serializers.IntegerField(source="samples.count", read_only=True)
    source_type_display = serializers.CharField(source="get_source_type_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = WaterSource
        fields = (
            "id",
            "name",
            "code",
            "source_type",
            "source_type_display",
            "status",
            "status_display",
            "region",
            "address",
            "latitude",
            "longitude",
            "capacity_m3",
            "daily_capacity_m3",
            "treatment_method",
            "established_date",
            "description",
            "created_by",
            "created_by_name",
            "sample_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_by", "created_at", "updated_at")

    def validate_capacity_m3(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Capacity cannot be negative.")
        return value

    def validate_latitude(self, value):
        if value is not None and not (-90 <= float(value) <= 90):
            raise serializers.ValidationError("Latitude must be between -90 and 90.")
        return value

    def validate_longitude(self, value):
        if value is not None and not (-180 <= float(value) <= 180):
            raise serializers.ValidationError("Longitude must be between -180 and 180.")
        return value
