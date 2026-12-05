"""Potential contamination-risk model.

The public potability dataset has no contamination label, so this model is an
explicitly documented *proxy*: it estimates the probability that a measurement
set resembles the non-potable class. It is not a confirmed contamination
finding. The training label is ``1 - Potability``. Risk bands are applied to the
model probability and stored alongside the model so they are versioned.
"""
from __future__ import annotations

from datetime import datetime, timezone as dt_timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from django.conf import settings
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from ml.datasets import DATASET_LICENSE, DATASET_SOURCE, load_quality_dataset
from ml.features import MODEL_FEATURES, engineer_features, missing_raw_features, payload_to_model_frame
from ml.utils import relative_to_project, slug, to_python

MODEL_NAME = "contamination-risk-classifier"
RISK_BANDS = {"low_max": 0.35, "medium_max": 0.55, "high_max": 0.75}
RISK_LEVELS = {0: "LOW", 1: "MEDIUM", 2: "HIGH", 3: "CRITICAL"}


class RiskModelNotAvailable(RuntimeError):
    pass


def _factories():
    return {
        "random_forest": lambda: Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                (
                    "model",
                    RandomForestClassifier(
                        n_estimators=250,
                        max_depth=16,
                        min_samples_leaf=4,
                        class_weight="balanced",
                        n_jobs=-1,
                        random_state=7,
                    ),
                ),
            ]
        ),
        "gradient_boosting": lambda: Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                (
                    "model",
                    GradientBoostingClassifier(
                        n_estimators=180, learning_rate=0.06, max_depth=3, random_state=7
                    ),
                ),
            ]
        ),
        "logistic_regression": lambda: Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
                (
                    "model",
                    LogisticRegression(max_iter=3000, class_weight="balanced", random_state=7),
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


def risk_level_for(probability: float, bands: dict) -> str:
    if probability < bands["low_max"]:
        return "LOW"
    if probability < bands["medium_max"]:
        return "MEDIUM"
    if probability < bands["high_max"]:
        return "HIGH"
    return "CRITICAL"


def train_risk_model(version: str | None = None, created_by=None):
    from django.utils import timezone

    from ml_models.models import MLModel

    frame = load_quality_dataset()
    X = engineer_features(frame)
    y = (1 - frame["Potability"].astype(int))  # proxy label: elevated risk
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    comparison = {}
    fitted = {}
    for name, factory in _factories().items():
        pipeline = factory()
        scores = cross_val_score(pipeline, X_train, y_train, cv=cv, scoring="f1_weighted", n_jobs=1)
        pipeline.fit(X_train, y_train)
        fitted[name] = pipeline
        comparison[name] = {
            "cv_f1_weighted_mean": float(scores.mean()),
            "cv_f1_weighted_std": float(scores.std()),
        }

    best_name = max(comparison, key=lambda key: comparison[key]["cv_f1_weighted_mean"])
    best = fitted[best_name]
    predictions = best.predict(X_test)
    proba = best.predict_proba(X_test)[:, 1]
    metrics = {
        "accuracy": float(accuracy_score(y_test, predictions)),
        "precision_macro": float(precision_score(y_test, predictions, average="macro", zero_division=0)),
        "recall_macro": float(recall_score(y_test, predictions, average="macro", zero_division=0)),
        "f1_macro": float(f1_score(y_test, predictions, average="macro", zero_division=0)),
        "f1_weighted": float(f1_score(y_test, predictions, average="weighted", zero_division=0)),
        "roc_auc": float(roc_auc_score(y_test, proba)),
        "confusion_matrix": confusion_matrix(y_test, predictions).tolist(),
        "comparison": comparison,
        "test_rows": int(len(y_test)),
        "training_rows": int(len(y_train)),
    }

    feature_names = list(MODEL_FEATURES)
    importances = _importances(best, feature_names)
    medians = {name: float(value) for name, value in X_train.median(numeric_only=True).items()}
    stds = {
        name: float(value) if value and not np.isnan(value) else 1.0
        for name, value in X_train.std(numeric_only=True).items()
    }
    metrics["feature_importances"] = importances

    version = version or datetime.now(dt_timezone.utc).strftime("v%Y%m%d%H%M%S")
    out_dir = Path(settings.ML_ARTIFACT_DIR) / "risk"
    out_dir.mkdir(parents=True, exist_ok=True)
    artifact_path = out_dir / f"risk_{slug(best_name)}_{version}.joblib"
    artifact = {
        "pipeline": best,
        "feature_names": feature_names,
        "medians": medians,
        "stds": stds,
        "importances": importances,
        "risk_bands": RISK_BANDS,
        "algorithm": best_name,
        "trained_at": datetime.now(dt_timezone.utc).isoformat(),
    }
    joblib.dump(artifact, artifact_path, compress=3)

    MLModel.objects.filter(
        model_type=MLModel.ModelType.CONTAMINATION_RISK, is_active=True
    ).update(is_active=False)
    model, _ = MLModel.objects.update_or_create(
        name=MODEL_NAME,
        version=version,
        defaults={
            "model_type": MLModel.ModelType.CONTAMINATION_RISK,
            "algorithm": best_name.replace("_", " ").title(),
            "artifact_path": relative_to_project(artifact_path, settings.PROJECT_ROOT),
            "metrics": to_python(metrics),
            "params": {
                "test_size": 0.2,
                "random_state": 42,
                "risk_bands": RISK_BANDS,
                "proxy_label": "1 - Potability",
                "candidates": comparison,
            },
            "dataset_name": "Water Potability dataset (proxy label)",
            "dataset_source": DATASET_SOURCE,
            "dataset_license": DATASET_LICENSE,
            "training_rows": int(len(y_train)),
            "test_rows": int(len(y_test)),
            "feature_names": feature_names,
            "class_labels": ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
            "is_active": True,
            "trained_at": timezone.now(),
            "created_by": created_by,
            "notes": (
                "Proxy contamination-risk model. Label is 1 - Potability; source and "
                "environmental metadata are stored for context but not used as model features."
            ),
            "limitations": settings.RISK_LIMITATIONS,
        },
    )
    return model


def load_active_model():
    from ml_models.models import MLModel

    model = (
        MLModel.objects.filter(
            model_type=MLModel.ModelType.CONTAMINATION_RISK, is_active=True
        )
        .order_by("-trained_at")
        .first()
    )
    if not model:
        raise RiskModelNotAvailable(
            "No active contamination-risk model. Run: python manage.py train_risk"
        )
    path = Path(settings.PROJECT_ROOT) / model.artifact_path
    if not path.exists():
        raise RiskModelNotAvailable(f"Artifact missing at {path}. Re-run model training.")
    return model, joblib.load(path)


def _factors(artifact: dict, frame_row: pd.Series) -> list[dict]:
    importances = artifact.get("importances", {})
    medians = artifact.get("medians", {})
    stds = artifact.get("stds", {})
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
                "factor": feature,
                "value": float(value),
                "reference_median": median,
                "z_score": round(float(z), 4),
                "importance": round(float(weight), 5),
                "contribution": round(float(abs(z) * weight), 5),
                "direction": "elevated" if z >= 0 else "reduced",
            }
        )
    rows.sort(key=lambda item: item["contribution"], reverse=True)
    return rows[:5]


