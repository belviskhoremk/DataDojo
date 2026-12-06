"""Download the OpenFlights airports and routes into data/raw/.

Source: https://openflights.org/data.php (snapshot on GitHub). Licence: Open Database License (ODbL 1.0); the
contents are under the Database Contents License (DbCL 1.0). Attribute OpenFlights.org when you share results,
and share any derived database under the ODbL. The route data stopped being updated in June 2014, so treat it as
historical. Not suitable for navigation.
"""
from __future__ import annotations

import urllib.request
from pathlib import Path

RAW = Path(__file__).resolve().parent / "raw"
BASE = "https://raw.githubusercontent.com/jpatokal/openflights/master/data/"
FILES = ["airports.dat", "routes.dat"]

if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        dest = RAW / name
        urllib.request.urlretrieve(BASE + name, dest)
        print(f"{name}: {dest.stat().st_size / 1e6:.1f} MB")
