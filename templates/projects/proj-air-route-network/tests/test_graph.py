def test_hubs(graph):
    from airnet.graph import hubs

    h = hubs(graph, 3)
    assert list(h.columns) == ["airport", "destinations", "betweenness"]
    assert h["airport"].tolist() == ["LFW", "CDG", "FRA"]
    assert h["destinations"].tolist() == [6, 4, 3]


def test_reachable_and_paths(graph):
    from airnet.graph import fewest_flights, reachable

    assert reachable(graph, "LUX", 1) == {"CDG", "BRU", "FRA"}
    assert reachable(graph, "LUX", 2) == {"CDG", "BRU", "FRA", "LFW", "ACC", "LOS"}
    assert len(fewest_flights(graph, "LUX", "OUA")) == 4
    assert fewest_flights(graph, "LUX", "ZZZ") is None


def test_run(raw_dir, tmp_path):
    import json

    from airnet.pipeline import run

    reach = run(raw_dir, tmp_path)
    assert json.loads((tmp_path / "reach.json").read_text()) == reach
    assert reach["LUX"] == {"1": 3, "2": 6}
    assert (tmp_path / "hubs.csv").exists()
