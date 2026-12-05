"""Feature engineering shared by training and inference.

The public water-potability dataset uses these column names; the Django
measurement model maps its lab parameters onto them.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

RAW_FEATURES = [
    "ph",
    "Hardness",
    "Solids",
    "Chloramines",
    "Sulfate",
    "Conductivity",
    "Organic_carbon",
    "Trihalomethanes",
    "Turbidity",
]
ENGINEERED_FEATURES = ["solids_conductivity_ratio", "hardness_solids_ratio"]
MODEL_FEATURES = RAW_FEATURES + ENGINEERED_FEATURES


def engineer_features(frame: pd.DataFrame) -> pd.DataFrame:
    """Add ratio features. Missing inputs stay missing so the trained imputer
    (fit only on training data) can handle them without leakage."""
    out = frame.copy()
    solids = pd.to_numeric(out.get("Solids"), errors="coerce")
    conductivity = pd.to_numeric(out.get("Conductivity"), errors="coerce")
    hardness = pd.to_numeric(out.get("Hardness"), errors="coerce")
    out["solids_conductivity_ratio"] = solids / (conductivity.abs() + 1.0)
    out["hardness_solids_ratio"] = hardness / (solids.abs() + 1.0)
    return out[MODEL_FEATURES]


def payload_to_frame(payload: dict) -> pd.DataFrame:
    row = {name: payload.get(name) for name in RAW_FEATURES}
    return pd.DataFrame([row])


def payload_to_model_frame(payload: dict) -> pd.DataFrame:
    return engineer_features(payload_to_frame(payload))


def missing_raw_features(payload: dict) -> list[str]:
    missing = []
    for name in RAW_FEATURES:
        value = payload.get(name)
        if value is None:
            missing.append(name)
            continue
        try:
            if np.isnan(float(value)):
                missing.append(name)
        except (TypeError, ValueError):
            missing.append(name)
    return missing
