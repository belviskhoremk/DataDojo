"""Generate the fixtures of the NoSQL sandboxes (seeded, reproducible).

Writes content/db/fixtures/{mongo,redis,rowkey,mapreduce}/... All data are synthetic and invented by DataDojo
(CC0), except the short book excerpts in mapreduce/books*.json, which come from public domain novels
(Austen 1813, Melville 1851, Carroll 1865, Shelley 1818).

Run: uv run python scripts/data/generate_nosql_fixtures.py
"""

from __future__ import annotations

import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "content" / "db" / "fixtures"


def write(rel: str, data) -> None:
    p = ROOT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, str):
        p.write_text(data, encoding="utf-8")
    else:
        p.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {p.relative_to(ROOT.parents[2])}")


def iso(d: datetime) -> dict:
    return {"$date": d.strftime("%Y-%m-%dT%H:%M:%SZ")}


# --------------------------------------------------------------------------------------------
# Ride-hailing (use case 23): MongoDB trips, drivers, riders
# --------------------------------------------------------------------------------------------

def rides():
    rng = random.Random(23)
    areas = {
        "Lomé": ["Bè", "Tokoin", "Adidogomé", "Agoè", "Nyékonakpoè", "Hédzranawoé"],
        "Kara": ["Tomdè", "Kpéwa", "Chaminade"],
        "Sokodé": ["Komah", "Didaouré"],
    }
    centers = {"Lomé": (1.2228, 6.1375), "Kara": (1.1886, 9.5511), "Sokodé": (1.1333, 8.9833)}
    driver_names = ["Koffi Amouzou", "Edem Agbo", "Kossi Mensah", "Abla Tchalla", "Messan Ayivi", "Yawa Kpodar", "Dodzi Akakpo", "Folly Lawson"]
    makes = [("Toyota", "Corolla", 5), ("Toyota", "Yaris", 5), ("Hyundai", "Accent", 5), ("Kia", "Rio", 5), ("Toyota", "Hiace", 12), ("Suzuki", "Alto", 4)]
    langs = [["fr", "ee"], ["fr", "en"], ["fr", "kab"], ["fr"], ["fr", "ee", "en"], ["fr", "mina"]]
    drivers = []
    for i, name in enumerate(driver_names):
        city = "Lomé" if i < 5 else ("Kara" if i < 7 else "Sokodé")
        make, model, seats = makes[i % len(makes)]
        drivers.append(
            {
                "_id": f"d{i + 1:02d}",
                "name": name,
                "city": city,
                "vehicle": {"make": make, "model": model, "year": 2012 + rng.randint(0, 11), "seats": seats},
                "languages": langs[i % len(langs)],
                "joined": iso(datetime(2023, 1, 1, tzinfo=timezone.utc) + timedelta(days=rng.randint(0, 900))),
                "active": i not in (3,),
            }
        )
    rider_names = ["Ama Dossou", "Kofi Adjo", "Esi Gbeto", "Yao Komlan", "Afi Sossou", "Kodjo Atsu", "Mawuli Ekpe", "Sena Anani", "Elom Fiagbe", "Dzifa Assou", "Komi Djossou", "Akosua Bruce"]
    riders = []
    for i, name in enumerate(rider_names):
        first, last = name.split()
        riders.append(
            {
                "_id": f"r{i + 1:02d}",
                "name": name,
                "city": "Lomé" if i < 9 else rng.choice(["Kara", "Sokodé"]),
                "plan": "plus" if i % 4 == 0 else "basic",
                "signup": iso(datetime(2025, 1, 1, tzinfo=timezone.utc) + timedelta(days=rng.randint(0, 300))),
                "email": f"{first.lower()}.{last.lower()}@example.org",
            }
        )
    trips = []
    start = datetime(2026, 1, 3, 6, 0, tzinfo=timezone.utc)
    by_city = {c: [d for d in drivers if d["city"] == c] for c in areas}
    for i in range(60):
        city = rng.choices(["Lomé", "Kara", "Sokodé"], weights=[7, 2, 1])[0]
        d = rng.choice(by_city[city])
        r = rng.choice([x for x in riders if x["city"] == city] or riders)
        t = start + timedelta(hours=rng.randint(0, 24 * 85), minutes=rng.choice([0, 10, 20, 35, 45]))
        km = round(rng.uniform(1.2, 22.0), 1)
        fare = int(round((500 + 210 * km) / 50.0) * 50)
        status = "cancelled" if rng.random() < 0.15 else "completed"
        tags = []
        if t.hour >= 21 or t.hour < 5:
            tags.append("night")
        if rng.random() < 0.12:
            tags.append("airport")
        if rng.random() < 0.15:
            tags.append("rain")
        if rng.random() < 0.1:
            tags.append("shared")
        trip = {
            "_id": f"t{i + 1:03d}",
            "rider_id": r["_id"],
            "driver_id": d["_id"],
            "city": city,
            "status": status,
            "requested_at": iso(t),
            "distance_km": km,
            "fare": fare,
            "payment": {"method": rng.choices(["cash", "mobile money", "card"], weights=[5, 4, 1])[0], "tip": rng.choice([0, 0, 0, 100, 200, 500])},
            "pickup": {"area": rng.choice(areas[city]), "lon": round(centers[city][0] + rng.uniform(-0.03, 0.03), 4), "lat": round(centers[city][1] + rng.uniform(-0.03, 0.03), 4)},
            "tags": tags,
        }
        if status == "completed" and rng.random() < 0.8:
            trip["rating"] = rng.choices([5, 4, 3, 2, 1], weights=[9, 6, 2, 1, 1])[0]
        if status == "cancelled":
            trip["payment"]["tip"] = 0
        trips.append(trip)
    trips.sort(key=lambda x: x["requested_at"]["$date"])
    for i, tr in enumerate(trips):
        tr["_id"] = f"t{i + 1:03d}"
    write("mongo/rides.json", {"description": "A ride-hailing app in Togo, January to March 2026 (synthetic). Fares in CFA francs.", "collections": {"trips": trips, "drivers": drivers, "riders": riders}})
    return trips, drivers, riders


