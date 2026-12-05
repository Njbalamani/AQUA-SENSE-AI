from decimal import Decimal

from rest_framework import serializers

from reservoirs.models import Reservoir, ReservoirLevelRecord


class ReservoirLevelRecordSerializer(serializers.ModelSerializer):
    reservoir_code = serializers.CharField(source="reservoir.code", read_only=True)
    reservoir_name = serializers.CharField(source="reservoir.name", read_only=True)
    origin_display = serializers.CharField(source="get_data_origin_display", read_only=True)

    class Meta:
        model = ReservoirLevelRecord
        fields = (
            "id",
            "reservoir",
            "reservoir_code",
            "reservoir_name",
            "recorded_at",
            "level_m",
            "storage_m3",
            "inflow_m3",
            "outflow_m3",
            "data_origin",
            "origin_display",
            "is_simulated",
            "notes",
            "created_at",
        )
        read_only_fields = ("id", "created_at")

    def validate(self, attrs):
        for field in ("level_m", "storage_m3"):
            value = attrs.get(field)
            if value is not None and value < 0:
                raise serializers.ValidationError({field: "Value cannot be negative."})
        for field in ("inflow_m3", "outflow_m3"):
            value = attrs.get(field)
            if value is not None and value < 0:
                raise serializers.ValidationError({field: "Value cannot be negative."})
        origin = attrs.get("data_origin")
        simulated = attrs.get("is_simulated")
        if origin == "SIMULATED_SENSOR" and simulated is False:
            raise serializers.ValidationError(
                {"is_simulated": "Simulated telemetry must be labelled as simulated."}
            )
        if origin in {"USER_ENTERED", "LABORATORY"} and simulated is True:
            raise serializers.ValidationError(
                {"is_simulated": "Manually entered records cannot be flagged simulated."}
            )
        return attrs


class ReservoirSerializer(serializers.ModelSerializer):
    source_name = serializers.CharField(source="source.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    utilization_pct = serializers.SerializerMethodField()
    latest_record = serializers.SerializerMethodField()

    class Meta:
        model = Reservoir
        fields = (
            "id",
            "name",
            "code",
            "source",
            "source_name",
            "capacity_m3",
            "dead_storage_m3",
            "max_level_m",
            "current_level_m",
            "low_level_threshold_pct",
            "status",
            "status_display",
            "latitude",
            "longitude",
            "utilization_pct",
            "latest_record",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def get_utilization_pct(self, obj):
        return obj.utilization_pct()

    def get_latest_record(self, obj):
        record = obj.latest_record()
        if not record:
            return None
        return {
            "id": record.id,
            "recorded_at": record.recorded_at.isoformat(),
            "level_m": float(record.level_m),
            "storage_m3": float(record.storage_m3),
            "is_simulated": record.is_simulated,
            "data_origin": record.data_origin,
        }

    def validate_capacity_m3(self, value):
        if value <= 0:
            raise serializers.ValidationError("Capacity must be greater than zero.")
        return value
