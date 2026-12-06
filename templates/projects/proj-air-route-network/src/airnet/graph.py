from __future__ import annotations

import networkx as nx
import pandas as pd


def build_graph(edges: pd.DataFrame) -> nx.DiGraph:
    """Directed graph with one edge per row of `edges` and the attribute `n_airlines`."""
    raise NotImplementedError("Implement build_graph")


def hubs(G: nx.DiGraph, k: int = 10) -> pd.DataFrame:
    """The k airports with most destinations (out-degree), with columns `airport`, `destinations` and
    `betweenness` (computed on the undirected version of G, unweighted), sorted by destinations then
    airport code."""
    raise NotImplementedError("Implement hubs")


def reachable(G: nx.DiGraph, origin: str, max_flights: int) -> set[str]:
    """Airports reachable from `origin` with at most `max_flights` flights (origin excluded)."""
    raise NotImplementedError("Implement reachable")


def fewest_flights(G: nx.DiGraph, a: str, b: str) -> list[str] | None:
    """A route from a to b with the fewest flights, as a list of airport codes; None if unreachable."""
    raise NotImplementedError("Implement fewest_flights")
