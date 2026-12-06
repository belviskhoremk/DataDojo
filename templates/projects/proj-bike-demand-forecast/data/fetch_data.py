"""Download the UCI Bike Sharing dataset into data/raw/.

Source: https://archive.ics.uci.edu/dataset/275/bike+sharing+dataset
License: CC BY 4.0. Cite: Fanaee-T, H. (2013). Bike Sharing. UCI Machine Learning Repository.
"""
from __future__ import annotations

import io
import urllib.request
import zipfile
from pathlib import Path

URL = "https://archive.ics.uci.edu/static/public/275/bike+sharing+dataset.zip"
RAW = Path(__file__).resolve().parent / "raw"


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    if (RAW / "day.csv").exists():
        print("data/raw/day.csv already exists; delete it to download again.")
        return
    req = urllib.request.Request(URL, headers={"User-Agent": "datadojo-project-pack"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        payload = resp.read()
    with zipfile.ZipFile(io.BytesIO(payload)) as zf:
        for name in ("day.csv", "hour.csv"):
            (RAW / name).write_bytes(zf.read(name))
    print(f"Saved day.csv and hour.csv to {RAW}")


if __name__ == "__main__":
    main()
