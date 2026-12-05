"""Seed a coherent demonstration dataset.

All consumption and reservoir telemetry created here is SIMULATED and labelled
as such (origin=SIMULATED_SENSOR, is_simulated=True). Quality samples are
synthetic demonstration records, not real laboratory results.
"""
import random
from datetime import time as dt_time, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from consumption.models import Consumer, ConsumptionRecord
from distribution.models import (
    DistributionRecord,
    DistributionZone,
    SupplyInterruption,
    SupplySchedule,
)
from ml_models.models import MLModel
from notifications.models import Notification
from notifications.services import notify
from quality_monitoring.models import QualityMeasurement, QualityThreshold
from quality_prediction.services import predict_for_measurement as predict_quality_for_measurement
from contamination_risk.services import predict_for_measurement as predict_risk_for_measurement
from reservoirs.models import Reservoir, ReservoirLevelRecord
from water_samples.models import DataOrigin, WaterSample
from water_sources.models import WaterSource

DEMO_PASSWORD = "AquaSense@2026"


class Command(BaseCommand):
    help = "Seed demo users, sources, samples, measurements, consumption, reservoirs, distribution."

    def add_arguments(self, parser):
        parser.add_argument("--skip-ml", action="store_true", help="Do not train or run models.")
        parser.add_argument("--skip-predictions", action="store_true", help="Do not run predictions.")

    def handle(self, *args, **options):
        rng = random.Random(42)
        User = get_user_model()

        def ensure_user(username, email, role, first, last, **extra):
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "email": email,
                    "role": role,
                    "first_name": first,
                    "last_name": last,
                    **extra,
                },
            )
            if created:
                user.set_password(DEMO_PASSWORD)
                user.save()
            else:
                changed = False
                if user.role != role and not user.is_superuser:
                    user.role = role
                    changed = True
                if user.email != email:
                    user.email = email
                    changed = True
                if changed:
                    user.save()
            return user

        superadmin = ensure_user(
            "superadmin", "superadmin@aquasense.local", "SUPER_ADMIN", "Ava", "Director",
            is_staff=True, is_superuser=True,
        )
        dept = ensure_user("deptadmin", "dept@aquasense.local", "DEPT_ADMIN", "Noah", "Rivers")
        analyst = ensure_user("analyst", "analyst@aquasense.local", "ENV_ANALYST", "Maya", "Green")
        inspector = ensure_user(
            "inspector", "inspector@aquasense.local", "QUALITY_INSPECTOR", "Liam", "Stone"
        )
        facility = ensure_user(
            "facility", "facility@aquasense.local", "FACILITY_MANAGER", "Sofia", "Wells"
        )
        operator = ensure_user(
            "operator", "operator@aquasense.local", "FIELD_OPERATOR", "Ethan", "Field"
        )

        from users.models import Profile

        for user, title, department in (
            (superadmin, "Super Administrator", "Executive"),
            (dept, "Water Department Administrator", "Water Department"),
            (analyst, "Environmental Analyst", "Environment"),
            (inspector, "Quality Inspector", "Laboratory"),
            (facility, "Facility Manager", "Operations"),
            (operator, "Field Operator", "Field Services"),
        ):
            Profile.objects.get_or_create(
                user=user, defaults={"job_title": title, "department": department}
            )

        if not QualityThreshold.objects.exists():
            threshold_data = [
                ("pH", "", 6.5, 8.5, "WHO Guidelines (reference only)"),
                ("Turbidity", "NTU", 0, 5, "WHO Guidelines (reference only)"),
                ("Dissolved Oxygen", "mg/L", 5, None, "Environmental reference (not regulatory)"),
                ("Total Dissolved Solids", "mg/L", 0, 1000, "WHO Guidelines (reference only)"),
                ("Electrical Conductivity", "uS/cm", 0, 1500, "Environmental reference (not regulatory)"),
                ("Nitrate", "mg/L", 0, 50, "WHO Guidelines (reference only)"),
            ]
            for parameter, unit, low, high, reference in threshold_data:
                QualityThreshold.objects.create(
                    parameter=parameter, unit=unit, min_value=low, max_value=high,
                    reference=reference,
                )

        source_configs = [
            ("North Ridge Reservoir", "WS-RES-01", "RESERVOIR", "North", 4_500_000, 28.5, 24.0, ""),
            ("Cedar River Intake", "WS-RIV-01", "RIVER", "East", 2_000_000, 12.0, 10.5, ""),
            ("Blue Lake Supply", "WS-LAK-01", "LAKE", "West", 3_200_000, 16.0, 14.0, ""),
            ("Pine Groundwater Field", "WS-GW-01", "GROUNDWATER", "South", 900_000, 9.0, 8.2, ""),
            ("Central Treatment Plant", "WS-TF-01", "TREATMENT_FACILITY", "Central", 600_000, 6.0, 5.6, "Conventional coagulation + filtration + chlorination"),
        ]
        sources = {}
        for name, code, source_type, region, capacity, daily, _level, treatment in source_configs:
            source, created = WaterSource.objects.get_or_create(
                code=code,
                defaults={
                    "name": name,
                    "source_type": source_type,
                    "region": region,
                    "capacity_m3": Decimal(str(capacity)),
                    "daily_capacity_m3": Decimal(str(daily)),
                    "treatment_method": treatment,
                    "status": "ACTIVE",
                    "created_by": dept,
                    "latitude": Decimal(str(round(rng.uniform(24.0, 36.0), 6))),
                    "longitude": Decimal(str(round(rng.uniform(-118.0, -80.0), 6))),
                },
            )
            sources[code] = source

        sample_sources = [
            sources["WS-RES-01"], sources["WS-RIV-01"], sources["WS-LAK-01"],
            sources["WS-GW-01"], sources["WS-TF-01"],
        ]
        now = timezone.now()
        for index in range(14):
            code = f"SMP-DEMO-{index + 1:03d}"
            source = sample_sources[index % len(sample_sources)]
            collected = now - timedelta(days=32 - index * 2, hours=rng.randint(0, 8))
            origin = DataOrigin.LABORATORY
            if index in {5, 11}:
                origin = DataOrigin.SIMULATED_SENSOR
            elif index in {2, 8}:
                origin = DataOrigin.USER_ENTERED
            sample, created = WaterSample.objects.get_or_create(
                sample_code=code,
                defaults={
                    "source": source,
                    "collected_at": collected,
                    "sampling_location": f"{source.name} - intake point {index % 3 + 1}",
                    "laboratory_name": "AquaSense Demo Laboratory" if origin == DataOrigin.LABORATORY else "",
                    "origin": origin,
                    "status": "TESTED",
                    "sampled_by": inspector,
                    "notes": "Demonstration sample. Quality values are synthetic, not real results.",
                },
            )
            if hasattr(sample, "measurement"):
                continue

            if index in {3, 9, 13}:
                values = dict(
                    ph=rng.uniform(8.9, 9.8), turbidity_ntu=rng.uniform(8, 18),
                    dissolved_oxygen_mgl=rng.uniform(2.0, 4.2), conductivity_us_cm=rng.uniform(1200, 1800),
                    temperature_c=rng.uniform(24, 31), tds_mgl=rng.uniform(950, 1400),
                    nitrate_mgl=rng.uniform(40, 65), phosphate_mgl=rng.uniform(1.5, 4.0),
                    chloride_mgl=rng.uniform(180, 320), hardness_mgl=rng.uniform(280, 420),
                    sulfate_mgl=rng.uniform(380, 560), chloramines_mgl=rng.uniform(5, 9),
                    organic_carbon_mgl=rng.uniform(18, 26), trihalomethanes_ugl=rng.uniform(90, 140),
                )
            elif index in {6, 10}:
                values = dict(
                    ph=rng.uniform(8.2, 8.8), turbidity_ntu=rng.uniform(4.5, 7.5),
                    dissolved_oxygen_mgl=rng.uniform(4.3, 5.6), conductivity_us_cm=rng.uniform(750, 1000),
                    temperature_c=rng.uniform(22, 27), tds_mgl=rng.uniform(650, 850),
                    nitrate_mgl=rng.uniform(22, 34), phosphate_mgl=rng.uniform(0.6, 1.4),
                    chloride_mgl=rng.uniform(120, 200), hardness_mgl=rng.uniform(220, 300),
                    sulfate_mgl=rng.uniform(280, 360), chloramines_mgl=rng.uniform(3.5, 5.0),
                    organic_carbon_mgl=rng.uniform(14, 19), trihalomethanes_ugl=rng.uniform(70, 95),
                )
            else:
                values = dict(
                    ph=rng.uniform(6.7, 7.8), turbidity_ntu=rng.uniform(0.4, 3.2),
                    dissolved_oxygen_mgl=rng.uniform(5.8, 8.6), conductivity_us_cm=rng.uniform(260, 620),
                    temperature_c=rng.uniform(17, 25), tds_mgl=rng.uniform(180, 480),
                    nitrate_mgl=rng.uniform(1.5, 10), phosphate_mgl=rng.uniform(0.05, 0.4),
                    chloride_mgl=rng.uniform(30, 95), hardness_mgl=rng.uniform(110, 220),
                    sulfate_mgl=rng.uniform(90, 240), chloramines_mgl=rng.uniform(1.5, 3.5),
                    organic_carbon_mgl=rng.uniform(8, 15), trihalomethanes_ugl=rng.uniform(35, 75),
                )
            QualityMeasurement.objects.create(
                sample=sample,
                **{key: round(value, 3) for key, value in values.items()},
                origin=origin,
                measured_at=collected + timedelta(hours=3),
                recorded_by=inspector,
                lab_verified=origin == DataOrigin.LABORATORY,
                verification_notes="Demo verification flag." if origin == DataOrigin.LABORATORY else "",
                notes="Synthetic demonstration measurement (seed_demo).",
            )

        consumer_configs = [
            ("Riverside Municipal District", "CON-DEMO-001", "MUNICIPAL", 9000, 4200),
            ("Harbor Commercial Park", "CON-DEMO-002", "COMMERCIAL", 2200, 1800),
            ("Northgate Residences", "CON-DEMO-003", "RESIDENTIAL", 6400, 950),
            ("Industrial Metals Plant", "CON-DEMO-004", "INDUSTRIAL", 700, 6800),
            ("Green Valley Farms", "CON-DEMO-005", "AGRICULTURAL", 300, 5200),
            ("Lakeside Hotels", "CON-DEMO-006", "COMMERCIAL", 1200, 1100),
            ("East End Apartments", "CON-DEMO-007", "RESIDENTIAL", 3900, 620),
            ("South Clinic Campus", "CON-DEMO-008", "COMMERCIAL", 800, 480),
        ]
        consumers = []
        for consumer_index, (name, code, consumer_type, population, base) in enumerate(consumer_configs):
            consumer, _ = Consumer.objects.get_or_create(
                code=code,
                defaults={
                    "name": name,
                    "consumer_type": consumer_type,
                    "source": sample_sources[consumer_index % len(sample_sources)],
                    "population_served": population,
                    "contact_person": f"Contact {code[-3:]}",
                    "email": f"{code.lower()}@example.local",
                    "address": f"{name}, AquaSense demo region",
                    "created_by": facility,
                },
            )
            consumers.append((consumer, base))

        today = timezone.now().date()
        weekly = [0.94, 0.97, 1.0, 1.02, 1.06, 1.1, 1.03]
        created_records = 0
        for consumer_index, (consumer, base) in enumerate(consumers):
            existing = set(
                consumer.consumption_records.values_list("record_date", flat=True)
            )
            batch = []
            for day_offset in range(75):
                record_date = today - timedelta(days=day_offset)
                if record_date in existing:
                    continue
                factor = weekly[record_date.weekday()] * rng.uniform(0.9, 1.1)
                value = base * factor
                if consumer_index == 0 and day_offset in {9, 34}:
                    value *= 3.6
                if consumer_index == 2 and day_offset == 18:
                    value *= 0.18
                if consumer_index == 4 and day_offset in {12, 40}:
                    value *= 2.9
                batch.append(
                    ConsumptionRecord(
                        consumer=consumer,
                        source=consumer.source,
                        record_date=record_date,
                        consumption_m3=Decimal(str(round(value, 3))),
                        origin=DataOrigin.SIMULATED_SENSOR,
                        notes=(
                            "SIMULATED consumption record generated by seed_demo. "
                            "Not a real meter reading."
                        ),
                        created_by=operator,
                    )
                )
            ConsumptionRecord.objects.bulk_create(batch)
            created_records += len(batch)
        self.stdout.write(f"Consumption records added: {created_records} (all simulated).")

        reservoir_configs = [
            ("North Ridge Reservoir", "RSV-DEMO-01", sources["WS-RES-01"], 4_500_000, 28.5, 0.82),
            ("Harbor Service Reservoir", "RSV-DEMO-02", sources["WS-TF-01"], 850_000, 12.0, 0.16),
            ("Green Valley Tank", "RSV-DEMO-03", sources["WS-GW-01"], 420_000, 9.0, 0.63),
        ]
        reservoirs = []
        for name, code, source, capacity, max_level, ratio in reservoir_configs:
            reservoir, _ = Reservoir.objects.get_or_create(
                code=code,
                defaults={
                    "name": name,
                    "source": source,
                    "capacity_m3": Decimal(str(capacity)),
                    "dead_storage_m3": Decimal(str(round(capacity * 0.05, 2))),
                    "max_level_m": Decimal(str(max_level)),
                    "low_level_threshold_pct": Decimal("20.00"),
                    "status": "OPERATIONAL",
                    "created_by": facility,
                },
            )
            reservoirs.append((reservoir, capacity, max_level, ratio))

        for reservoir, capacity, max_level, ratio in reservoirs:
            existing = set(
                reservoir.level_records.values_list("recorded_at", flat=True)
            )
            for day_offset in range(21):
                recorded_at = (now - timedelta(days=day_offset)).replace(
                    hour=6, minute=0, second=0, microsecond=0
                )
                if recorded_at in existing:
                    continue
                drift = (21 - day_offset) * 0.004
                current_ratio = max(0.08, min(0.97, ratio + rng.uniform(-0.01, 0.01) - drift))
                storage = capacity * current_ratio
                level = max_level * current_ratio
                ReservoirLevelRecord.objects.create(
                    reservoir=reservoir,
                    recorded_at=recorded_at,
                    level_m=Decimal(str(round(level, 2))),
                    storage_m3=Decimal(str(round(storage, 2))),
                    inflow_m3=Decimal(str(round(rng.uniform(800, 4500), 2))),
                    outflow_m3=Decimal(str(round(rng.uniform(700, 4200), 2))),
                    data_origin=DataOrigin.SIMULATED_SENSOR,
                    is_simulated=True,
                    recorded_by=operator,
                    notes="SIMULATED reservoir telemetry (seed_demo).",
                )
            latest = reservoir.latest_record()
            if latest:
                reservoir.current_level_m = latest.level_m
                utilization = float(latest.storage_m3) / float(reservoir.capacity_m3) * 100
                if utilization < float(reservoir.low_level_threshold_pct):
                    reservoir.status = "CRITICAL" if utilization < float(reservoir.low_level_threshold_pct) / 2 else "LOW"
                else:
                    reservoir.status = "OPERATIONAL"
                reservoir.save(update_fields=["current_level_m", "status", "updated_at"])
                if reservoir.status in {"LOW", "CRITICAL"}:
                    title = f"Reservoir level {reservoir.status.lower()}: {reservoir.name}"
                    if not Notification.objects.filter(
                        title=title, related_object_id=str(reservoir.id)
                    ).exists():
                        notify(
                            title=title,
                            message=(
                                f"{reservoir.name} is at {utilization:.1f}% capacity based on "
                                "SIMULATED telemetry. Investigate supply and inflow."
                            ),
                            notification_type="RESERVOIR",
                            severity="CRITICAL" if reservoir.status == "CRITICAL" else "HIGH",
                            related_app="reservoirs",
                            related_object_id=str(reservoir.id),
                            metadata={"is_simulated": True, "utilization_pct": utilization},
                        )

        zone_configs = [
            ("Central Zone", "ZONE-DEMO-01", "Central", sources["WS-TF-01"], 42_000),
            ("North Zone", "ZONE-DEMO-02", "North", sources["WS-RES-01"], 31_000),
            ("East Zone", "ZONE-DEMO-03", "East", sources["WS-RIV-01"], 27_000),
            ("West Zone", "ZONE-DEMO-04", "West", sources["WS-LAK-01"], 18_000),
        ]
        zones = []
        for name, code, region, source, population in zone_configs:
            zone, _ = DistributionZone.objects.get_or_create(
                code=code,
                defaults={
                    "name": name,
                    "region": region,
                    "source": source,
                    "population_served": population,
                    "status": "ACTIVE",
                    "description": "Demonstration distribution zone.",
                },
            )
            zones.append(zone)
            for weekday in range(7):
                SupplySchedule.objects.get_or_create(
                    zone=zone,
                    day_of_week=weekday,
                    start_time=dt_time(6, 0),
                    defaults={
                        "end_time": "21:00",
                        "allocated_m3": Decimal(str(round(population * 0.15, 2))),
                        "is_active": True,
                    },
                )

        distribution_created = 0
        for zone in zones:
            existing = set(zone.distribution_records.values_list("record_date", flat=True))
            batch = []
            for day_offset in range(30):
                record_date = today - timedelta(days=day_offset)
                if record_date in existing:
                    continue
                allocated = zone.population_served * 0.15 * rng.uniform(0.95, 1.08)
                supplied = allocated * rng.uniform(0.88, 0.99)
                batch.append(
                    DistributionRecord(
                        zone=zone,
                        source=zone.source,
                        record_date=record_date,
                        allocated_m3=Decimal(str(round(allocated, 2))),
                        supplied_m3=Decimal(str(round(supplied, 2))),
                        origin=DataOrigin.SIMULATED_SENSOR,
                        notes="SIMULATED distribution record (seed_demo).",
                        created_by=operator,
                    )
                )
            DistributionRecord.objects.bulk_create(batch)
            distribution_created += len(batch)

        interruption_reason = "Emergency main repair (demo scenario)."
        if not SupplyInterruption.objects.filter(
            zone=zones[1], reason=interruption_reason
        ).exists():
            interruption = SupplyInterruption.objects.create(
                zone=zones[1],
                start_time=now - timedelta(hours=5),
                reason=interruption_reason,
                severity="HIGH",
                status="ONGOING",
                estimated_affected_population=zones[1].population_served,
                notes="Demo interruption with SIMULATED operational context.",
            )
            notify(
                title=f"Supply interruption: {zones[1].name}",
                message=(
                    f"{zones[1].name} has an ongoing high-severity supply interruption. "
                    f"Reason: {interruption_reason}"
                ),
                notification_type="DISTRIBUTION",
                severity="HIGH",
                related_app="distribution",
                related_object_id=str(interruption.id),
                metadata={"zone_id": zones[1].id},
            )

        self.stdout.write(
            f"Distribution records added: {distribution_created} (simulated)."
        )

        if not options["skip_ml"]:
            from ml.anomaly import detect_all, register_anomaly_detector
            from ml.forecasting import InsufficientHistory, forecast_series, train_forecast_model
            from ml.quality import train_quality_model
            from ml.risk import train_risk_model

            def ensure_active(model_type, trainer):
                if not MLModel.objects.filter(model_type=model_type, is_active=True).exists():
                    self.stdout.write(f"Training missing active model: {model_type} ...")
                    return trainer()
                return MLModel.objects.filter(model_type=model_type, is_active=True).first()

            ensure_active(MLModel.ModelType.QUALITY_CLASSIFIER, train_quality_model)
            ensure_active(MLModel.ModelType.CONTAMINATION_RISK, train_risk_model)
            ensure_active(MLModel.ModelType.DEMAND_FORECAST, train_forecast_model)
            if not MLModel.objects.filter(
                model_type=MLModel.ModelType.ANOMALY_DETECTOR, is_active=True
            ).exists():
                register_anomaly_detector()

            if not options["skip_predictions"]:
                quality_created = 0
                risk_created = 0
                for measurement in QualityMeasurement.objects.select_related(
                    "sample", "sample__source"
                ):
                    try:
                        if not measurement.quality_predictions.exists():
                            predict_quality_for_measurement(
                                measurement, user=analyst, send_alert=True
                            )
                            quality_created += 1
                        if not measurement.risk_predictions.exists():
                            predict_risk_for_measurement(
                                measurement.sample.source, measurement, user=analyst, send_alert=True
                            )
                            risk_created += 1
                    except Exception as exc:  # noqa: BLE001
                        self.stdout.write(self.style.WARNING(
                            f"Skipped prediction for measurement {measurement.id}: {exc}"
                        ))
                self.stdout.write(
                    f"Quality predictions created: {quality_created}; "
                    f"risk predictions created: {risk_created}."
                )
                summary = detect_all(notify=True)
                self.stdout.write(
                    f"Anomaly detection: {summary['anomalies_created']} anomalies created for "
                    f"{summary['consumers_checked']} consumers."
                )
            try:
                forecast_series("OVERALL", horizon=14)
                self.stdout.write("Demand forecast generated for the demo network.")
            except Exception as exc:  # noqa: BLE001
                self.stdout.write(self.style.WARNING(f"Forecast not generated: {exc}"))

        self.stdout.write(self.style.SUCCESS("Demo data seeded successfully."))
        self.stdout.write("Demo logins (password: AquaSense@2026):")
        for username in ("superadmin", "deptadmin", "analyst", "inspector", "facility", "operator"):
            self.stdout.write(f"  {username}")
        self.stdout.write("All consumption and reservoir telemetry seeded here is SIMULATED.")
