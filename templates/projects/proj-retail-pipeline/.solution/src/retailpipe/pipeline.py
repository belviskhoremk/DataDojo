from __future__ import annotations

from pathlib import Path

import polars as pl

from retailpipe.clean import clean_sales
from retailpipe.ingest import csv_to_parquet
from retailpipe.kpis import monthly_kpis
from retailpipe.validate import check_sales


def run(csv_path: str | Path, work_dir: str | Path) -> dict:
    work = Path(work_dir)
    work.mkdir(parents=True, exist_ok=True)
    raw = csv_to_parquet(csv_path, work / "raw.parquet")
    clean = clean_sales(pl.scan_parquet(work / "raw.parquet")).collect()
    problems = check_sales(clean)
    if problems:
        raise ValueError("Validation failed: " + "; ".join(problems))
    clean.write_parquet(work / "clean.parquet")
    kpis = monthly_kpis(work / "clean.parquet")
    kpis.to_csv(work / "monthly_kpis.csv", index=False)
    return {"rows_raw": raw.height, "rows_clean": clean.height, "months": len(kpis)}


if __name__ == "__main__":
    print(run(Path("data/raw/online_retail_ii.csv"), Path("data/parquet")))
