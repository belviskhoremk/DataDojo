from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedKFold, cross_val_score


def cv_auc(model, X: pd.DataFrame, y: pd.Series, seed: int = 42) -> np.ndarray:
    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=seed)
    return cross_val_score(model, X, y, cv=folds, scoring="roc_auc")


def calibration_table(y, p, bins: int = 5) -> pd.DataFrame:
    d = pd.DataFrame({"y": np.asarray(y), "p": np.asarray(p)})
    d["bin"] = pd.qcut(d["p"].rank(method="first"), bins, labels=False) + 1
    return (d.groupby("bin", as_index=False)
            .agg(n=("y", "size"), mean_pred=("p", "mean"), observed=("y", "mean")))
