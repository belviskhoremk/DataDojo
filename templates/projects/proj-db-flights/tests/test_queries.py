from collections import deque

from flights import queries


def adjacency(routes):
    adj = {}
    for a, b, _ in routes:
        adj.setdefault(a, set()).add(b)
    return adj


def bfs(adj, src):
    dist = {src: 0}
    q = deque([src])
    while q:
        u = q.popleft()
        for v in adj.get(u, ()):
            if v not in dist:
                dist[v] = dist[u] + 1
                q.append(v)
    return dist


def test_direct_destinations(session, network):
    adj = adjacency(network[1])
    assert queries.direct_destinations(session, "LFW") == sorted(adj["LFW"])
    assert queries.direct_destinations(session, "ZZZ") == []


def test_within_one_connection(session, network):
    d = bfs(adjacency(network[1]), "LFW")
    assert queries.within_one_connection(session, "LFW") == sorted(k for k, v in d.items() if 1 <= v <= 2)


def test_fewest_flights(session, network):
    adj = adjacency(network[1])
    for src, dst in [("LFW", "LUX"), ("LOS", "AMS"), ("OUA", "NIM"), ("LUX", "LFW"), ("NIM", "LFW"), ("LFW", "ZZZ")]:
        assert queries.fewest_flights(session, src, dst) == bfs(adj, src).get(dst), (src, dst)


def test_top_hubs(session, network):
    adj = adjacency(network[1])
    expected = sorted(((a, len(v)) for a, v in adj.items()), key=lambda x: (-x[1], x[0]))[:3]
    assert queries.top_hubs(session, 3) == expected


def test_airlines_between(session):
    assert queries.airlines_between(session, "ABJ", "CDG") == ["AF", "HF"]
    assert queries.airlines_between(session, "LUX", "LFW") == []


def test_add_route_is_idempotent(session):
    queries.add_route(session, "LUX", "LFW", "LG")
    queries.add_route(session, "LUX", "LFW", "LG")
    n = session.run("MATCH (:Airport {iata: 'LUX'})-[r:ROUTE {airline: 'LG'}]->(:Airport {iata: 'LFW'}) RETURN count(r) AS n").single()["n"]
    assert n == 1
    session.run("MATCH (:Airport {iata: 'LUX'})-[r:ROUTE {airline: 'LG'}]->(:Airport {iata: 'LFW'}) DELETE r").consume()
