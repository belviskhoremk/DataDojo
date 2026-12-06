"""The functions you implement. `session` is a neo4j Session. Write each as one Cypher query with parameters.

Graph model: (:Airport {iata, name, city, country, lat, lon})-[:ROUTE {airline, stops}]->(:Airport)
"""
from __future__ import annotations


def direct_destinations(session, iata: str) -> list[str]:
    """IATA codes reachable with one direct flight from `iata`, each once, sorted."""
    raise NotImplementedError


def within_one_connection(session, iata: str) -> list[str]:
    """IATA codes reachable with at most one connection (one or two flights), excluding `iata`, each once, sorted."""
    raise NotImplementedError


def fewest_flights(session, src: str, dst: str) -> int | None:
    """The minimum number of flights from `src` to `dst`, or None if `dst` cannot be reached."""
    raise NotImplementedError


def top_hubs(session, n: int = 5) -> list[tuple[str, int]]:
    """The n airports with the most distinct direct destinations, as (iata, destinations), most first, ties by iata."""
    raise NotImplementedError


def airlines_between(session, src: str, dst: str) -> list[str]:
    """Airline codes that fly directly from `src` to `dst`, each once, sorted."""
    raise NotImplementedError


def add_route(session, src: str, dst: str, airline: str) -> None:
    """Add a direct route without creating duplicates: running it twice must leave one relationship.
    Both airports already exist."""
    raise NotImplementedError
