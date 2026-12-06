"""Download the Adult (Census Income) dataset into data/raw/.

Source: https://archive.ics.uci.edu/dataset/2/adult
License: CC BY 4.0. Cite: Becker, B. & Kohavi, R. (1996). Adult. UCI Machine Learning Repository.
https://doi.org/10.24432/C5XW20
Extracted from the 1994 US Census database; records are anonymised by the source.
"""
from __future__ import annotations

import io
import urllib.request
import zipfile
from pathlib import Path

URL = "https://archive.ics.uci.edu/static/public/2/adult.zip"
RAW = Path(__file__).resolve().parent / "raw"


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    if (RAW / "adult.data").exists():
        print("data/raw/adult.data already exists; delete it to download again.")
        return
    req = urllib.request.Request(URL, headers={"User-Agent": "datadojo-project-pack"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        payload = resp.read()
    with zipfile.ZipFile(io.BytesIO(payload)) as zf:
        for name in ("adult.data", "adult.test"):
            (RAW / name).write_bytes(zf.read(name))
    print(f"Saved adult.data and adult.test to {RAW}")


if __name__ == "__main__":
    main()
