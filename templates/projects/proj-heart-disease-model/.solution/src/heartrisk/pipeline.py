"""End-to-end run: uv run python -m heartrisk.pipeline"""
from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402
from sklearn.metrics import RocCurveDisplay, brier_score_loss, roc_auc_score  # noqa: E402
from sklearn.model_selection import train_test_split  # noqa: E402

from heartrisk.data import load_cleveland  # noqa: E402
from heartrisk.evaluate import calibration_table, cv_auc  # noqa: E402
from heartrisk.model import build_model  # noqa: E402


def run(raw_dir: str | Path = "data/raw", out_dir: str | Path = "outputs", seed: int = 42) -> dict:
    raw_dir, out_dir = Path(raw_dir), Path(out_dir)
    (out_dir / "figures").mkdir(parents=True, exist_ok=True)
    heart = load_cleveland(raw_dir / "processed.cleveland.data")
    X, y = heart.drop(columns="disease"), heart["disease"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)

    scores = cv_auc(build_model(), X_train, y_train, seed)
    model = build_model().fit(X_train, y_train)
    p = model.predict_proba(X_test)[:, 1]
    metrics = {
        "cv_auc_mean": round(float(scores.mean()), 4),
        "cv_auc_sd": round(float(scores.std(ddof=1)), 4),
        "test_auc": round(float(roc_auc_score(y_test, p)), 4),
        "test_brier": round(float(brier_score_loss(y_test, p)), 4),
        "baseline_brier": round(float(brier_score_loss(y_test, [y_train.mean()] * len(y_test))), 4),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
    }
    (out_dir / "metrics.json").write_text(json.dumps(metrics, indent=2))

    names = model[0].get_feature_names_out()
    pd.DataFrame({"feature": names, "coef": model[-1].coef_[0].round(4)}).to_csv(out_dir / "coefficients.csv", index=False)

    fig, ax = plt.subplots(figsize=(4.5, 4.5))
    RocCurveDisplay.from_predictions(y_test, p, ax=ax, name="logistic regression")
    ax.plot([0, 1], [0, 1], linestyle=":", color="grey")
    ax.set_title(f"Test ROC AUC {metrics['test_auc']:.2f} (cross-validated {metrics['cv_auc_mean']:.2f})")
    fig.tight_layout()
    fig.savefig(out_dir / "figures" / "roc.png", dpi=120)
    plt.close(fig)

    cal = calibration_table(y_test, p, bins=5)
    fig, ax = plt.subplots(figsize=(4.5, 4.5))
    ax.plot([0, 1], [0, 1], linestyle=":", color="grey")
    ax.plot(cal["mean_pred"], cal["observed"], marker="o")
    ax.set_xlabel("Mean predicted risk")
    ax.set_ylabel("Observed share with disease")
    ax.set_title("Predicted risks roughly match observed rates")
    fig.tight_layout()
    fig.savefig(out_dir / "figures" / "calibration.png", dpi=120)
    plt.close(fig)
    return metrics


if __name__ == "__main__":
    print(run())
