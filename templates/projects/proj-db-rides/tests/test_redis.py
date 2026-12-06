import math

from rides import queries

R_EARTH_M = 6372797.560856  # the radius Redis uses for geo distances


def haversine_km(lon1, lat1, lon2, lat2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R_EARTH_M * math.asin(math.sqrt(a)) / 1000


def test_nearby_drivers(r, data):
    lon, lat, km = 1.2228, 6.1375, 3.0
    got = queries.nearby_drivers(r, lon, lat, km)
    dist = {d["_id"]: haversine_km(lon, lat, d["home"]["lon"], d["home"]["lat"]) for d in data["drivers"]}
    clear_in = {d for d, x in dist.items() if x < km - 0.01}
    clear_out = {d for d, x in dist.items() if x > km + 0.01}
    ids = [d for d, _ in got]
    assert clear_in <= set(ids) and not (set(ids) & clear_out)
    assert [x for _, x in got] == sorted(x for _, x in got), "nearest first"
    for d, x in got:
        assert abs(x - dist[d]) < 0.01  # Redis stores 52-bit geohashes, so positions move by centimetres


def test_rate_limiter(r):
    now = 1_767_225_600  # a minute boundary
    allowed = [queries.allow_request(r, "r0001", now + i, limit=10) for i in range(12)]
    assert allowed == [True] * 10 + [False, False]
    assert queries.allow_request(r, "r0001", now + 60, limit=10), "a new minute starts a new window"
    assert queries.allow_request(r, "r0002", now, limit=10), "riders are limited separately"
    ttl = r.ttl(f"rate:r0001:{now // 60}")
    assert 0 < ttl <= 60, "the window key must expire"


def test_leaderboard(r):
    for d in ["d002", "d001", "d002", "d003", "d002", "d001"]:
        queries.record_completed_trip(r, d)
    assert queries.record_completed_trip(r, "d003") == 2
    assert queries.leaderboard(r, 3) == [("d002", 3), ("d003", 2), ("d001", 2)]
