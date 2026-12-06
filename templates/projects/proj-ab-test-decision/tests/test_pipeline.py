import json
from pathlib import Path

RAW = Path(__file__).parent / "fixtures" / "raw"


def test_pipeline(tmp_path):
    from abdecision.pipeline import run

    m = run(RAW, tmp_path, seed=0)
    assert json.loads((tmp_path / "metrics.json").read_text()) == m
    assert m["n_control"] + m["n_treatment"] == 40_000
    assert m["srm_p"] > 0.01
    c = m["conversion"]
    assert c["lo"] < c["diff"] < c["hi"]
    assert 0.0 < c["diff"] < 0.01
    assert len(m["weekly"]) == 4 and [w["week"] for w in m["weekly"]] == [1, 2, 3, 4]
    assert (tmp_path / "figures" / "effect_by_week.png").stat().st_size > 5_000
