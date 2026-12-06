"""Download the Electricity Load Diagrams 2011-2014 dataset into data/raw/.

Source: https://archive.ics.uci.edu/dataset/321/electricityloaddiagrams20112014
License: CC BY 4.0. Cite: Trindade, A. (2015). ElectricityLoadDiagrams20112014.
UCI Machine Learning Repository. https://doi.org/10.24432/C58C86
The unzipped file is about 680 MB: 370 clients, one reading every 15 minutes (kW), separator ';',
decimal comma.
"""
from __future__ import annotations

import io
import urllib.request
import zipfile
from pathlib import Path

URL = "https://archive.ics.uci.edu/static/public/321/electricityloaddiagrams20112014.zip"
RAW = Path(__file__).resolve().parent / "raw"


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    target = RAW / "LD2011_2014.txt"
    if target.exists():
        print(f"{target} already exists; delete it to download again.")
        return
    req = urllib.request.Request(URL, headers={"User-Agent": "datadojo-project-pack"})
    with urllib.request.urlopen(req, timeout=600) as resp:
        payload = resp.read()
    with zipfile.ZipFile(io.BytesIO(payload)) as zf:
        target.write_bytes(zf.read("LD2011_2014.txt"))
    print(f"Saved {target}")


if __name__ == "__main__":
    main()
