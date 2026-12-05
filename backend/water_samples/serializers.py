from datetime import timedelta
from uuid import uuid4

from django.utils import timezone
from rest_framework import serializers

from water_samples.models import WaterSample


class WaterSampleSerializer(serializers.ModelSerializer):
    sample_code = serializers.CharField(required=False, allow_blank=True)
    source_name = serializers.CharField(source="source.name", read_only=True)
    source_code = serializers.CharField(source="source.code", read_only=True)
    source_type = serializers.CharField(source="source.source_type", read_only=True)
    sampled_by_name = serializers.CharField(source="sampled_by.username", read_only=True)
    origin_display = serializers.CharField(source="get_origin_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    measurement_id = serializers.SerializerMethodField()
    has_measurement = serializers.SerializerMethodField()

    class Meta:
        model = WaterSample
        fields = (
            "id",
            "sample_code",
            "source",
            "source_name",
            "source_code",
            "source_type",
            "collected_at",
            "sampling_location",
            "latitude",
            "longitude",
            "laboratory_name",
            "lab_reference",
            "origin",
            "origin_display",
            "status",
            "status_display",
            "sampled_by",
            "sampled_by_name",
            "measurement_id",
            "has_measurement",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "sampled_by", "created_at", "updated_at")

    def get_measurement_id(self, obj):
        measurement = getattr(obj, "measurement", None)
        return measurement.id if measurement else None

    def get_has_measurement(self, obj):
        return hasattr(obj, "measurement")

    def validate_collected_at(self, value):
        if value > timezone.now() + timedelta(hours=1):
            raise serializers.ValidationError("Collection time cannot be in the future.")
        return value

    def validate(self, attrs):
        code = attrs.get("sample_code")
        if code:
            attrs["sample_code"] = code.strip().upper()
        return attrs

    def create(self, validated_data):
        if not validated_data.get("sample_code"):
            validated_data["sample_code"] = (
                f"SMP-{timezone.now():%Y%m%d}-{uuid4().hex[:6].upper()}"
            )
        return super().create(validated_data)
