from django.utils import timezone
from rest_framework import serializers

from consumption.models import Consumer, ConsumptionRecord


class ConsumerSerializer(serializers.ModelSerializer):
    source_name = serializers.CharField(source="source.name", read_only=True)
    consumer_type_display = serializers.CharField(
        source="get_consumer_type_display", read_only=True
    )
    record_count = serializers.IntegerField(source="consumption_records.count", read_only=True)

    class Meta:
        model = Consumer
        fields = (
            "id",
            "name",
            "code",
            "consumer_type",
            "consumer_type_display",
            "source",
            "source_name",
            "population_served",
            "contact_person",
            "phone",
            "email",
            "address",
            "is_active",
            "record_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def validate_population_served(self, value):
        if value < 0:
            raise serializers.ValidationError("Population served cannot be negative.")
        return value


class ConsumptionRecordSerializer(serializers.ModelSerializer):
    consumer_code = serializers.CharField(source="consumer.code", read_only=True)
    consumer_name = serializers.CharField(source="consumer.name", read_only=True)
    source_name = serializers.CharField(source="source.name", read_only=True)
    origin_display = serializers.CharField(source="get_origin_display", read_only=True)

    class Meta:
        model = ConsumptionRecord
        fields = (
            "id",
            "consumer",
            "consumer_code",
            "consumer_name",
            "source",
            "source_name",
            "record_date",
            "consumption_m3",
            "origin",
            "origin_display",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def validate_consumption_m3(self, value):
        if value < 0:
            raise serializers.ValidationError("Consumption cannot be negative.")
        return value

    def validate_record_date(self, value):
        if value > timezone.now().date():
            raise serializers.ValidationError("Consumption date cannot be in the future.")
        return value

    def validate(self, attrs):
        consumer = attrs.get("consumer") or getattr(self.instance, "consumer", None)
        record_date = attrs.get("record_date") or getattr(self.instance, "record_date", None)
        if consumer and record_date:
            existing = ConsumptionRecord.objects.filter(
                consumer=consumer, record_date=record_date
            )
            if self.instance:
                existing = existing.exclude(pk=self.instance.pk)
            if existing.exists():
                raise serializers.ValidationError(
                    {"record_date": "A consumption record already exists for this consumer/date."}
                )
        return attrs