# --------------------------------------------------------------------------------------------
# The Phase 4 bike-parts shop, as documents (use case 24: from 3NF to documents)
# --------------------------------------------------------------------------------------------

def shop():
    cats = {1: ("Drivetrain", None), 2: ("Brakes", None), 3: ("Wheels", None), 4: ("Chains", 1), 5: ("Cassettes", 1), 6: ("Disc brakes", 2), 7: ("Rim brakes", 2), 8: ("Lights", None), 9: ("Tyres", 3)}
    sup = {1: ("Velotech", "Germany"), 2: ("Rapido", "Italy"), 3: ("NordCycle", "Denmark"), 4: ("Atlas Parts", "Taiwan")}
    prods = [
        (101, "Chain 11-speed", 4, 1, 32.50, 40, False),
        (102, "Chain 12-speed", 4, 1, 45.00, 12, False),
        (103, "Cassette 11-32", 5, 2, 79.90, 8, False),
        (104, "Cassette 10-51", 5, 2, 129.00, 0, False),
        (105, "Disc pads (resin)", 6, 3, 14.90, 120, False),
        (106, "Hydraulic caliper", 6, 3, 89.00, 6, False),
        (107, "Rim brake shoes", 7, 2, 9.50, 60, True),
        (108, "Wheelset 29in", 3, 1, 420.00, 3, False),
        (109, "Inner tube 29in", 3, None, 6.90, 200, False),
        (110, "Chain checker", 4, None, 11.00, 25, False),
        (111, "Front light 800 lm", 8, 3, 59.00, 15, False),
    ]
    tags = {101: ["11-speed", "steel"], 102: ["12-speed", "steel"], 103: ["11-speed"], 104: ["12-speed", "wide range"], 105: ["resin", "quiet"], 106: ["hydraulic"], 107: [], 108: ["29in", "aluminium"], 109: ["29in"], 110: ["tool"], 111: ["usb", "800 lm"]}

    def path(c):
        out = []
        while c is not None:
            out.insert(0, cats[c][0])
            c = cats[c][1]
        return out

    products = []
    for pid, name, cat, s, price, stock, disc in prods:
        doc = {"_id": pid, "name": name, "category": path(cat), "price": price, "stock": stock, "discontinued": disc, "tags": tags[pid]}
        if s is not None:
            doc["supplier"] = {"name": sup[s][0], "country": sup[s][1]}
        products.append(doc)
    customers = {1: ("Anouk Muller", "Luxembourg"), 2: ("Tomas Novak", "Czechia"), 3: ("Ines Duarte", "Portugal"), 4: ("Kwame Owusu", "Ghana"), 5: ("Sofie Jensen", "Denmark"), 6: ("Luca Bianchi", "Italy"), 7: ("Mia Schmit", "Luxembourg")}
    orders_rows = [
        (1001, 1, "2025-01-10", "delivered", "2025-01-12"),
        (1002, 2, "2025-01-22", "delivered", "2025-01-25"),
        (1003, 1, "2025-02-14", "delivered", "2025-02-15"),
        (1004, 3, "2025-03-02", "cancelled", None),
        (1005, 4, "2025-03-20", "shipped", "2025-03-24"),
        (1006, 5, "2025-04-07", "delivered", "2025-04-09"),
        (1007, 3, "2025-04-28", "delivered", "2025-05-02"),
        (1008, 1, "2025-05-30", "pending", None),
        (1009, 2, "2025-06-03", "shipped", "2025-06-05"),
        (1010, 5, "2025-06-21", "pending", None),
    ]
    lines = {
        1001: [(101, 2, 32.50), (105, 4, 14.90)],
        1002: [(108, 1, 420.00)],
        1003: [(103, 1, 79.90), (101, 1, 32.50)],
        1004: [(106, 2, 89.00)],
        1005: [(109, 6, 6.90), (105, 2, 14.90)],
        1006: [(104, 1, 129.00), (102, 1, 45.00), (110, 1, 11.00)],
        1007: [(105, 8, 13.50)],
        1008: [(102, 2, 45.00)],
        1009: [(107, 4, 9.50), (109, 2, 6.90)],
        1010: [(106, 1, 89.00), (105, 2, 14.90)],
    }
    pname = {p[0]: p[1] for p in prods}
    orders = []
    for oid, cid, placed, status, shipped in orders_rows:
        doc = {
            "_id": oid,
            "customer": {"id": cid, "name": customers[cid][0], "country": customers[cid][1]},
            "placed": {"$date": f"{placed}T00:00:00Z"},
            "status": status,
            "lines": [{"product_id": p, "name": pname[p], "qty": q, "unit_price": u} for p, q, u in lines[oid]],
        }
        if shipped:
            doc["shipped"] = {"$date": f"{shipped}T00:00:00Z"}
        orders.append(doc)
    reviews = [
        {"_id": 1, "product_id": 105, "customer_id": 1, "stars": 5, "text": "Quiet and they last."},
        {"_id": 2, "product_id": 105, "customer_id": 4, "stars": 4, "text": "Good value."},
        {"_id": 3, "product_id": 108, "customer_id": 2, "stars": 5, "text": "Stiff and light."},
        {"_id": 4, "product_id": 101, "customer_id": 1, "stars": 3, "text": "Wore faster than expected."},
        {"_id": 5, "product_id": 104, "customer_id": 5, "stars": 4, "text": "Huge range, slightly heavy."},
        {"_id": 6, "product_id": 105, "customer_id": 3, "stars": 2, "text": "Squeal in the wet."},
        {"_id": 7, "product_id": 106, "customer_id": 3, "stars": 5, "text": "Strong, easy to bleed."},
    ]
    write("mongo/shop.json", {"description": "The bike-parts shop of the SQL track, stored as documents: orders embed their lines and a customer snapshot.", "collections": {"orders": orders, "products": products, "reviews": reviews}})


