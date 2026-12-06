"""Download Online Retail II and save both yearly sheets as one CSV in data/raw/.

Source: https://archive.ics.uci.edu/dataset/502/online+retail+ii
License: CC BY 4.0. Cite: Chen, D. (2012). Online Retail II. UCI Machine Learning Repository.
https://doi.org/10.24432/C5CG6D
Converting the Excel file takes a few minutes (about one million rows).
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
    target = RAW / "online_retail_ii.csv"
    if target.exists():
        print(f"{target} already exists; delete it to download again.")
        return
    req = urllib.request.Request(URL, headers={"User-Agent": "datadojo-project-pack"})
    with urllib.request.urlopen(req, timeout=300) as resp:
        payload = resp.read()
    with zipfile.ZipFile(io.BytesIO(payload)) as zf:
        name = next(n for n in zf.namelist() if n.endswith(".xlsx"))
        sheets = pd.read_excel(io.BytesIO(zf.read(name)), sheet_name=None, dtype={"Invoice": str, "StockCode": str})
    pd.concat(sheets.values(), ignore_index=True).to_csv(target, index=False)
    print(f"Saved {target}")


if __name__ == "__main__":
    main()
