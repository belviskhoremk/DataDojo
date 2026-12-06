from __future__ import annotations

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline


def build_pipeline(seed: int = 0) -> Pipeline:
    return Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True)),
        ("clf", LogisticRegression(C=10, max_iter=2000, random_state=seed)),
    ])


def error_counts(y_true, proba, threshold: float) -> dict:
    y = np.asarray(y_true)
    pred = np.asarray(proba) >= threshold
    return {
        "false_blocks": int((pred & (y == 0)).sum()),
        "missed_spam": int((~pred & (y == 1)).sum()),
        "caught_spam": int((pred & (y == 1)).sum()),
        "kept_ham": int((~pred & (y == 0)).sum()),
    }


def choose_threshold(y_true, proba, max_false_blocks: int = 0, grid=None) -> float:
    grid = np.round(np.arange(0.05, 0.96, 0.05), 2) if grid is None else grid
    for t in sorted(grid):
        if error_counts(y_true, proba, t)["false_blocks"] <= max_false_blocks:
            return float(t)
    return 1.0
