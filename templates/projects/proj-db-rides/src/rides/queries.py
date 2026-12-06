"""The functions you implement. Each docstring is the contract the tests check.

`db` is a pymongo Database with collections trips, drivers and riders (see load.py).
`r` is a redis.Redis client with decode_responses=True.
"""
from __future__ import annotations


def revenue_by_city(db) -> dict[str, int]:
    """Total fare of completed trips per city, as {city: revenue}. Use one aggregation pipeline."""
    raise NotImplementedError


def top_rated_drivers(db, n: int = 5, min_ratings: int = 20) -> list[tuple[str, float, int]]:
    """The n drivers with the highest average rating among drivers with at least `min_ratings` rated trips.

    Returns (driver_id, average rounded to 3 decimals, number of ratings), best first, ties by driver_id.
    """
    raise NotImplementedError


def monthly_trips(db, city: str) -> list[tuple[int, int, int]]:
    """Completed trips per calendar month (UTC) in `city`, as (year, month, trips), in time order."""
    raise NotImplementedError


def create_indexes(db) -> None:
    """Create the indexes the apps need:

    - trips: {driver_id: 1, requested_at: -1} for "a driver's latest trips";
    - riders: a unique index on email.
    """
    raise NotImplementedError


def nearby_drivers(r, lon: float, lat: float, km: float) -> list[tuple[str, float]]:
    """Drivers in the geo set `drivers:geo` within `km` of (lon, lat), nearest first, as (driver_id, distance in km
    rounded to 3 decimals)."""
    raise NotImplementedError


def allow_request(r, rider_id: str, now: int, limit: int = 10) -> bool:
    """Fixed-window rate limiter: at most `limit` requests per rider per minute.

    `now` is a Unix time in seconds; the window is now // 60. Count in the key
    `rate:{rider_id}:{window}`, which must expire after 60 seconds. Return True if this request is allowed.
    """
    raise NotImplementedError


def record_completed_trip(r, driver_id: str) -> int:
    """Add one completed trip for `driver_id` to the sorted set `leaderboard:trips`; return the new count."""
    raise NotImplementedError


def leaderboard(r, n: int = 3) -> list[tuple[str, int]]:
    """The n drivers with most completed trips as (driver_id, trips), most first; ties by driver_id descending
    (Redis order for equal scores in reverse)."""
    raise NotImplementedError
