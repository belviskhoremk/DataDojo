from __future__ import annotations

import networkx as nx
import pandas as pd


def build_graph(edges: pd.DataFrame) -> nx.DiGraph:
    return nx.from_pandas_edgelist(edges, "src", "dst", edge_attr="n_airlines", create_using=nx.DiGraph)


def hubs(G: nx.DiGraph, k: int = 10) -> pd.DataFrame:
    btw = nx.betweenness_centrality(G.to_undirected())
    df = pd.DataFrame({"airport": list(G.nodes),
                       "destinations": [G.out_degree(n) for n in G.nodes],
                       "betweenness": [btw[n] for n in G.nodes]})
    return (df.sort_values(["destinations", "airport"], ascending=[False, True])
              .head(k).reset_index(drop=True))


def reachable(G: nx.DiGraph, origin: str, max_flights: int) -> set[str]:
    lengths = nx.single_source_shortest_path_length(G, origin, cutoff=max_flights)
    return {n for n in lengths if n != origin}


def fewest_flights(G: nx.DiGraph, a: str, b: str) -> list[str] | None:
    try:
        return nx.shortest_path(G, a, b)
    except (nx.NetworkXNoPath, nx.NodeNotFound):
        return None
