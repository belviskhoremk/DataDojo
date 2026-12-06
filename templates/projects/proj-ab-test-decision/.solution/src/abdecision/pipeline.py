"""End-to-end run: uv run python -m abdecision.pipeline"""
from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402

from abdecision.checks import srm_pvalue  # noqa: E402
from abdecision.stats import bootstrap_diff_means, diff_proportions  # noqa: E402


def _conv(d: pd.DataFrame) -> dict:
    g = d.groupby("variant")["converted"].agg(["sum", "size"])
    return diff_proportions(int(g.loc["treatment", "sum"]), int(g.loc["treatment", "size"]),
                            int(g.loc["control", "sum"]), int(g.loc["control", "size"]))


def run(raw_dir: str | Path = "data/raw", out_dir: str | Path = "outputs", seed: int = 0) -> dict:
    raw_dir, out_dir = Path(raw_dir), Path(out_dir)
    (out_dir / "figures").mkdir(parents=True, exist_ok=True)
    d = pd.read_csv(raw_dir / "experiment.csv", parse_dates=["date"])
    d["week"] = (d["date"] - d["date"].min()).dt.days // 7 + 1
    n = d["variant"].value_counts()
    rev = bootstrap_diff_means(d.loc[d["variant"] == "treatment", "revenue"],
                               d.loc[d["variant"] == "control", "revenue"], n_boot=1000, seed=seed)
    weekly = [{"week": int(w), **_conv(g)} for w, g in d.groupby("week")]
    metrics = {
        "n_control": int(n["control"]),
        "n_treatment": int(n["treatment"]),
        "srm_p": round(srm_pvalue(int(n["control"]), int(n["treatment"])), 4),
        "conversion": {k: round(v, 6) for k, v in _conv(d).items()},
        "revenue_per_user": {k: round(v, 4) for k, v in rev.items()},
        "weekly": [{k: (round(v, 6) if isinstance(v, float) else v) for k, v in w.items()} for w in weekly],
    }
    (out_dir / "metrics.json").write_text(json.dumps(metrics, indent=2))

    wk = pd.DataFrame(metrics["weekly"])
    fig, ax = plt.subplots(figsize=(6, 3.5))
    ax.errorbar(wk["week"], 100 * wk["diff"], yerr=[100 * (wk["diff"] - wk["lo"]), 100 * (wk["hi"] - wk["diff"])],
                fmt="o", capsize=4)
    ax.axhline(0, color="grey", linewidth=0.8)
    ax.set_xticks(wk["week"])
    ax.set_xlabel("Week of the experiment")
    ax.set_ylabel("Conversion lift (points)")
    ax.set_title("The lift is largest in week 1, a possible sign of novelty")
    fig.tight_layout()
    fig.savefig(out_dir / "figures" / "effect_by_week.png", dpi=120)
    plt.close(fig)
    return metrics


if __name__ == "__main__":
    print(run())
