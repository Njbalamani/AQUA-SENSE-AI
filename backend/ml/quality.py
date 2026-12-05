"""Water potability classification: training pipeline and inference."""
from __future__ import annotations

from datetime import datetime, timezone as dt_timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from django.conf import settings
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from ml.datasets import DATASET_LICENSE, DATASET_SOURCE, dataset_metadata, load_quality_dataset
from ml.features import (
    MODEL_FEATURES,
    RAW_FEATURES,
    engineer_features,
    missing_raw_features,
    payload_to_model_frame,
)
from ml.utils import relative_to_project, slug, to_python

CLASS_LABELS = {0: "NOT_POTABLE", 1: "POTABLE"}
LABEL_DISPLAY = {0: "Not potable", 1: "Potable"}
MODEL_NAME = "water-quality-classifier"


class ModelNotAvailable(RuntimeError):
    pass


def _factories():
    return {
        "logistic_regression": lambda: Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
                (
                    "model",
                    LogisticRegression(
                        max_iter=3000, class_weight="balanced", random_state=42
                    ),
                ),
            ]
        ),
        "random_forest": lambda: Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                (
                    "model",
                    RandomForestClassifier(
                        n_estimators=250,
                        max_depth=18,
                        min_samples_leaf=3,
                        class_weight="balanced",
                        n_jobs=-1,
                        random_state=42,
                    ),
                ),
            ]
        ),
        "hist_gradient_boosting": lambda: Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                (
                    "model",
                    HistGradientBoostingClassifier(
                        max_iter=250, learning_rate=0.07, random_state=42
                    ),
                ),
            ]
        ),
    }


def _importances(pipeline: Pipeline, feature_names: list[str]) -> dict:
    estimator = pipeline.named_steps.get("model")
    if hasattr(estimator, "feature_importances_"):
        values = np.asarray(estimator.feature_importances_, dtype=float)
    elif hasattr(estimator, "coef_"):
        values = np.abs(np.asarray(estimator.coef_, dtype=float)).ravel()
    else:
        values = np.ones(len(feature_names))
    total = values.sum() or 1.0
    return {name: float(value / total) for name, value in zip(feature_names, values)}


def _metrics(y_true, y_pred, y_proba) -> dict:
    result = {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision_macro": float(precision_score(y_true, y_pred, average="macro", zero_division=0)),
        "recall_macro": float(recall_score(y_true, y_pred, average="macro", zero_division=0)),
        "f1_macro": float(f1_score(y_true, y_pred, average="macro", zero_division=0)),
        "f1_weighted": float(f1_score(y_true, y_pred, average="weighted", zero_division=0)),
        "precision_not_potable": float(precision_score(y_true, y_pred, pos_label=0, zero_division=0)),
        "recall_not_potable": float(recall_score(y_true, y_pred, pos_label=0, zero_division=0)),
        "confusion_matrix": confusion_matrix(y_true, y_pred).tolist(),
        "labels": [CLASS_LABELS[0], CLASS_LABELS[1]],
        "classification_report": to_python(
            classification_report(y_true, y_pred, output_dict=True, zero_division=0)
        ),
    }
    try:
        result["roc_auc"] = float(roc_auc_score(y_true, y_proba))
    except ValueError:
        result["roc_auc"] = None
    return result


