from rest_framework import serializers

from distribution.models import (
    DistributionRecord,
    DistributionZone,
    SupplyInterruption,
    SupplySchedule,
)


class DistributionZoneSerializer(serializers.ModelSerializer):
    source_name = serializers.CharField(source="source.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = DistributionZone
        fields = (
            "id",
            "name",
            "code",
            "region",
            "source",
            "source_name",
            "population_served",
            "status",
            "status_display",
            "description",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")


class SupplyScheduleSerializer(serializers.ModelSerializer):
    zone_code = serializers.CharField(source="zone.code", read_only=True)
    zone_name = serializers.CharField(source="zone.name", read_only=True)

    class Meta:
        model = SupplySchedule
        fields = (
            "id",
            "zone",
            "zone_code",
            "zone_name",
            "day_of_week",
            "start_time",
            "end_time",
            "allocated_m3",
            "is_active",
            "created_at",
        )
        read_only_fields = ("id", "created_at")

    def validate(self, attrs):
        start = attrs.get("start_time")
        end = attrs.get("end_time")
        if start and end and start >= end:
            raise serializers.ValidationError({"end_time": "End time must be after start time."})
        day = attrs.get("day_of_week")
        if day is not None and not (0 <= day <= 6):
            raise serializers.ValidationError({"day_of_week": "Must be between 0 and 6."})
        return attrs


class DistributionRecordSerializer(serializers.ModelSerializer):
    zone_code = serializers.CharField(source="zone.code", read_only=True)
    zone_name = serializers.CharField(source="zone.name", read_only=True)
    source_name = serializers.CharField(source="source.name", read_only=True)
    origin_display = serializers.CharField(source="get_origin_display", read_only=True)

    class Meta:
        model = DistributionRecord
        fields = (
            "id",
            "zone",
            "zone_code",
            "zone_name",
            "source",
            "source_name",
            "record_date",
            "allocated_m3",
            "supplied_m3",
            "origin",
            "origin_display",
            "notes",
            "created_at",
        )
        read_only_fields = ("id", "created_at")

    def validate(self, attrs):
        allocated = attrs.get("allocated_m3")
        supplied = attrs.get("supplied_m3")
        if allocated is not None and supplied is not None and supplied > allocated:
            raise serializers.ValidationError(
                {"supplied_m3": "Supplied volume cannot exceed allocated volume."}
            )
        return attrs


class SupplyInterruptionSerializer(serializers.ModelSerializer):
    zone_code = serializers.CharField(source="zone.code", read_only=True)
    zone_name = serializers.CharField(source="zone.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    severity_display = serializers.CharField(source="get_severity_display", read_only=True)

    class Meta:
        model = SupplyInterruption
        fields = (
            "id",
            "zone",
            "zone_code",
            "zone_name",
            "start_time",
            "end_time",
            "reason",
            "severity",
            "severity_display",
            "status",
            "status_display",
            "estimated_affected_population",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def validate(self, attrs):
        start = attrs.get("start_time")
        end = attrs.get("end_time")
        if start and end and end <= start:
            raise serializers.ValidationError({"end_time": "End time must be after start time."})
        return attrs
