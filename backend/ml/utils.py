"""Small helpers shared by the ML pipelines and prediction services."""
from __future__ import annotations

import math
import re
from pathlib import Path

import numpy as np


def to_python(value):
    """Recursively convert numpy / pandas scalars to JSON-serialisable values."""
    if isinstance(value, dict):
        return {str(k): to_python(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [to_python(v) for v in value]
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        value = float(value)
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            return None
        return value
    if isinstance(value, np.ndarray):
        return [to_python(v) for v in value.tolist()]
    return value


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def relative_to_project(path: Path, project_root: Path) -> str:
    try:
        return str(Path(path).resolve().relative_to(Path(project_root).resolve())).replace("\\", "/")
    except ValueError:
        return str(path).replace("\\", "/")


def safe_float(value):
    if value is None:
        return None
    try:
        f = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(f) or math.isinf(f):
        return None
    return f
