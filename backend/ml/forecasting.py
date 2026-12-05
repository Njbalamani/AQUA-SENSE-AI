"""Water-demand forecasting pipeline and recursive inference service.

Training uses real recorded consumption when at least
``MIN_REAL_FORECAST_DAYS`` distinct days are available. Otherwise a documented
synthetic series is used and every produced forecast is flagged
``is_synthetic_basis=True``. Forecasts are never generated without sufficient
recent real history for the requested scope.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone as dt_timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from django.conf import settings
from django.db.models import Sum
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from ml.datasets import (
    MIN_REAL_FORECAST_DAYS,
    generate_synthetic_demand,
    synthetic_demand_path,
)
from ml.utils import relative_to_project, to_python

MODEL_NAME = "water-demand-forecaster"
FEATURES = [
    "lag_1",
    "lag_2",
    "lag_3",
    "lag_4",
    "lag_5",
    "lag_6",
    "lag_7",
    "rolling_mean_7",
    "day_of_week",
    "month",
]
HISTORY_WINDOW = 7


class ForecastModelNotAvailable(RuntimeError):
    pass


class InsufficientHistory(RuntimeError):
    def __init__(self, message, details=None):
        super().__init__(message)
        self.details = details or {}


def _series_to_frame(series: pd.Series) -> pd.DataFrame:
    records = []
    dates = []
    values = []
    for day, value in series.items():
        dates.append(day)
        values.append(float(value))
    frame = pd.DataFrame({"date": dates, "value": values}).sort_values("date").reset_index(drop=True)
    if len(frame) <= HISTORY_WINDOW:
        return pd.DataFrame()
    rows = []
    for index in range(HISTORY_WINDOW, len(frame)):
        history = frame["value"].iloc[index - HISTORY_WINDOW:index].to_numpy()
        current = frame.iloc[index]
        row = {f"lag_{lag}": float(history[-lag]) for lag in range(1, HISTORY_WINDOW + 1)}
        row["rolling_mean_7"] = float(np.mean(history))
        row["day_of_week"] = int(current["date"].weekday())
        row["month"] = int(current["date"].month)
        row["target"] = float(current["value"])
        row["date"] = current["date"]
        rows.append(row)
    return pd.DataFrame(rows)


def _real_overall_series() -> pd.Series:
    from consumption.models import ConsumptionRecord

    rows = (
        ConsumptionRecord.objects.exclude(origin="SIMULATED_SENSOR")
        .values("record_date")
        .annotate(total=Sum("consumption_m3"))
        .order_by("record_date")
    )
    return pd.Series(
        {row["record_date"]: float(row["total"] or 0) for row in rows}, dtype=float
    )


def _synthetic_series() -> pd.Series:
    path = generate_synthetic_demand()
    frame = pd.read_csv(path, parse_dates=["date"])
    return pd.Series(
        frame.set_index("date")["demand_m3"].astype(float).to_dict(), dtype=float
    ).sort_index()


def train_forecast_model(version: str | None = None, created_by=None, force_synthetic: bool = False):
    from django.utils import timezone

    from ml_models.models import MLModel

    real = _real_overall_series()
    use_real = (not force_synthetic) and len(real) >= MIN_REAL_FORECAST_DAYS
    series = real if use_real else _synthetic_series()
    series = series.sort_index()
    supervised = _series_to_frame(series)
    if supervised.empty or len(supervised) < 20:
        raise InsufficientHistory(
            "At least 28 daily observations are required to train a demand model.",
            {"available_days": int(len(series))},
        )

    supervised = supervised.sort_values("date").reset_index(drop=True)
    split = max(1, int(len(supervised) * 0.8))
    train = supervised.iloc[:split]
    test = supervised.iloc[split:]
    model = Pipeline([("scaler", StandardScaler()), ("model", Ridge(alpha=1.0))])
    model.fit(train[FEATURES], train["target"])
    predictions = model.predict(test[FEATURES])
    residuals = test["target"].to_numpy() - predictions
    residual_std = float(np.std(residuals)) if len(residuals) else float(np.std(train["target"]))

    mape_input = np.where(test["target"].to_numpy() == 0, np.nan, test["target"].to_numpy())
    with np.errstate(invalid="ignore", divide="ignore"):
        mape = float(np.nanmean(np.abs(residuals / mape_input)) * 100)
    metrics = {
        "mae": float(mean_absolute_error(test["target"], predictions)),
        "rmse": float(np.sqrt(mean_squared_error(test["target"], predictions))),
        "mape_pct": mape if np.isfinite(mape) else None,
        "r2": float(r2_score(test["target"], predictions)) if len(test) > 1 else None,
        "training_rows": int(len(train)),
        "test_rows": int(len(test)),
    }

    version = version or datetime.now(dt_timezone.utc).strftime("v%Y%m%d%H%M%S")
    out_dir = Path(settings.ML_ARTIFACT_DIR) / "forecasting"
    out_dir.mkdir(parents=True, exist_ok=True)
    artifact_path = out_dir / f"demand_ridge_{version}.joblib"
    artifact = {
        "model": model,
        "features": FEATURES,
        "history_window": HISTORY_WINDOW,
        "residual_std": residual_std,
        "is_synthetic_basis": not use_real,
        "trained_at": datetime.now(dt_timezone.utc).isoformat(),
    }
    joblib.dump(artifact, artifact_path, compress=3)

    MLModel.objects.filter(
        model_type=MLModel.ModelType.DEMAND_FORECAST, is_active=True
    ).update(is_active=False)
    model_row, _ = MLModel.objects.update_or_create(
        name=MODEL_NAME,
        version=version,
        defaults={
            "model_type": MLModel.ModelType.DEMAND_FORECAST,
            "algorithm": "Ridge regression (lag features)",
            "artifact_path": relative_to_project(artifact_path, settings.PROJECT_ROOT),
            "metrics": to_python(metrics),
            "params": {
                "features": FEATURES,
                "history_window": HISTORY_WINDOW,
                "alpha": 1.0,
                "is_synthetic_basis": not use_real,
            },
            "dataset_name": (
                "Recorded consumption (aggregate daily)"
                if use_real
                else "Synthetic daily demand (clearly labelled, not real measurements)"
            ),
            "dataset_source": (
                "AquaSense consumption records"
                if use_real
                else str(synthetic_demand_path())
            ),
            "dataset_license": (
                "Operational data (project)"
                if use_real
                else "Synthetic project-generated data"
            ),
            "training_rows": int(len(train)),
            "test_rows": int(len(test)),
            "feature_names": FEATURES,
            "class_labels": [],
            "is_active": True,
            "trained_at": timezone.now(),
            "created_by": created_by,
            "notes": (
                "Recursive one-step Ridge forecaster over lagged daily demand."
                + ("" if use_real else " Trained on synthetic demo data.")
            ),
            "limitations": (
                "Forecasts require sufficient recent real history and do not model "
                "extreme events, policy changes, or sensor outages. "
                + (
                    "This model was trained on a clearly labelled synthetic dataset."
                    if not use_real
                    else ""
                )
            ),
        },
    )
    return model_row


def load_active_model():
    from ml_models.models import MLModel

    model = (
        MLModel.objects.filter(model_type=MLModel.ModelType.DEMAND_FORECAST, is_active=True)
        .order_by("-trained_at")
        .first()
    )
    if not model:
        raise ForecastModelNotAvailable(
            "No active demand-forecast model. Run: python manage.py train_forecast"
        )
    path = Path(settings.PROJECT_ROOT) / model.artifact_path
    if not path.exists():
        raise ForecastModelNotAvailable(f"Artifact missing at {path}. Re-run training.")
    return model, joblib.load(path)


def scope_series(scope_type: str, source=None, zone=None) -> pd.Series:
    from consumption.models import ConsumptionRecord
    from distribution.models import DistributionRecord

    if scope_type == "ZONE":
        rows = (
            DistributionRecord.objects.filter(zone=zone)
            .values("record_date")
            .annotate(total=Sum("supplied_m3"))
            .order_by("record_date")
        )
    elif scope_type == "SOURCE":
        rows = (
            ConsumptionRecord.objects.filter(source=source)
            .values("record_date")
            .annotate(total=Sum("consumption_m3"))
            .order_by("record_date")
        )
    else:
        rows = (
            ConsumptionRecord.objects.values("record_date")
            .annotate(total=Sum("consumption_m3"))
            .order_by("record_date")
        )
    return pd.Series(
        {row["record_date"]: float(row["total"] or 0) for row in rows}, dtype=float
    ).sort_index()


def forecast_series(scope_type: str, source=None, zone=None, horizon: int = 14):
    from django.utils import timezone

    from forecasting.models import DemandForecast

    model_row, artifact = load_active_model()
    series = scope_series(scope_type, source=source, zone=zone)
    minimum = max(settings.MIN_FORECAST_HISTORY_DAYS, HISTORY_WINDOW)
    if len(series) < minimum:
        raise InsufficientHistory(
            "Insufficient historical consumption data for this scope.",
            {
                "available_days": int(len(series)),
                "minimum_days_required": minimum,
                "hint": (
                    "Record daily consumption for at least "
                    f"{minimum} days, or use the synthetic demo data seeded by "
                    "'python manage.py seed_demo'."
                ),
            },
        )

    values = list(series.to_numpy())
    last_date = series.index[-1]
    if hasattr(last_date, "date"):
        last_date = last_date.date()
    model = artifact["model"]
    residual_std = float(artifact.get("residual_std", 0.0))
    is_synthetic = bool(artifact.get("is_synthetic_basis", False))
    forecast_rows = []
    generated_at = timezone.now()
    for step in range(1, horizon + 1):
        target_date = last_date + timedelta(days=step)
        history = np.asarray(values[-HISTORY_WINDOW:], dtype=float)
        row = {f"lag_{lag}": float(history[-lag]) for lag in range(1, HISTORY_WINDOW + 1)}
        row["rolling_mean_7"] = float(np.mean(history))
        row["day_of_week"] = target_date.weekday()
        row["month"] = target_date.month
        frame = pd.DataFrame([row])[FEATURES]
        prediction = max(0.0, float(model.predict(frame)[0]))
        margin = 1.96 * residual_std * float(np.sqrt(step))
        values.append(prediction)
        DemandForecast.objects.update_or_create(
            scope_type=scope_type,
            source=source if scope_type == "SOURCE" else None,
            zone=zone if scope_type == "ZONE" else None,
            forecast_date=target_date,
            defaults={
                "predicted_m3": round(prediction, 3),
                "lower_bound_m3": round(max(0.0, prediction - margin), 3),
                "upper_bound_m3": round(prediction + margin, 3),
                "model": model_row,
                "model_version": model_row.version,
                "generated_at": generated_at,
                "is_synthetic_basis": is_synthetic,
                "notes": (
                    "Prediction interval approximated as +/-1.96 residual std * sqrt(step)."
                ),
            },
        )
        forecast_rows.append(
            {
                "forecast_date": target_date.isoformat(),
                "predicted_m3": round(prediction, 3),
                "lower_bound_m3": round(max(0.0, prediction - margin), 3),
                "upper_bound_m3": round(prediction + margin, 3),
                "is_synthetic_basis": is_synthetic,
            }
        )
    return to_python(
        {
            "scope_type": scope_type,
            "horizon_days": horizon,
            "model_version": model_row.version,
            "is_synthetic_basis": is_synthetic,
            "history_days": int(len(series)),
            "forecast": forecast_rows,
        }
    )


def backfill_actuals() -> int:
    """Fill actual values for forecasts whose target date has passed."""
    from forecasting.models import DemandForecast

    updated = 0
    today = dt_timezone.now().date()
    for forecast in DemandForecast.objects.filter(
        forecast_date__lte=today, actual_m3__isnull=True
    ):
        series = scope_series(forecast.scope_type, source=forecast.source, zone=forecast.zone)
        value = series.get(forecast.forecast_date)
        if value is not None:
            forecast.actual_m3 = round(float(value), 3)
            forecast.save(update_fields=["actual_m3", "updated_at"])
            updated += 1
    return updated
