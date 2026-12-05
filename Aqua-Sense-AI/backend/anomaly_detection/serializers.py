from rest_framework import serializers

from anomaly_detection.models import ConsumptionAnomaly


class ConsumptionAnomalySerializer(serializers.ModelSerializer):
    consumer_code = serializers.CharField(source="consumer.code", read_only=True)
    consumer_name = serializers.CharField(source="consumer.name", read_only=True)
    record_date = serializers.SerializerMethodField()
    resolved_by_name = serializers.CharField(source="resolved_by.username", read_only=True)

    class Meta:
        model = ConsumptionAnomaly
        fields = (
            "id",
            "consumer",
            "consumer_code",
            "consumer_name",
            "consumption_record",
            "record_date",
            "detected_at",
            "anomaly_type",
            "severity",
            "score",
            "method",
            "details",
            "investigation_status",
            "resolved_by",
            "resolved_by_name",
            "resolved_at",
            "notes",
            "created_at",
        )
        read_only_fields = fields

    def get_record_date(self, obj):
        record = obj.consumption_record
        return record.record_date.isoformat() if record else None
