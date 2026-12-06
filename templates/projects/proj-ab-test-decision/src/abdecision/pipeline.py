"""End-to-end run: uv run python -m abdecision.pipeline"""
from __future__ import annotations

from pathlib import Path


def run(raw_dir: str | Path = "data/raw", out_dir: str | Path = "outputs", seed: int = 0) -> dict:
    """Write metrics.json and figures/effect_by_week.png; return the metrics.

    metrics keys: n_control, n_treatment, srm_p, conversion (dict diff, lo, hi),
    revenue_per_user (dict diff, lo, hi), weekly (list of {week, diff, lo, hi}).
    """
    raise NotImplementedError("Implement run")


if __name__ == "__main__":
    print(run())
