"""Reference solution (not shipped in the pack)."""
from __future__ import annotations

from pymongo import ASCENDING, DESCENDING


def revenue_by_city(db) -> dict[str, int]:
    rows = db.trips.aggregate([
        {"$match": {"status": "completed"}},
        {"$group": {"_id": "$city", "revenue": {"$sum": "$fare"}}},
    ])
    return {row["_id"]: row["revenue"] for row in rows}


def top_rated_drivers(db, n: int = 5, min_ratings: int = 20) -> list[tuple[str, float, int]]:
    rows = db.trips.aggregate([
        {"$match": {"rating": {"$exists": True}}},
        {"$group": {"_id": "$driver_id", "avg": {"$avg": "$rating"}, "n": {"$sum": 1}}},
        {"$match": {"n": {"$gte": min_ratings}}},
        {"$sort": {"avg": -1, "_id": 1}},
        {"$limit": n},
    ])
    return [(row["_id"], round(row["avg"], 3), row["n"]) for row in rows]


def monthly_trips(db, city: str) -> list[tuple[int, int, int]]:
    rows = db.trips.aggregate([
        {"$match": {"city": city, "status": "completed"}},
        {"$group": {"_id": {"y": {"$year": "$requested_at"}, "m": {"$month": "$requested_at"}}, "n": {"$sum": 1}}},
        {"$sort": {"_id.y": 1, "_id.m": 1}},
    ])
    return [(row["_id"]["y"], row["_id"]["m"], row["n"]) for row in rows]


def create_indexes(db) -> None:
    db.trips.create_index([("driver_id", ASCENDING), ("requested_at", DESCENDING)])
    db.riders.create_index([("email", ASCENDING)], unique=True)


def nearby_drivers(r, lon: float, lat: float, km: float) -> list[tuple[str, float]]:
    rows = r.geosearch("drivers:geo", longitude=lon, latitude=lat, radius=km, unit="km", sort="ASC", withdist=True)
    return [(member, round(float(dist), 3)) for member, dist in rows]


def allow_request(r, rider_id: str, now: int, limit: int = 10) -> bool:
    key = f"rate:{rider_id}:{now // 60}"
    pipe = r.pipeline(transaction=True)
    pipe.incr(key)
    pipe.expire(key, 60)
    count, _ = pipe.execute()
    return count <= limit


def record_completed_trip(r, driver_id: str) -> int:
    return int(r.zincrby("leaderboard:trips", 1, driver_id))


def leaderboard(r, n: int = 3) -> list[tuple[str, int]]:
    return [(member, int(score)) for member, score in r.zrange("leaderboard:trips", 0, n - 1, desc=True, withscores=True)]