# --------------------------------------------------------------------------------------------
# Redis fixtures
# --------------------------------------------------------------------------------------------

def redis_rides():
    rng = random.Random(7)
    lines = ["# Ride-hailing data layer in Lomé (synthetic). Driver positions, sessions, a ride queue, ratings."]
    drivers = ["d01", "d02", "d03", "d04", "d05", "d06", "d07", "d08"]
    # Positions around central Lomé.
    for d in drivers:
        lon = round(1.2228 + rng.uniform(-0.04, 0.04), 5)
        lat = round(6.1375 + rng.uniform(-0.03, 0.03), 5)
        lines.append(f"GEOADD drivers:lome {lon} {lat} {d}")
    lines.append("HSET driver:d01 name \"Koffi Amouzou\" status available seats 5 rating 4.8")
    lines.append("HSET driver:d02 name \"Edem Agbo\" status on_trip seats 5 rating 4.6")
    lines.append("HSET driver:d03 name \"Kossi Mensah\" status available seats 5 rating 4.9")
    lines.append("HSET driver:d05 name \"Messan Ayivi\" status offline seats 12 rating 4.4")
    lines.append("ZADD drivers:rating 4.8 d01 4.6 d02 4.9 d03 4.2 d04 4.4 d05 4.7 d06 4.5 d07 4.1 d08")
    lines.append("RPUSH rides:pending ride:9001 ride:9002 ride:9003")
    lines.append("SET session:7f3a r01 EX 1800")
    lines.append("SET session:91bc r04 EX 600")
    lines.append("SET trips:count:2026-03-02 418")
    lines.append("SADD rider:r01:favorites d03 d06")
    lines.append("SADD rider:r04:favorites d03 d01 d07")
    write("redis/rides.redis", "\n".join(lines) + "\n")


