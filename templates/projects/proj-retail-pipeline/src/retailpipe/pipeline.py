from __future__ import annotations

from pathlib import Path


def run(csv_path: str | Path, work_dir: str | Path) -> dict:
    """raw CSV -> work_dir/raw.parquet -> clean (polars, lazy) -> validate (raise ValueError listing the
    problems if any) -> work_dir/clean.parquet -> work_dir/monthly_kpis.csv. Return
    {"rows_raw": ..., "rows_clean": ..., "months": ...}."""
    raise NotImplementedError("Implement run")
