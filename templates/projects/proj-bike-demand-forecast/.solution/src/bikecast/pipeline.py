"""End-to-end run: uv run python -m bikecast.pipeline"""
from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

from bikecast.data import load_daily  # noqa: E402
from bikecast.features import make_features  # noqa: E402
from bikecast.models import FEATURES, fit_model, naive_forecast  # noqa: E402
from bikecast.split import time_split  # noqa: E402


def run(raw_dir: str | Path = "data/raw", out_dir: str | Path = "outputs", test_start: str = "2012-07-01") -> dict:
    raw_dir, out_dir = Path(raw_dir), Path(out_dir)
    (out_dir / "figures").mkdir(parents=True, exist_ok=True)
    data = make_features(load_daily(raw_dir / "day.csv"))
    train, test = time_split(data, test_start)
    model = fit_model(train)
    pred = model.predict(test[FEATURES])

    def mae(p) -> float:
        return float((test["cnt"] - p).abs().mean())

    metrics = {
        "mae_model": round(mae(pred), 2),
        "mae_naive1": round(mae(naive_forecast(test, 1)), 2),
        "mae_naive7": round(mae(naive_forecast(test, 7)), 2),
        "n_train": int(len(train)),
        "n_test": int(len(test)),
    }
    (out_dir / "metrics.json").write_text(json.dumps(metrics, indent=2))
    preds = test[["dteday", "cnt"]].assign(pred=pred.round(1))
    preds.to_csv(out_dir / "predictions.csv", index=False)

    fig, ax = plt.subplots(figsize=(9, 3.5))
    ax.plot(preds["dteday"], preds["cnt"], color="grey", linewidth=1, label="actual")
    ax.plot(preds["dteday"], preds["pred"], color="#1f4e79", linewidth=1.2, label="forecast")
    ax.set_ylabel("Rentals per day")
    ax.set_title(f"Day-ahead forecast errs by {metrics['mae_model']:.0f} rentals on average, "
                 f"versus {metrics['mae_naive1']:.0f} for 'same as yesterday'")
    ax.legend(frameon=False)
    fig.tight_layout()
    fig.savefig(out_dir / "figures" / "forecast.png", dpi=120)
    plt.close(fig)
    return metrics


if __name__ == "__main__":
    print(run())