def redis_shop():
    lines = [
        "# Web shop data layer (synthetic): product cache, carts, page views, best sellers.",
        "SET product:101 \"{\\\"name\\\": \\\"Chain 11-speed\\\", \\\"price\\\": 32.5}\" EX 3600",
        "SET product:105 \"{\\\"name\\\": \\\"Disc pads (resin)\\\", \\\"price\\\": 14.9}\" EX 3600",
        "HSET cart:u17 101 2 105 4",
        "HSET cart:u23 108 1",
        "ZADD bestsellers:2025-06 14 105 9 101 6 109 4 102 3 106",
        "ZADD bestsellers:2025-07 11 105 12 102 5 101 7 111",
        "SETBIT active:2025-07-01 3 1",
        "SETBIT active:2025-07-01 17 1",
        "SETBIT active:2025-07-01 23 1",
        "SETBIT active:2025-07-02 17 1",
        "SETBIT active:2025-07-02 23 1",
        "SETBIT active:2025-07-02 41 1",
        "PFADD visitors:2025-07-01 u3 u17 u23 u5 u8",
        "PFADD visitors:2025-07-02 u17 u23 u41 u5",
        "RPUSH orders:recent 1010 1009 1008",
    ]
    write("redis/shop.redis", "\n".join(lines) + "\n")


# --------------------------------------------------------------------------------------------
# Row-key fixtures (use case 28: sensor time series in a wide-column store)
# --------------------------------------------------------------------------------------------

def rowkey_air():
    rng = random.Random(28)
    stations = ["LU-ESCH", "LU-LUXV", "LU-VIAN", "TG-LOME", "TG-KARA"]
    pollutants = ["no2", "pm25"]
    rows = []
    t0 = int(datetime(2026, 3, 1, tzinfo=timezone.utc).timestamp())
    for s in stations:
        for p in pollutants:
            for h in range(0, 72, 3):
                ts = t0 + h * 3600
                day = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d")
                base = 18 if p == "no2" else 9
                rows.append({"station": s, "pollutant": p, "day": day, "ts": ts, "value": round(base + rng.uniform(-6, 14), 1)})
    fields = [
        {"name": "station", "type": "string", "note": "station code, letters and a dash"},
        {"name": "pollutant", "type": "string", "note": "no2 or pm25"},
        {"name": "day", "type": "string", "note": "YYYY-MM-DD"},
        {"name": "ts", "type": "int", "note": "Unix seconds, 10 digits"},
        {"name": "value", "type": "int", "note": "measurement (stored in the row, not in the key)"},
    ]
    write(
        "rowkey/air.json",
        {
            "table": "readings",
            "description": "Air quality readings every 3 hours from five stations for two pollutants (synthetic). New readings arrive for every station at once.",
            "fields": fields,
            "rows": rows,
            "regions": 5,
            "writes": {"field": "ts", "share": 0.1},
            "queries": [
                {"id": "q1", "description": "All NO2 readings of LU-ESCH on 2026-03-02", "where": {"station": "LU-ESCH", "pollutant": "no2", "day": "2026-03-02"}},
                {"id": "q2", "description": "The 4 most recent PM2.5 readings of TG-LOME", "where": {"station": "TG-LOME", "pollutant": "pm25"}, "order": {"field": "ts", "dir": "desc"}, "limit": 4},
                {"id": "q3", "description": "All readings of LU-VIAN for both pollutants on 2026-03-01", "where": {"station": "LU-VIAN", "day": "2026-03-01"}},
                {"id": "q4", "description": "NO2 at TG-KARA between 06:00 on 2026-03-01 and 06:00 on 2026-03-02", "where": {"station": "TG-KARA", "pollutant": "no2", "ts": {"from": t0 + 6 * 3600, "to": t0 + 30 * 3600}}},
            ],
        },
    )