def predict_risk(payload: dict) -> dict:
    if all(payload.get(key) is None for key in ("ph", "Turbidity", "Solids", "Conductivity")):
        raise ValueError(
            "At least one of pH, turbidity, TDS (Solids) or conductivity is required."
        )
    model, artifact = load_active_model()
    pipeline: Pipeline = artifact["pipeline"]
    frame = payload_to_model_frame(payload)
    proba = pipeline.predict_proba(frame)[0]
    classes = list(pipeline.classes_)
    risk_index = classes.index(1) if 1 in classes else int(np.argmax(proba))
    risk_score = float(proba[risk_index])
    level = risk_level_for(risk_score, artifact.get("risk_bands", RISK_BANDS))
    probabilities = {
        "elevated_risk": risk_score,
        "lower_risk": float(1 - risk_score),
    }
    return to_python(
        {
            "model_id": model.id,
            "model_version": model.version,
            "algorithm": model.algorithm,
            "risk_level": level,
            "risk_score": risk_score,
            "probabilities": probabilities,
            "contributing_factors": _factors(artifact, frame.iloc[0]),
            "imputed_features": missing_raw_features(payload),
            "feature_values": payload,
            "limitations": settings.RISK_LIMITATIONS,
            "is_confirmed_contamination": False,
        }
    )
