from __future__ import annotations

from sklearn.pipeline import Pipeline

CATEGORICAL: list[str] = []  # coded categories: one-hot encode them
NUMERIC: list[str] = []      # measurements and binary flags: impute and scale


def build_model(C: float = 1.0) -> Pipeline:
    """Return an unfitted Pipeline: ColumnTransformer preprocessing, then LogisticRegression(C=C)."""
    raise NotImplementedError("Implement build_model")
