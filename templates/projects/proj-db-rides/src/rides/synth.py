"""Seeded generator of synthetic ride-hailing data (CC0). Same seed, same data, on every machine."""
from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

CITIES = {
    "Lome": ((1.2228, 6.1375), ["Be", "Tokoin", "Adidogome", "Agoe", "Nyekonakpoe", "Hedzranawoe"], 7),
    "Kara": ((1.1886, 9.5511), ["Tomde", "Kpewa", "Chaminade"], 2),
    "Sokode": ((1.1333, 8.9833), ["Komah", "Didaoure"], 1),
}


def generate(seed: int = 23, n_drivers: int = 60, n_riders: int = 400, n_trips: int = 20_000) -> dict[str, list[dict]]:
    rng = random.Random(seed)
    cities = list(CITIES)
    weights = [CITIES[c][2] for c in cities]
    drivers = []
    for i in range(n_drivers):
        city = rng.choices(cities, weights)[0]
        lon, lat = CITIES[city][0]
        drivers.append({
            "_id": f"d{i + 1:03d}",
            "name": f"Driver {i + 1}",
            "city": city,
            "seats": rng.choice([4, 5, 5, 5, 7, 12]),
            "home": {"lon": round(lon + rng.uniform(-0.04, 0.04), 5), "lat": round(lat + rng.uniform(-0.04, 0.04), 5)},
        })
    riders = []
    for i in range(n_riders):
        riders.append({
            "_id": f"r{i + 1:04d}",
            "city": rng.choices(cities, weights)[0],
            "plan": "plus" if rng.random() < 0.2 else "basic",
            "email": f"rider{i + 1}@example.org",
        })
    by_city = {c: [d for d in drivers if d["city"] == c] for c in cities}
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    trips = []
    for i in range(n_trips):
        city = rng.choices(cities, weights)[0]
        d = rng.choice(by_city[city] or drivers)
        r = rng.choice(riders)
        t = start + timedelta(minutes=rng.randint(0, 90 * 24 * 60))
        km = round(rng.uniform(1.0, 25.0), 1)
        status = "cancelled" if rng.random() < 0.12 else "completed"
        trip = {
            "_id": f"t{i + 1:06d}",
            "driver_id": d["_id"],
            "rider_id": r["_id"],
            "city": city,
            "status": status,
            "requested_at": t.isoformat().replace("+00:00", "Z"),
            "distance_km": km,
            "fare": int(round((500 + 210 * km) / 50.0) * 50),
            "payment": {"method": rng.choices(["cash", "mobile money", "card"], [5, 4, 1])[0]},
            "area": rng.choice(CITIES[city][1]),
        }
        if status == "completed" and rng.random() < 0.8:
            trip["rating"] = rng.choices([5, 4, 3, 2, 1], [9, 6, 2, 1, 1])[0]
        trips.append(trip)
    return {"drivers": drivers, "riders": riders, "trips": trips}
