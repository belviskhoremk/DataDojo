"""Load OpenFlights airports and routes into Neo4j.

Model: (:Airport {iata, name, city, country, lat, lon})-[:ROUTE {airline, stops}]->(:Airport).
One ROUTE relationship per airline and direction, as in routes.dat.

    uv run python -m flights.load
"""
from __future__ import annotations

import csv
from pathlib import Path

from . import connect

RAW = Path(__file__).resolve().parents[2] / "data" / "raw"
NULL = "\\N"


def read_airports(path: Path) -> list[dict]:
    rows = []
    with open(path, encoding="utf-8", newline="") as f:
        for r in csv.reader(f):
            iata = r[4]
            if not iata or iata == NULL or len(iata) != 3:
                continue
            rows.append({"iata": iata, "name": r[1], "city": r[2], "country": r[3], "lat": float(r[6]), "lon": float(r[7])})
    return rows


def read_routes(path: Path, known: set[str]) -> list[dict]:
    rows = []
    with open(path, encoding="utf-8", newline="") as f:
        for r in csv.reader(f):
            src, dst = r[2], r[4]
            if src in known and dst in known and src != dst:
                rows.append({"src": src, "dst": dst, "airline": r[0], "stops": int(r[7]) if r[7].isdigit() else 0})
    return rows


def load(session, airports: list[dict], routes: list[dict], batch: int = 5000) -> dict[str, int]:
    """Replace the graph with the given airports and routes."""
    session.run("MATCH (n) CALL (n) { DETACH DELETE n } IN TRANSACTIONS OF 10000 ROWS").consume()
    session.run("CREATE CONSTRAINT airport_iata IF NOT EXISTS FOR (a:Airport) REQUIRE a.iata IS UNIQUE").consume()
    for i in range(0, len(airports), batch):
        session.run("UNWIND $rows AS row CREATE (a:Airport) SET a = row", rows=airports[i : i + batch]).consume()
    for i in range(0, len(routes), batch):
        session.run(
            "UNWIND $rows AS row MATCH (s:Airport {iata: row.src}), (d:Airport {iata: row.dst}) "
            "CREATE (s)-[:ROUTE {airline: row.airline, stops: row.stops}]->(d)",
            rows=routes[i : i + batch],
        ).consume()
    return {"airports": len(airports), "routes": len(routes)}


if __name__ == "__main__":
    airports = read_airports(RAW / "airports.dat")
    routes = read_routes(RAW / "routes.dat", {a["iata"] for a in airports})
    with connect.driver() as d, d.session() as s:
        print(load(s, airports, routes))
