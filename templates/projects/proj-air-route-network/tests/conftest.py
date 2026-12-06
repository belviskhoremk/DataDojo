from pathlib import Path

import pytest


@pytest.fixture
def raw_dir() -> Path:
    return Path(__file__).parent / "fixtures"


@pytest.fixture
def graph(raw_dir):
    from airnet.data import read_airports, read_routes, route_edges
    from airnet.graph import build_graph

    return build_graph(route_edges(read_routes(raw_dir / "routes.dat"), read_airports(raw_dir / "airports.dat")))
