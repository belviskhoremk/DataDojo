from __future__ import annotations

import json
from pathlib import Path

from audit.data import load_adult
from audit.metrics import bootstrap_gap, group_metrics, impact_ratio
from audit.model import build_model


def run(raw_dir: str | Path, out_dir: str | Path, seed: int = 0) -> dict:
    raw, out = Path(raw_dir), Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    train, test = load_adult(raw / "adult.data"), load_adult(raw / "adult.test")
    model = build_model(seed).fit(train, train["y"])
    pred = model.predict(test)
    by_sex = group_metrics(test["y"], pred, test["sex"])
    by_sex.to_csv(out / "group_metrics_sex.csv")
    group_metrics(test["y"], pred, test["race"]).to_csv(out / "group_metrics_race.csv")
    summary = {
        "accuracy": float((pred == test["y"]).mean()),
        "impact_ratio_sex": impact_ratio(by_sex),
        "tpr_gap_sex": float(by_sex.loc["Male", "tpr"] - by_sex.loc["Female", "tpr"]),
        "tpr_gap_sex_ci": list(bootstrap_gap(test["y"], pred, test["sex"], "tpr", "Male", "Female", 200, seed)),
    }
    (out / "summary.json").write_text(json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    print(run(Path("data/raw"), Path("outputs")))
