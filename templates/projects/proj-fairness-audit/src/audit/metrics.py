from __future__ import annotations

import pandas as pd


def group_metrics(y_true, y_pred, group) -> pd.DataFrame:
    """One row per group (index named `group`, sorted) with `n`, `base_rate` (share of true positives),
    `selection_rate` (share predicted positive), `tpr`, `fpr` and `ppv` (precision)."""
    raise NotImplementedError("Implement group_metrics")


def impact_ratio(rates: pd.DataFrame) -> float:
    """Lowest selection rate divided by the highest."""
    raise NotImplementedError("Implement impact_ratio")


def bootstrap_gap(y_true, y_pred, group, metric: str, a: str, b: str, n_boot: int = 500, seed: int = 0):
    """Percentile 95% interval of `metric` for group a minus group b, resampling rows with replacement.
    Return (low, high)."""
    raise NotImplementedError("Implement bootstrap_gap")
