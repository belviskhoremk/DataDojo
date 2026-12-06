"""A small invented network (real airport codes, made-up routes) loaded into the `neo4j-test` container.

The tests never touch your data in the `neo4j` service. They are skipped when Neo4j is not running: start it with
`docker compose up -d --wait`.
"""
from __future__ import annotations

import os

import pytest

from flights import connect
from flights.load import load

AIRPORTS = ["LFW", "ACC", "LOS", "ABJ", "CDG", "BRU", "LUX", "FRA", "AMS", "OUA", "NIM", "ZZZ"]
ROUTES = [
    ("LFW", "ACC", "AW"), ("ACC", "LFW", "AW"), ("LFW", "ABJ", "HF"), ("LFW", "CDG", "AF"), ("LFW", "BRU", "SN"),
    ("LFW", "OUA", "KP"), ("ACC", "LOS", "AW"), ("LOS", "ACC", "AW"), ("ABJ", "CDG", "AF"), ("ABJ", "CDG", "HF"),
    ("CDG", "LUX", "AF"), ("LUX", "CDG", "LG"), ("CDG", "FRA", "AF"), ("FRA", "LUX", "LH"), ("BRU", "LUX", "SN"),
    ("AMS", "LUX", "KL"), ("LUX", "AMS", "LG"), ("OUA", "NIM", "2J"), ("CDG", "AMS", "AF"), ("CDG", "LFW", "AF"),
]


@pytest.fixture(scope="session")
def network():
    return AIRPORTS, ROUTES


@pytest.fixture(scope="session")
def session(network):
    airports, routes = network
    try:
        drv = connect.driver(test=True)
        drv.verify_connectivity()
    except Exception as e:  # noqa: BLE001
        if os.environ.get('DOJO_REQUIRE_DB'):
            raise
        pytest.skip(f"Neo4j test instance not reachable ({type(e).__name__}); run `docker compose up -d --wait`")
    with drv, drv.session() as s:
        load(
            s,
            [{"iata": a, "name": a, "city": a, "country": "", "lat": 0.0, "lon": 0.0} for a in airports],
            [{"src": a, "dst": b, "airline": al, "stops": 0} for a, b, al in routes],
        )
        yield s
