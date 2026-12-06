"""End-to-end run: uv run python -m retailretention.pipeline"""
from __future__ import annotations

from pathlib import Path


def run(raw_dir: str | Path = "data/raw", out_dir: str | Path = "outputs") -> dict:
    """Load, clean, build RFM and cohorts, write outputs, return metrics.

    metrics.json keys: rows_raw, rows_clean, removed (dict), customers, revenue, top20_share.
    Files: rfm.csv, retention.csv, figures/retention.png. The snapshot date is the day after the last invoice.
    """
    raise NotImplementedError("Implement run")


if __name__ == "__main__":
    print(run())
