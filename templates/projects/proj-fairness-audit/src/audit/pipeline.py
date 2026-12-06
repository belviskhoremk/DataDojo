from __future__ import annotations

from pathlib import Path


def run(raw_dir: str | Path, out_dir: str | Path, seed: int = 0) -> dict:
    """Train on adult.data, predict adult.test (threshold 0.5), and write out_dir/group_metrics_sex.csv,
    out_dir/group_metrics_race.csv and out_dir/summary.json with `accuracy`, `impact_ratio_sex`,
    `tpr_gap_sex` (Male minus Female) and `tpr_gap_sex_ci` (bootstrap interval, 200 resamples).
    Return the summary dict."""
    raise NotImplementedError("Implement run")
