"""Download Online Retail II and convert both sheets to data/raw/online_retail_II.csv.

Source: https://archive.ics.uci.edu/dataset/502/online+retail+ii
License: CC BY 4.0. Cite: Chen, D. (2019). Online Retail II. UCI Machine Learning Repository.
Needs pandas and openpyxl (installed by `uv sync`).
"""
from __future__ import annotations

import io
import urllib.request
import zipfile
from pathlib import Path

import pandas as pd

URL = "https://archive.ics.uci.edu/static/public/502/online+retail+ii.zip"
RAW = Path(__file__).resolve().parent / "raw"


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    out = RAW / "online_retail_II.csv"
    if out.exists():
        print(f"{out} already exists; delete it to download again.")
        return
    req = urllib.request.Request(URL, headers={"User-Agent": "datadojo-project-pack"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        payload = resp.read()
    with zipfile.ZipFile(io.BytesIO(payload)) as zf:
        xlsx = next(n for n in zf.namelist() if n.endswith(".xlsx"))
        sheets = pd.read_excel(io.BytesIO(zf.read(xlsx)), sheet_name=None, dtype={"Invoice": str, "StockCode": str})
    df = pd.concat(sheets.values(), ignore_index=True)
    df["Customer ID"] = df["Customer ID"].astype("Int64")
    df.to_csv(out, index=False)
    print(f"Saved {len(df):,} rows to {out}")


if __name__ == "__main__":
    main()
