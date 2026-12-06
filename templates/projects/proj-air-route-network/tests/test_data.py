def test_read_files_handle_missing_markers(raw_dir):
    from airnet.data import read_airports, read_routes

    a = read_airports(raw_dir / "airports.dat")
    r = read_routes(raw_dir / "routes.dat")
    assert len(a) == 10 and len(r) == 28
    assert a["iata"].isna().sum() == 1
    assert a.loc[a["iata"] == "LFW", "lat"].iloc[0] > 6
    assert r["stops"].dtype.kind == "i"


def test_route_edges(raw_dir):
    from airnet.data import read_airports, read_routes, route_edges

    e = route_edges(read_routes(raw_dir / "routes.dat"), read_airports(raw_dir / "airports.dat"))
    assert len(e) == 24, "one row per directed pair: two airlines on LUX-CDG are one edge"
    assert not ((e["src"] == "LFW") & (e["dst"] == "FRA")).any(), "routes with stops are not non-stop edges"
    assert "QQQ" not in set(e["dst"]), "unknown airports must be dropped"
    lux_cdg = e[(e["src"] == "LUX") & (e["dst"] == "CDG")]["n_airlines"].iloc[0]
    assert lux_cdg == 2