def rowkey_messages():
    rng = random.Random(29)
    convs = {"c1001": ["u7", "u12"], "c1002": ["u7", "u3", "u12"], "c1003": ["u3", "u44"], "c1004": ["u44", "u7"]}
    rows = []
    t = int(datetime(2026, 2, 10, 8, 0, tzinfo=timezone.utc).timestamp())
    for i in range(120):
        c = rng.choice(list(convs))
        t += rng.randint(20, 900)
        rows.append({"conversation": c, "sender": rng.choice(convs[c]), "ts": t, "msg": i + 1})
    write(
        "rowkey/messages.json",
        {
            "table": "messages",
            "description": "A chat service stores every message as one row (synthetic). The app opens a conversation at its newest messages and scrolls back.",
            "fields": [
                {"name": "conversation", "type": "string", "note": "conversation id"},
                {"name": "sender", "type": "string", "note": "user id"},
                {"name": "ts", "type": "int", "note": "Unix seconds"},
                {"name": "msg", "type": "int", "note": "message number, unique, 1 to 120"},
            ],
            "rows": rows,
            "regions": 4,
            "writes": {"field": "ts", "share": 0.1},
            "queries": [
                {"id": "q1", "description": "The 10 newest messages of conversation c1002", "where": {"conversation": "c1002"}, "order": {"field": "ts", "dir": "desc"}, "limit": 10},
                {"id": "q2", "description": "All messages of conversation c1003", "where": {"conversation": "c1003"}},
            ],
        },
    )


def rowkey_clicks():
    rng = random.Random(30)
    rows = []
    t = int(datetime(2026, 4, 1, tzinfo=timezone.utc).timestamp())
    users = [f"u{n}" for n in (3, 8, 15, 21, 42, 57, 66, 90, 103, 117)]
    for i in range(200):
        t += rng.randint(1, 40)
        rows.append({"user": rng.choice(users), "ts": t, "page": rng.choice(["/", "/shop", "/cart", "/help", "/shop/105"]), "seq": i})
    write(
        "rowkey/clicks.json",
        {
            "table": "clicks",
            "description": "Click events of a web shop, written as they happen (synthetic). Writes arrive in time order, a few per second.",
            "fields": [
                {"name": "user", "type": "string", "note": "user id like u42"},
                {"name": "ts", "type": "int", "note": "Unix seconds"},
                {"name": "page", "type": "string", "note": "path"},
                {"name": "seq", "type": "int", "note": "event number, unique, 0 to 199"},
            ],
            "rows": rows,
            "regions": 4,
            "writes": {"field": "seq", "share": 0.1},
            "queries": [
                {"id": "q1", "description": "Every click of user u42, oldest first", "where": {"user": "u42"}, "order": {"field": "ts", "dir": "asc"}},
                {"id": "q2", "description": "The 5 most recent clicks of user u8", "where": {"user": "u8"}, "order": {"field": "ts", "dir": "desc"}, "limit": 5},
            ],
        },
    )


# --------------------------------------------------------------------------------------------
# MapReduce fixtures (use case 26 and classic jobs)
# --------------------------------------------------------------------------------------------

BOOK_LINES = [
    # Jane Austen, Pride and Prejudice (1813), public domain.
    "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.",
    "However little known the feelings or views of such a man may be on his first entering a neighbourhood,",
    "this truth is so well fixed in the minds of the surrounding families,",
    "that he is considered the rightful property of some one or other of their daughters.",
    # Herman Melville, Moby-Dick (1851), public domain.
    "Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse,",
    "and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world.",
    # Lewis Carroll, Alice's Adventures in Wonderland (1865), public domain.
    "Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do:",
    "once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it,",
    "and what is the use of a book, thought Alice, without pictures or conversations?",
    # Mary Shelley, Frankenstein (1818), public domain.
    "You will rejoice to hear that no disaster has accompanied the commencement of an enterprise",
    "which you have regarded with such evil forebodings.",
]


