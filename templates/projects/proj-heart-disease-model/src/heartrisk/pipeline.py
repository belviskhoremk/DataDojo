"""End-to-end run: uv run python -m heartrisk.pipeline"""
from __future__ import annotations

from pathlib import Path


def run(raw_dir: str | Path = "data/raw", out_dir: str | Path = "outputs", seed: int = 42) -> dict:
    """Split, cross-validate, fit, evaluate once on the test set and write outputs.

    metrics.json keys: cv_auc_mean, cv_auc_sd, test_auc, test_brier, baseline_brier, n_train, n_test.
    Also writes coefficients.csv (feature, coef) and figures/roc.png, figures/calibration.png.
    """
    raise NotImplementedError("Implement run")


if __name__ == "__main__":
    print(run())
