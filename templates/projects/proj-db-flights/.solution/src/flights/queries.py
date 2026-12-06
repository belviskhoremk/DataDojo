"""Reference solution (not shipped in the pack)."""
from __future__ import annotations


def direct_destinations(session, iata: str) -> list[str]:
    q = "MATCH (:Airport {iata: $iata})-[:ROUTE]->(d:Airport) RETURN DISTINCT d.iata AS iata ORDER BY iata"
    return [r["iata"] for r in session.run(q, iata=iata)]


def within_one_connection(session, iata: str) -> list[str]:
    q = (
        "MATCH (a:Airport {iata: $iata})-[:ROUTE*1..2]->(d:Airport) WHERE d <> a "
        "RETURN DISTINCT d.iata AS iata ORDER BY iata"
    )
    return [r["iata"] for r in session.run(q, iata=iata)]


def fewest_flights(session, src: str, dst: str) -> int | None:
    if src == dst:
        return 0
    q = "MATCH p = shortestPath((:Airport {iata: $src})-[:ROUTE*]->(:Airport {iata: $dst})) RETURN length(p) AS n"
    rec = session.run(q, src=src, dst=dst).single()
    return rec["n"] if rec else None


def top_hubs(session, n: int = 5) -> list[tuple[str, int]]:
    q = (
        "MATCH (a:Airport)-[:ROUTE]->(d:Airport) "
        "WITH a, count(DISTINCT d) AS k ORDER BY k DESC, a.iata LIMIT $n RETURN a.iata AS iata, k"
    )
    return [(r["iata"], r["k"]) for r in session.run(q, n=n)]


def airlines_between(session, src: str, dst: str) -> list[str]:
    q = "MATCH (:Airport {iata: $src})-[r:ROUTE]->(:Airport {iata: $dst}) RETURN DISTINCT r.airline AS al ORDER BY al"
    return [r["al"] for r in session.run(q, src=src, dst=dst)]


def add_route(session, src: str, dst: str, airline: str) -> None:
    q = "MATCH (s:Airport {iata: $src}), (d:Airport {iata: $dst}) MERGE (s)-[:ROUTE {airline: $airline}]->(d)"
    session.run(q, src=src, dst=dst, airline=airline).consume()
