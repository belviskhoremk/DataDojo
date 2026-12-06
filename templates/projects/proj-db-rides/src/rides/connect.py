"""Connections to the pack's databases. Override with MONGO_URL and REDIS_URL (without a database number)."""
from __future__ import annotations

import os

import redis
from pymongo import MongoClient

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://127.0.0.1:27018")
REDIS_URL = os.environ.get("REDIS_URL", "redis://127.0.0.1:6380")


def mongo(db_name: str = "rides"):
    """The MongoDB database `db_name` (the tests use `rides_test`)."""
    return MongoClient(MONGO_URL, serverSelectionTimeoutMS=3000, tz_aware=True)[db_name]


def redis_client(db: int = 0) -> redis.Redis:
    """A Redis client on logical database `db` (the tests use 1), returning str instead of bytes."""
    return redis.Redis.from_url(REDIS_URL, db=db, decode_responses=True, socket_connect_timeout=3)
