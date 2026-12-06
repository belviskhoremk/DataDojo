from __future__ import annotations

from pathlib import Path


def run(raw_dir: str | Path, out_dir: str | Path, origins: tuple[str, ...] = ("LFW", "LUX")) -> dict:
    """Build the network and write out_dir/hubs.csv (top 20 hubs) and out_dir/reach.json:
    for each origin, the number of airports reachable with 1 and with 2 flights
    ({"LFW": {"1": n1, "2": n2}, ...}). Return the reach dict."""
    raise NotImplementedError("Implement run")