def train_quality_model(version: str | None = None, created_by=None):
    from django.utils import timezone

    from ml_models.models import MLModel

    frame = load_quality_dataset()
    X = engineer_features(frame)
    y = frame["Potability"].astype(int)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    comparison = {}
    fitted = {}
    for name, factory in _factories().items():
        pipeline = factory()
        scores = cross_val_score(
            pipeline, X_train, y_train, cv=cv, scoring="f1_weighted", n_jobs=1
        )
        pipeline.fit(X_train, y_train)
        fitted[name] = pipeline
        comparison[name] = {
            "cv_f1_weighted_mean": float(scores.mean()),
            "cv_f1_weighted_std": float(scores.std()),
        }

    best_name = max(comparison, key=lambda key: comparison[key]["cv_f1_weighted_mean"])
    best = fitted[best_name]
    predictions = best.predict(X_test)
    try:
        proba = best.predict_proba(X_test)[:, 1]
    except Exception:  # noqa: BLE001
        proba = predictions.astype(float)
    metrics = _metrics(y_test, predictions, proba)
    metrics["comparison"] = comparison
    metrics["test_rows"] = int(len(y_test))
    metrics["training_rows"] = int(len(y_train))

    feature_names = list(MODEL_FEATURES)
    importances = _importances(best, feature_names)
    medians = {name: float(value) for name, value in X_train.median(numeric_only=True).items()}
    stds = {
        name: float(value) if value and not np.isnan(value) else 1.0
        for name, value in X_train.std(numeric_only=True).items()
    }
    metrics["feature_importances"] = importances

    version = version or datetime.now(dt_timezone.utc).strftime("v%Y%m%d%H%M%S")
    out_dir = Path(settings.ML_ARTIFACT_DIR) / "quality"
    out_dir.mkdir(parents=True, exist_ok=True)
    artifact_path = out_dir / f"quality_{slug(best_name)}_{version}.joblib"

    artifact = {
        "pipeline": best,
        "feature_names": feature_names,
        "raw_features": list(RAW_FEATURES),
        "class_labels": CLASS_LABELS,
        "label_display": LABEL_DISPLAY,
        "medians": medians,
        "stds": stds,
        "importances": importances,
        "algorithm": best_name,
        "dataset": dataset_metadata(),
        "trained_at": datetime.now(dt_timezone.utc).isoformat(),
    }
    joblib.dump(artifact, artifact_path, compress=3)

    MLModel.objects.filter(model_type=MLModel.ModelType.QUALITY_CLASSIFIER, is_active=True).update(
        is_active=False
    )
    model, _ = MLModel.objects.update_or_create(
        name=MODEL_NAME,
        version=version,
        defaults={
            "model_type": MLModel.ModelType.QUALITY_CLASSIFIER,
            "algorithm": best_name.replace("_", " ").title(),
            "artifact_path": relative_to_project(artifact_path, settings.PROJECT_ROOT),
            "metrics": to_python(metrics),
            "params": {
                "test_size": 0.2,
                "random_state": 42,
                "cv_folds": 5,
                "candidates": comparison,
            },
            "dataset_name": "Water Potability dataset",
            "dataset_source": DATASET_SOURCE,
            "dataset_license": DATASET_LICENSE,
            "training_rows": int(len(y_train)),
            "test_rows": int(len(y_test)),
            "feature_names": feature_names,
            "class_labels": [CLASS_LABELS[0], CLASS_LABELS[1]],
            "is_active": True,
            "trained_at": timezone.now(),
            "created_by": created_by,
            "notes": "Binary potability classification. Decision-support only.",
            "limitations": (
                "Trained on a public potability dataset. It does not certify regulatory "
                "compliance and must not replace accredited laboratory testing. "
                "Missing parameters are median-imputed, which reduces per-sample certainty."
            ),
        },
    )
    return model


def load_active_model():
    from ml_models.models import MLModel

    model = (
        MLModel.objects.filter(
            model_type=MLModel.ModelType.QUALITY_CLASSIFIER, is_active=True
        )
        .order_by("-trained_at")
        .first()
    )
    if not model:
        raise ModelNotAvailable(
            "No active quality classifier. Run: python manage.py train_quality"
        )
    path = Path(settings.PROJECT_ROOT) / model.artifact_path
    if not path.exists():
        raise ModelNotAvailable(f"Artifact missing at {path}. Re-run model training.")
    return model, joblib.load(path)


def _contributions(artifact: dict, frame_row: pd.Series, payload: dict, top: int = 5) -> list[dict]:
    importances = artifact.get("importances", {})
    medians = artifact.get("medians", {})
    stds = artifact.get("stds", {})
    raw_missing = set(missing_raw_features(payload))
    rows = []
    for feature in artifact.get("feature_names", []):
        value = frame_row.get(feature)
        if value is None or (isinstance(value, float) and np.isnan(value)):
            continue
        median = medians.get(feature)
        std = stds.get(feature) or 1.0
        z = (float(value) - float(median)) / float(std) if median is not None else 0.0
        weight = importances.get(feature, 0.0)
        rows.append(
            {
                "feature": feature,
                "value": float(value),
                "reference_median": median,
                "z_score": round(float(z), 4),
                "importance": round(float(weight), 5),
                "contribution": round(float(abs(z) * weight), 5),
                "direction": "above_reference" if z >= 0 else "below_reference",
                "derived": feature not in payload,
            }
        )
    rows.sort(key=lambda item: item["contribution"], reverse=True)
    return rows[:top]


def predict_quality(payload: dict) -> dict:
    if len(missing_raw_features(payload)) == len(payload) or all(
        payload.get(key) is None for key in ("ph", "Turbidity", "Solids", "Conductivity")
    ):
        raise ValueError(
            "At least one of pH, turbidity, TDS (Solids) or conductivity is required."
        )
    model, artifact = load_active_model()
    pipeline: Pipeline = artifact["pipeline"]
    frame = payload_to_model_frame(payload)
    probabilities_raw = pipeline.predict_proba(frame)[0]
    classes = list(pipeline.classes_)
    best_index = int(np.argmax(probabilities_raw))
    predicted = int(classes[best_index])
    probabilities = {
        CLASS_LABELS[int(cls)]: float(prob)
        for cls, prob in zip(classes, probabilities_raw)
    }
    row = frame.iloc[0]
    result = {
        "model_id": model.id,
        "model_version": model.version,
        "algorithm": model.algorithm,
        "predicted_class": CLASS_LABELS[predicted],
        "predicted_label": LABEL_DISPLAY[predicted],
        "confidence": float(probabilities_raw[best_index]),
        "probabilities": probabilities,
        "contributing_features": _contributions(artifact, row, payload),
        "imputed_features": missing_raw_features(payload),
        "feature_values": to_python({key: payload.get(key) for key in payload}),
        "explanation": (
            "Statistical estimate from a public potability dataset. Not a regulatory "
            "certification and not a substitute for laboratory testing."
        ),
    }
    return to_python(result)
