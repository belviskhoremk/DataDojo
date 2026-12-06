from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from loadcast.data import read_load, to_hourly_kwh
from loadcast.evaluate import mae, rolling_origin_days
from loadcast.features import make_features

FEATURES = ["hour", "dow", "lag_48", "lag_168"]


def build_model() -> Pipeline:
    pre = ColumnTransformer([("cal", OneHotEncoder(handle_unknown="ignore"), ["hour", "dow"])],
                            remainder="passthrough")
    return Pipeline([("pre", pre), ("ridge", Ridge(alpha=1.0))])


def run(raw_path: str | Path, out_dir: str | Path, client: str = "MT_001", n_folds: int = 14) -> dict:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    hourly = to_hourly_kwh(read_load(raw_path, [client]))[client]
    feats = make_features(hourly)
    parts = []
    for origin in rolling_origin_days(feats.index, n_folds):
        train = feats[feats.index < origin]
        test = feats[(feats.index >= origin) & (feats.index < origin + pd.Timedelta(days=1))]
        model = build_model().fit(train[FEATURES], train["y"])
        parts.append(pd.DataFrame({"y": test["y"], "model": model.predict(test[FEATURES]),
                                   "snaive": test["lag_168"]}, index=test.index))
    bt = pd.concat(parts)
    metrics = {"client": client, "n_folds": n_folds,
               "mae_model": mae(bt["y"], bt["model"]), "mae_snaive": mae(bt["y"], bt["snaive"])}
    (out / "metrics.json").write_text(json.dumps(metrics, indent=2))
    bt.rename_axis("time").reset_index().to_csv(out / "backtest.csv", index=False)
    return metrics


if __name__ == "__main__":
    print(run(Path("data/raw/LD2011_2014.txt"), Path("outputs")))
