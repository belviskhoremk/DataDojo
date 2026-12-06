"""Download OpenFlights airports and routes into data/raw/.

Source: https://openflights.org/data.php (snapshot on GitHub).
Licence: Open Database License (ODbL 1.0). Attribution: OpenFlights.org. If you publish a database derived
from these files, it must be shared under the same licence. The route data were last updated in 2014.
"""
from __future__ import annotations

import urllib.request
from pathlib import Path

BASE = "https://raw.githubusercontent.com/jpatokal/openflights/master/data/"
RAW = Path(__file__).resolve().parent / "raw"


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    for name in ("airports.dat", "routes.dat"):
        target = RAW / name
        if target.exists():
            print(f"{target} already exists; delete it to download again.")
            continue
        req = urllib.request.Request(BASE + name, headers={"User-Agent": "datadojo-project-pack"})
        with urllib.request.urlopen(req, timeout=120) as resp:
            target.write_bytes(resp.read())
        print(f"Saved {target}")


if __name__ == "__main__":
    main()
