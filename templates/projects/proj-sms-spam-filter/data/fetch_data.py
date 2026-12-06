"""Download the SMS Spam Collection into data/raw/.

Source: https://archive.ics.uci.edu/dataset/228/sms+spam+collection
License: CC BY 4.0. Cite: Almeida, T. & Hidalgo, J. (2011). SMS Spam Collection.
UCI Machine Learning Repository. https://doi.org/10.24432/C5CC84
"""
from __future__ import annotations

import io
import urllib.request
import zipfile
from pathlib import Path

URL = "https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip"
RAW = Path(__file__).resolve().parent / "raw"


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    target = RAW / "SMSSpamCollection"
    if target.exists():
        print(f"{target} already exists; delete it to download again.")
        return
    req = urllib.request.Request(URL, headers={"User-Agent": "datadojo-project-pack"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        payload = resp.read()
    with zipfile.ZipFile(io.BytesIO(payload)) as zf:
        target.write_bytes(zf.read("SMSSpamCollection"))
    print(f"Saved {target}")


if __name__ == "__main__":
    main()
