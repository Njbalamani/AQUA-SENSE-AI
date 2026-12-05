"""Consumption / leakage anomaly detection.

Uses an Isolation Forest per consumer when enough history exists, and an
explainable z-score fallback for short series. Detected anomalies are persisted
and high-severity cases generate a notification. Anomalies are statistical
investigation candidates, not proof of a physical leak.
"""
from __future__ import annotations

import numpy as np
from django.conf import settings
from django.utils import timezone
from sklearn.ensemble import IsolationForest

METHOD_ISOLATION = "ISOLATION_FOREST"
METHOD_ZSCORE = "ZSCORE"


class AnomalyDetectionError(RuntimeError):
    pass


def _severity_from_score(score: float, scores: np.ndarray) -> str:
    if len(scores) <= 1:
        return "MEDIUM"
    percentile = float((scores <= score).mean())
    if percentile >= 0.9:
        return "CRITICAL"
    if percentile >= 0.7:
        return "HIGH"
    if percentile >= 0.4:
        return "MEDIUM"
    return "LOW"


def _classify_type(value: float, local_mean: float) -> str:
    if local_mean <= 0:
        return "UNUSUAL"
    ratio = value / local_mean
    if ratio >= 1.15:
        return "SPIKE"
    if ratio <= 0.7:
        return "DROP"
    return "UNUSUAL"


def detect_consumer(consumer, notify: bool = True) -> list:
    from anomaly_detection.models import ConsumptionAnomaly
    from notifications.services import notify as notify_user

    records = list(
        consumer.consumption_records.order_by("record_date").values(
            "id", "record_date", "consumption_m3"
        )
    )
    min_records = settings.MIN_ANOMALY_HISTORY_RECORDS
    if len(records) < 5:
        raise AnomalyDetectionError(
            f"Consumer {consumer.code} has {len(records)} records; at least 5 are required "
            f"(Isolation Forest needs {min_records})."
        )

    values = np.array([float(row["consumption_m3"]) for row in records], dtype=float)
    dates = [row["record_date"] for row in records]
    created = []

    if len(records) >= min_records:
        method = METHOD_ISOLATION
        day_of_week = np.array([d.weekday() for d in dates], dtype=float).reshape(-1, 1)
        X = np.column_stack([values, day_of_week])
        model = IsolationForest(
            n_estimators=200,
            contamination=0.08,
            random_state=42,
            n_jobs=-1,
        )
        flags = model.fit_predict(X)
        raw_scores = -model.score_samples(X)
        decision = model.decision_function(X)
        anomaly_scores = raw_scores
        flagged_indices = [int(i) for i in np.where(flags == -1)[0]]
    else:
        method = METHOD_ZSCORE
        mean = float(values.mean())
        std = float(values.std()) or 1.0
        zscores = np.abs((values - mean) / std)
        anomaly_scores = zscores
        decision = -zscores
        flagged_indices = [int(i) for i in np.where(zscores >= 2.5)[0]]

    for index in flagged_indices:
        row = records[index]
        existing = ConsumptionAnomaly.objects.filter(
            consumer=consumer, consumption_record_id=row["id"], method=method
        ).exists()
        if existing:
            continue
        value = float(row["consumption_m3"])
        window = values[max(0, index - 7): index] if index > 0 else values[:1]
        local_mean = float(window.mean()) if len(window) else float(values.mean())
        local_std = float(window.std()) if len(window) else float(values.std()) or 1.0
        z = (value - local_mean) / (local_std or 1.0)
        score = float(anomaly_scores[index])
        severity = _severity_from_score(score, np.asarray(anomaly_scores))
        if method == METHOD_ZSCORE:
            severity = "HIGH" if abs(z) >= 3.5 else "MEDIUM"
        anomaly_type = _classify_type(value, local_mean)
        details = {
            "consumption_m3": value,
            "local_mean_m3": round(local_mean, 3),
            "local_std_m3": round(local_std, 3),
            "z_score": round(float(z), 3),
            "decision_function": round(float(decision[index]), 5),
            "record_date": row["record_date"].isoformat(),
            "note": (
                "Statistical anomaly candidate for investigation. Not confirmed leakage."
            ),
        }
        anomaly = ConsumptionAnomaly.objects.create(
            consumer=consumer,
            consumption_record_id=row["id"],
            detected_at=timezone.now(),
            anomaly_type=anomaly_type,
            severity=severity,
            score=round(score, 5),
            method=method,
            details=details,
        )
        created.append(anomaly)
        if notify and severity in {"HIGH", "CRITICAL"}:
            notify_user(
                title=f"Possible {anomaly_type.lower()} for {consumer.name}",
                message=(
                    f"Consumption on {row['record_date']} was {value:.1f} m3 "
                    f"(local mean {local_mean:.1f} m3). Severity: {severity}. "
                    "Investigate as a possible leak or metering issue."
                ),
                notification_type="CONSUMPTION",
                severity=severity,
                related_app="anomaly_detection",
                related_object_id=str(anomaly.id),
                metadata={"consumer_id": consumer.id, "method": method},
            )
    return created


def detect_all(notify: bool = True) -> dict:
    from consumption.models import Consumer

    summary = {"consumers_checked": 0, "anomalies_created": 0, "skipped": [], "errors": []}
    for consumer in Consumer.objects.filter(is_active=True):
        summary["consumers_checked"] += 1
        try:
            created = detect_consumer(consumer, notify=notify)
            summary["anomalies_created"] += len(created)
        except AnomalyDetectionError as exc:
            summary["skipped"].append({"consumer": consumer.code, "reason": str(exc)})
        except Exception as exc:  # noqa: BLE001
            summary["errors"].append({"consumer": consumer.code, "error": str(exc)})
    return summary


def register_anomaly_detector(version: str = "isolation-forest-v1"):
    from ml_models.models import MLModel

    model, _ = MLModel.objects.update_or_create(
        name="consumption-anomaly-detector",
        version=version,
        defaults={
            "model_type": MLModel.ModelType.ANOMALY_DETECTOR,
            "algorithm": "Isolation Forest (per-consumer fit)",
            "artifact_path": "",
            "metrics": {
                "contamination": 0.08,
                "n_estimators": 200,
                "note": "Unsupervised; evaluated operationally, not against labelled leaks.",
            },
            "params": {
                "features": ["consumption_m3", "day_of_week"],
                "fallback": "robust z-score for short histories",
                "minimum_records_isolation_forest": settings.MIN_ANOMALY_HISTORY_RECORDS,
            },
            "dataset_name": "Recorded consumption records",
            "dataset_source": "AquaSense consumption records",
            "dataset_license": "Operational data (project)",
            "training_rows": 0,
            "test_rows": 0,
            "feature_names": ["consumption_m3", "day_of_week"],
            "class_labels": ["NORMAL", "ANOMALY"],
            "is_active": True,
            "trained_at": timezone.now(),
            "notes": "Fit on demand per consumer; no global persisted artifact.",
            "limitations": (
                "Unsupervised anomaly candidates require human investigation. "
                "Seasonality, meter faults and operational changes can trigger alerts."
            ),
        },
    )
    return model
