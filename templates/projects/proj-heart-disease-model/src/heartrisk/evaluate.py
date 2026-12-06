from __future__ import annotations

import numpy as np
import pandas as pd


def cv_auc(model, X: pd.DataFrame, y: pd.Series, seed: int = 42) -> np.ndarray:
    """ROC AUC for each of 5 stratified, shuffled folds (random_state=seed)."""
    raise NotImplementedError("Implement cv_auc")


def calibration_table(y, p, bins: int = 5) -> pd.DataFrame:
    """Group predictions into `bins` quantile bins. Columns: bin, n, mean_pred, observed."""
    raise NotImplementedError("Implement calibration_table")
