from __future__ import annotations

from sklearn.pipeline import Pipeline

NUMERIC = ["age", "education_num", "capital_gain", "capital_loss", "hours_per_week"]
CATEGORICAL = ["workclass", "marital_status", "occupation", "relationship"]


def build_model(seed: int = 0) -> Pipeline:
    """Pipeline: impute and one-hot encode CATEGORICAL, scale NUMERIC, then LogisticRegression.
    `sex` and `race` are deliberately not features (they are kept for the audit only)."""
    raise NotImplementedError("Implement build_model")
