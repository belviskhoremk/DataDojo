from __future__ import annotations

import numpy as np
from sklearn.pipeline import Pipeline


def build_pipeline(seed: int = 0) -> Pipeline:
    """A Pipeline: TfidfVectorizer (word 1- and 2-grams, min_df=2, sublinear tf) then LogisticRegression."""
    raise NotImplementedError("Implement build_pipeline")


def choose_threshold(y_true, proba, max_false_blocks: int = 0, grid=None) -> float:
    """Lowest threshold in `grid` (default 0.05 to 0.95 by 0.05) with at most `max_false_blocks`
    ham messages predicted as spam. Return 1.0 if no threshold qualifies."""
    raise NotImplementedError("Implement choose_threshold")


def error_counts(y_true, proba, threshold: float) -> dict:
    """Counts of false_blocks (ham flagged), missed_spam, caught_spam and kept_ham at `threshold`."""
    raise NotImplementedError("Implement error_counts")
