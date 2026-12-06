"""Fixtures: a small seeded dataset loaded into a test database (Mongo `rides_test`, Redis db 1).

The tests never touch your working data (Mongo `rides`, Redis db 0). They are skipped when the databases are not
running: start them with `docker compose up -d --wait`.
"""
from __future__ import annotations

import os

import pytest

from rides import connect
from rides.load import load
from rides.synth import generate


@pytest.fixture(scope="session")
def data():
    return generate(seed=7, n_drivers=25, n_riders=80, n_trips=1500)


@pytest.fixture(scope="session")
def dbs(data):
    try:
        db = connect.mongo("rides_test")
        db.client.admin.command("ping")
        r = connect.redis_client(1)
        r.ping()
    except Exception as e:  # noqa: BLE001
        if os.environ.get('DOJO_REQUIRE_DB'):
            raise
        pytest.skip(f"databases not reachable ({type(e).__name__}); run `docker compose up -d --wait`")
    r.flushdb()
    load(data, db, r)
    yield db, r
    db.client.drop_database("rides_test")
    r.flushdb()


@pytest.fixture
def db(dbs):
    return dbs[0]


@pytest.fixture
def r(dbs):
    dbs[1].delete("leaderboard:trips")
    for k in dbs[1].scan_iter("rate:*"):
        dbs[1].delete(k)
    return dbs[1]
