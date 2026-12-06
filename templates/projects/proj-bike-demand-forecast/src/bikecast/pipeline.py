"""End-to-end run: uv run python -m bikecast.pipeline"""
from __future__ import annotations

from pathlib import Path


def run(raw_dir: str | Path = "data/raw", out_dir: str | Path = "outputs", test_start: str = "2012-07-01") -> dict:
    """Load, featurise, split, fit and evaluate. Write outputs and return the metrics.

    Outputs:
      - out_dir/metrics.json with mae_model, mae_naive1, mae_naive7, n_train, n_test
      - out_dir/predictions.csv with dteday, cnt, pred
      - out_dir/figures/forecast.png
    """
    raise NotImplementedError("Implement run")


if __name__ == "__main__":
    print(run())