def mapreduce():
    write("mapreduce/books.json", {"description": "Opening lines of four public domain novels (Austen, Melville, Carroll, Shelley).", "lines": BOOK_LINES, "splits": 3, "reducers": 2})
    write(
        "mapreduce/books-failure.json",
        {"description": "The same book lines; map task map-1 crashes once and is rerun.", "lines": BOOK_LINES, "splits": 3, "reducers": 2, "fail_task": "map-1"},
    )
    docs = [
        ["d1", "redis keeps data in memory and can persist it to disk"],
        ["d2", "hbase stores sparse tables sorted by row key on hdfs"],
        ["d3", "mongodb stores documents and can shard them by key"],
        ["d4", "hdfs splits files into blocks and replicates every block"],
        ["d5", "a combiner reduces data on the map side before the shuffle"],
        ["d6", "redis cluster shards keys into hash slots"],
    ]
    write("mapreduce/docs.json", {"description": "Six short documents about storage systems, keyed by document id.", "records": docs, "splits": 2, "reducers": 2})
    rng = random.Random(11)
    stations = ["LOME", "KARA", "LUXV", "ESCH"]
    temps = []
    for s in stations:
        base = {"LOME": 27, "KARA": 28, "LUXV": 10, "ESCH": 10}[s]
        for y in (2024, 2025):
            for m in range(1, 13):
                temps.append([f"{s}-{y}-{m:02d}", {"station": s, "year": y, "month": m, "tmax": round(base + rng.uniform(-4, 9) + (6 if s in ("LUXV", "ESCH") and 5 <= m <= 8 else 0), 1)}])
    rng.shuffle(temps)
    write("mapreduce/temps.json", {"description": "Monthly maximum temperatures (synthetic) for four stations, 2024 and 2025.", "records": temps, "splits": 4, "reducers": 2})
    sales = []
    countries = ["Luxembourg", "Togo", "Ghana", "Portugal", "Denmark"]
    products = ["105", "101", "109", "102", "111", "106"]
    for i in range(80):
        c = rng.choices(countries, weights=[5, 4, 2, 2, 1])[0]
        sales.append([i + 1, {"country": c, "customer": f"{c[:2].upper()}{rng.randint(1, 9)}", "product": rng.choice(products), "qty": rng.randint(1, 6), "price": rng.choice([6.9, 11.0, 14.9, 32.5, 45.0, 59.0])}])
    write("mapreduce/sales.json", {"description": "Order lines of a web shop (synthetic): country, customer, product, quantity, unit price.", "records": sales, "splits": 4, "reducers": 3})
    nums = [[i, rng.randint(0, 999)] for i in range(40)]
    write("mapreduce/numbers.json", {"description": "Forty integers from 0 to 999, in no particular order.", "records": nums, "splits": 4, "reducers": 4})
    links = [["home", "shop"], ["home", "blog"], ["home", "help"], ["shop", "cart"], ["shop", "product-105"], ["blog", "product-105"], ["blog", "shop"], ["help", "home"], ["product-105", "cart"], ["cart", "checkout"]]
    write("mapreduce/links.json", {"description": "Links between pages of a small site: (source, target).", "records": links, "splits": 2, "reducers": 2})
    join = []
    customers = {"c1": "Anouk", "c2": "Tomas", "c3": "Ines", "c4": "Kwame"}
    for cid, name in customers.items():
        join.append(["customers", {"customer_id": cid, "name": name}])
    for oid, cid, amount in [(1, "c1", 120.0), (2, "c2", 420.0), (3, "c1", 112.4), (4, "c3", 178.0), (5, "c1", 90.0), (6, "c3", 108.0), (7, "c2", 51.8)]:
        join.append(["orders", {"order_id": oid, "customer_id": cid, "amount": amount}])
    rng.shuffle(join)
    write("mapreduce/join.json", {"description": "Two datasets mixed in one input: records tagged customers or orders.", "records": join, "splits": 3, "reducers": 2})
    # Sparse matrix in coordinate form and a vector (for matrix-vector multiplication).
    entries = [["A", [0, 0, 2.0]], ["A", [0, 2, 1.0]], ["A", [1, 1, 3.0]], ["A", [2, 0, 4.0]], ["A", [2, 3, 1.0]], ["A", [3, 2, 5.0]], ["A", [3, 3, 2.0]]]
    write(
        "mapreduce/matrix.json",
        {"description": "A 4 x 4 sparse matrix A as (row, column, value) entries. The vector v = [1, 2, 3, 4] is small enough to be known by every mapper.", "records": entries, "splits": 2, "reducers": 2},
    )
    clicks = []
    for i in range(60):
        page = "/" if rng.random() < 0.6 else rng.choice(["/shop", "/help", "/cart", "/blog"])
        clicks.append([i, page])
    write("mapreduce/clicks.json", {"description": "Page views (synthetic); the home page gets most of the traffic.", "records": clicks, "splits": 3, "reducers": 3})


if __name__ == "__main__":
    rides()
    shop()
    redis_rides()
    redis_shop()
    rowkey_air()
    rowkey_messages()
    rowkey_clicks()
    mapreduce()
