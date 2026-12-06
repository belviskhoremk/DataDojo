"""Download the UCI Heart Disease data (Cleveland subset) into data/raw/.

Source: https://archive.ics.uci.edu/dataset/45/heart+disease
License: CC BY 4.0. Cite: Janosi, A., Steinbrunn, W., Pfisterer, M. and Detrano, R. (1988).
Heart Disease. UCI Machine Learning Repository.
"""
from __future__ import annotations

import io
import urllib.request
import zipfile
from pathlib import Path

URL = "https://archive.ics.uci.edu/static/public/45/heart+disease.zip"
RAW = Path(__file__).resolve().parent / "raw"
FILES = ["processed.cleveland.data", "processed.hungarian.data", "processed.switzerland.data", "heart-disease.names"]


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(URL, headers={"User-Agent": "datadojo-project-pack"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        payload = resp.read()
    with zipfile.ZipFile(io.BytesIO(payload)) as zf:
        for name in FILES:
            (RAW / name).write_bytes(zf.read(name))
    print(f"Saved {len(FILES)} files to {RAW}")


if __name__ == "__main__":
    main()
