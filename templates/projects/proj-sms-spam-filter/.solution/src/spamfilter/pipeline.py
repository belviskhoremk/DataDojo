from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from spamfilter.data import deduplicate, load_messages
from spamfilter.model import build_pipeline, choose_threshold, error_counts


def run(raw_path: str | Path, out_dir: str | Path, seed: int = 0) -> dict:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    df = deduplicate(load_messages(raw_path))
    train, rest = train_test_split(df, test_size=0.4, stratify=df["y"], random_state=seed)
    val, test = train_test_split(rest, test_size=0.5, stratify=rest["y"], random_state=seed)
    model = build_pipeline(seed).fit(train["text"], train["y"])
    threshold = choose_threshold(val["y"], model.predict_proba(val["text"])[:, 1])
    c = error_counts(test["y"], model.predict_proba(test["text"])[:, 1], threshold)
    flagged = c["caught_spam"] + c["false_blocks"]
    metrics = {
        "n_train": len(train), "n_val": len(val), "n_test": len(test), "threshold": threshold,
        "false_blocks": c["false_blocks"], "missed_spam": c["missed_spam"],
        "precision": c["caught_spam"] / flagged if flagged else 1.0,
        "recall": c["caught_spam"] / (c["caught_spam"] + c["missed_spam"]),
    }
    (out / "metrics.json").write_text(json.dumps(metrics, indent=2))
    names = model[0].get_feature_names_out()
    coef = model[-1].coef_[0]
    order = np.argsort(coef)[::-1][:20]
    pd.DataFrame({"feature": names[order], "coef": coef[order]}).to_csv(out / "top_features.csv", index=False)
    return metrics


if __name__ == "__main__":
    print(run(Path("data/raw/SMSSpamCollection"), Path("outputs")))
