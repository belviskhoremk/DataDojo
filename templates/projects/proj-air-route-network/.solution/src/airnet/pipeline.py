from __future__ import annotations

import json
from pathlib import Path

from airnet.data import read_airports, read_routes, route_edges
from airnet.graph import build_graph, hubs, reachable


def run(raw_dir: str | Path, out_dir: str | Path, origins: tuple[str, ...] = ("LFW", "LUX")) -> dict:
    raw, out = Path(raw_dir), Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    G = build_graph(route_edges(read_routes(raw / "routes.dat"), read_airports(raw / "airports.dat")))
    hubs(G, 20).to_csv(out / "hubs.csv", index=False)
    reach = {o: {str(k): len(reachable(G, o, k)) for k in (1, 2)} for o in origins if o in G}
    (out / "reach.json").write_text(json.dumps(reach, indent=2))
    return reach


if __name__ == "__main__":
    print(run(Path("data/raw"), Path("outputs")))
