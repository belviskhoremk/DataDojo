from __future__ import annotations

from pathlib import Path


def run(raw_path: str | Path, out_dir: str | Path, seed: int = 0) -> dict:
    """Load, deduplicate, split three ways (60% train, 20% validation, 20% test, stratified, `seed`),
    fit the pipeline on train, choose the threshold on validation, and evaluate once on test.

    Writes out_dir/metrics.json with keys: n_train, n_val, n_test, threshold, false_blocks, missed_spam,
    precision, recall; and out_dir/top_features.csv (feature, coef) with the 20 most spam-like features.
    Returns the metrics dict.
    """
    raise NotImplementedError("Implement run")
