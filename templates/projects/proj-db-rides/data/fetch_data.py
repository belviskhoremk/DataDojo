"""Write the synthetic ride-hailing data to data/raw/*.jsonl (seeded, CC0).

There is no public, openly licensed trip-level dataset of a ride-hailing app with drivers and riders, so this
pack simulates one. Run it once, then `uv run python -m rides.load` with the databases up.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from rides.synth import generate  # noqa: E402

RAW = ROOT / "data" / "raw"

if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    data = generate()
    for name, docs in data.items():
        with open(RAW / f"{name}.jsonl", "w") as f:
            for d in docs:
                f.write(json.dumps(d) + "\n")
        print(f"{name}: {len(docs)} documents")
