from __future__ import annotations

import csv
from pathlib import Path

import pandas as pd


def load_messages(path: str | Path) -> pd.DataFrame:
    """Read the tab-separated collection (label, text) into columns `label`, `text` and `y` (1 = spam)."""
    df = pd.read_csv(path, sep="\t", header=None, names=["label", "text"], quoting=csv.QUOTE_NONE,
                     dtype=str, keep_default_na=False)
    df["y"] = (df["label"] == "spam").astype(int)
    return df


def deduplicate(df: pd.DataFrame) -> pd.DataFrame:
    """Keep the first copy of each distinct text, with a fresh index."""
    return df.drop_duplicates("text").reset_index(drop=True)
