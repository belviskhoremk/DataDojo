"""Neo4j drivers for the pack. Override with NEO4J_URL and NEO4J_TEST_URL."""
from __future__ import annotations

import os

from neo4j import GraphDatabase

AUTH = ("neo4j", os.environ.get("NEO4J_PASSWORD", "dojo-flights"))
URL = os.environ.get("NEO4J_URL", "bolt://127.0.0.1:7688")
TEST_URL = os.environ.get("NEO4J_TEST_URL", "bolt://127.0.0.1:7689")


def driver(test: bool = False):
    return GraphDatabase.driver(TEST_URL if test else URL, auth=AUTH, connection_timeout=5)
