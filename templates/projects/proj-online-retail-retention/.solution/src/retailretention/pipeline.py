"""End-to-end run: uv run python -m retailretention.pipeline"""
from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402

from retailretention.clean import clean_sales  # noqa: E402
from retailretention.cohorts import cohort_retention  # noqa: E402
from retailretention.data import load_transactions  # noqa: E402
from retailretention.rfm import rfm_table  # noqa: E402


def run(raw_dir: str | Path = "data/raw", out_dir: str | Path = "outputs") -> dict:
    raw_dir, out_dir = Path(raw_dir), Path(out_dir)
    (out_dir / "figures").mkdir(parents=True, exist_ok=True)
    tx = load_transactions(raw_dir / "online_retail_II.csv")
    sales, removed = clean_sales(tx)
    snapshot = sales["InvoiceDate"].max().normalize() + pd.Timedelta(days=1)
    rfm = rfm_table(sales, snapshot)
    rfm.to_csv(out_dir / "rfm.csv", index=False)
    m = rfm["monetary"].sort_values(ascending=False)
    retention = cohort_retention(sales)
    retention.to_csv(out_dir / "retention.csv")

    metrics = {
        "rows_raw": int(len(tx)),
        "rows_clean": int(len(sales)),
        "removed": removed,
        "customers": int(len(rfm)),
        "revenue": round(float(sales["revenue"].sum()), 2),
        "top20_share": round(float(m.head(max(1, int(0.2 * len(m)))).sum() / m.sum()), 4),
    }
    (out_dir / "metrics.json").write_text(json.dumps(metrics, indent=2))

    show = retention.iloc[:, 1:13]
    fig, ax = plt.subplots(figsize=(8, 0.3 * len(show) + 1.5))
    im = ax.imshow(show.to_numpy(dtype=float), aspect="auto", cmap="Blues", vmin=0, vmax=max(0.6, float(show.max().max())))
    ax.set_yticks(range(len(show)), show.index)
    ax.set_xticks(range(show.shape[1]), show.columns)
    ax.set_xlabel("Months since first purchase")
    back = float(retention[1].mean()) if 1 in retention.columns else float("nan")
    ax.set_title(f"On average, {back:.0%} of new customers buy again the following month")
    fig.colorbar(im, ax=ax, label="Share of cohort buying")
    fig.tight_layout()
    fig.savefig(out_dir / "figures" / "retention.png", dpi=120)
    plt.close(fig)
    return metrics


if __name__ == "__main__":
    print(run())
