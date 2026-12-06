from collections import Counter, defaultdict
from datetime import datetime

from rides import queries


def test_revenue_by_city(db, data):
    expected = Counter()
    for t in data["trips"]:
        if t["status"] == "completed":
            expected[t["city"]] += t["fare"]
    assert queries.revenue_by_city(db) == dict(expected)


def test_top_rated_drivers(db, data):
    ratings = defaultdict(list)
    for t in data["trips"]:
        if "rating" in t:
            ratings[t["driver_id"]].append(t["rating"])
    rows = [(d, round(sum(v) / len(v), 3), len(v)) for d, v in ratings.items() if len(v) >= 20]
    rows.sort(key=lambda x: (-sum(ratings[x[0]]) / len(ratings[x[0]]), x[0]))
    assert queries.top_rated_drivers(db, n=5, min_ratings=20) == rows[:5]


def test_monthly_trips(db, data):
    c = Counter()
    for t in data["trips"]:
        if t["city"] == "Lome" and t["status"] == "completed":
            d = datetime.fromisoformat(t["requested_at"].replace("Z", "+00:00"))
            c[(d.year, d.month)] += 1
    assert queries.monthly_trips(db, "Lome") == [(y, m, n) for (y, m), n in sorted(c.items())]


def test_create_indexes(db):
    queries.create_indexes(db)
    trips = {tuple(v["key"]): v for v in db.trips.index_information().values()}
    assert (("driver_id", 1), ("requested_at", -1)) in trips, "trips needs {driver_id: 1, requested_at: -1}"
    riders = {tuple(v["key"]): v for v in db.riders.index_information().values()}
    assert riders.get((("email", 1),), {}).get("unique") is True, "riders needs a unique index on email"


def test_driver_query_uses_the_index(db):
    queries.create_indexes(db)
    plan = db.trips.find({"driver_id": "d001"}).sort("requested_at", -1).limit(20).explain()
    text = str(plan["queryPlanner"]["winningPlan"])
    assert "IXSCAN" in text and "SORT" not in text.replace("SORT_KEY", ""), "the latest-trips query should use the index without sorting"
