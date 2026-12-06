"""Load the generated data into MongoDB (collections trips, drivers, riders) and Redis (driver home positions).

    uv run python -m rides.load
"""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from . import connect

RAW = Path(__file__).resolve().parents[2] / "data" / "raw"


def _parse(doc: dict) -> dict:
    if "requested_at" in doc:
        doc = {**doc, "requested_at": datetime.fromisoformat(doc["requested_at"].replace("Z", "+00:00"))}
    return doc


def load(data: dict[str, list[dict]], db, r) -> dict[str, int]:
    """Replace the collections with `data` and the Redis keys of the pack. Returns document counts."""
    counts = {}
    for name in ("drivers", "riders", "trips"):
        db[name].drop()
        docs = [_parse(d) for d in data[name]]
        if docs:
            db[name].insert_many(docs)
        counts[name] = len(docs)
    r.delete("drivers:geo", "leaderboard:trips")
    for d in data["drivers"]:
        r.geoadd("drivers:geo", (d["home"]["lon"], d["home"]["lat"], d["_id"]))
    return counts


def read_raw(raw: Path = RAW) -> dict[str, list[dict]]:
    return {n: [json.loads(line) for line in (raw / f"{n}.jsonl").read_text().splitlines() if line] for n in ("drivers", "riders", "trips")}


if __name__ == "__main__":
    print(load(read_raw(), connect.mongo(), connect.redis_client()))
